import { markRead } from './features/notifications/service.ts'
import { calendar, calendarInput } from './features/availability/calendar.ts'
import { Hono, type Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { bodyLimit } from 'hono/body-limit'
import { secureHeaders } from 'hono/secure-headers'
import { deleteCookie, getCookie } from 'hono/cookie'
import { z } from 'zod'
import { sql, transaction } from '../../../packages/database/index.ts'
import { seed } from '../../../packages/database/seeds/index.ts'
import {
  stay,
  guest,
  booking,
  beforeCheckIn,
  enquiry,
  lookup,
  resources,
  signIn,
  signUp,
} from '../../../packages/shared/index.ts'
import {
  quotes,
  quoteChange,
  offerProblem,
  createLink,
  reserve,
  change,
  hash,
  fail,
} from './features/bookings/service.ts'
import * as accounts from './features/accounts/service.ts'
import { list } from './features/bookings/repository.ts'
import { dashboard, create, save } from './features/dashboard/service.ts'
import { login, session, site } from './features/auth/session.ts'
export const app = new Hono<{ Variables: { tenant: string; email: string } }>().basePath('/api')
/** One database call counts the attempt and reads the host session. */
async function admit(key: string | null, max: number, minutes: number, host: string | null) {
  const wait = minutes + ' minutes'
  const [row] = await sql<
    { hits: number; tenant: string | null; email: string | null }[]
  >`select * from admit(${key},${wait}::interval,${host})`
  if (row.hits > max)
    throw new HTTPException(429, {
      message: 'Too many attempts. Please try again in ' + (minutes > 1 ? wait : 'one minute') + '.',
    })
  return row
}
/** Cloudflare sees Vercel's address, so the visitor's is taken from Vercel once the key proves the request came through it. */
function visitorAddress(c: Context) {
  const key = process.env.PROXY_KEY,
    forwarded = c.req.header('x-forwarded-for')?.split(',')[0].trim()
  if (key && forwarded && hash(c.req.header('x-proxy-key') ?? '') === hash(key)) return forwarded
  // Cloudflare sets this header itself. Without it, as on a local computer, the limit is shared.
  return c.req.header('cf-connecting-ip')
}
const throttle = (key: string, max: number, minutes: number) => admit(key, max, minutes, null)
app.use('*', secureHeaders(), bodyLimit({ maxSize: 32000 }))
app.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store')
  if (c.req.method !== 'GET') {
    if (
      c.req.header('origin') !== site(c) ||
      !c.req.header('content-type')?.startsWith('application/json')
    )
      return c.json({ error: 'Invalid origin or content type.' }, 403)
  }
  const path = c.req.path,
    change = c.req.method !== 'GET',
    host = getCookie(c, 'solea') ? session(c) : null,
    address = visitorAddress(c),
    visitor = address ? ' ' + hash(address).slice(0, 24) : ''
  // Guests browsing the main site need neither check, so their pages skip this call.
  const s =
    change || host
      ? await admit(
          change ? path + visitor : null,
          path === '/api/login' ? 10 : /(demo|register|lookup|account\/login)$/.test(path) ? 20 : 180,
          1,
          host,
        )
      : undefined
  if (!s?.tenant && path.startsWith('/api/admin')) return c.json({ error: 'Sign in required.' }, 401)
  c.set('tenant', s?.tenant ?? 'main')
  c.set('email', s?.email ?? 'Demo host')
  await next()
})
const fields: Record<string, string> = {
  id: 'ID',
  minNights: 'Minimum nights',
  kind: 'Type',
  arrival: 'Start date',
  departure: 'End date',
  expected: 'Total',
}
function describe(issue: z.core.$ZodIssue) {
  const field = issue.path.filter((x) => typeof x === 'string').at(-1)
  if (!field) return issue.message
  return (fields[field] ?? field[0].toUpperCase() + field.slice(1)) + ': ' + issue.message
}
app.onError((e, c) => {
  if (e instanceof HTTPException) return c.json({ error: e.message }, e.status)
  if (e instanceof z.ZodError)
    return c.json({ error: describe(e.issues[0]) }, 400)
  if (e instanceof SyntaxError) return c.json({ error: 'Invalid request.' }, 400)
  if ('code' in e && ['23505', '23503', '23514'].includes(String(e.code)))
    return c.json({ error: 'These dates or rooms clash with another booking or maintenance.' }, 409)
  console.error(c.req.path, e.name, 'code' in e ? e.code : '')
  return c.json({ error: 'Something went wrong on our side. Please try again.' }, 500)
})
app.get('/health', async (c) =>
  c.json({ hotel: 'maison-solea', ready: !!(await sql`select 1 from estates where tenant='main'`).length }),
)
app.get('/catalog', async (c) => {
  const kinds = ['categories', 'experiences', 'coupons', 'settings', 'reviews']
  const [row] = await sql`
    select (jsonb_build_object('demo',${c.get('tenant') !== 'main'}::boolean) || jsonb_object_agg(kind,items))::text as body from (
      select kind,coalesce(jsonb_agg(data order by id) filter (where data->>'active'='true'),'[]') as items
      from unnest(${kinds}::text[]) kind left join catalog using(kind)
      where tenant=${c.get('tenant')} or tenant is null group by kind) x`
  return c.body(row.body, 200, { 'Content-Type': 'application/json' })
})
app.post('/calendar', async (c) => {
  const k = c.get('tenant'),
    input = calendarInput.parse(await c.req.json())
  return c.json(await transaction(k, (t) => calendar(t, k, input)))
})
app.post('/availability', async (c) => {
  const k = c.get('tenant'),
    s = stay.parse(await c.req.json())
  return c.json(
    await transaction(k, async (t) => {
      // A code that does not apply is reported alongside the normal prices, not instead of them.
      const offerError = await offerProblem(t, k, s)
      return { quotes: await quotes(t, k, offerError ? { ...s, coupon: '' } : s), offerError }
    }),
  )
})
app.post('/bookings', async (c) => {
  const k = c.get('tenant'),
    b = booking.parse(await c.req.json()),
    account = await accounts.current(c, k)
  return c.json(
    await transaction(k, async (t) => {
      const made = await reserve(t, k, b.stay, b.guest, b.expected, b.hold ? 'pending' : 'confirmed')
      if (account) await accounts.claim(t, k, made.id, account.id)
      return made
    }),
    201,
  )
})
/** A link opens bookings in this workspace or on the main site, never in another visitor’s demo. */
async function linked(value: string, k: string) {
  if (!/^[0-9a-f]{64}$/.test(value))
    fail('That link looks incomplete. Copy the whole link and try again.')
  const [row] = await sql<
    { tenant: string; id: string }[]
  >`select tenant,booking id from booking_links where hash=${hash(value)} and tenant in (${k},'main')`
  if (!row) fail('We could not find a booking for this link.')
  return row
}
app.post('/manage', async (c) => {
  const { token, cancel } = z
    .object({ token: z.string(), cancel: z.boolean().optional() })
    .parse(await c.req.json())
  const { tenant, id } = await linked(token, c.get('tenant'))
  return c.json(
    await transaction(tenant, async (t) => {
      if (cancel) await change(t, tenant, id, 'cancelled', true)
      const [{ account }] = await t`select account from bookings where tenant=${tenant} and id=${id}`
      return { ...(await list(t, tenant, id))[0], demo: tenant !== 'main', linked: !!account }
    }),
  )
})
app.post('/manage/dates', async (c) => {
  const { token, arrival, departure, expected } = z
    .object({
      token: z.string(),
      arrival: z.iso.date(),
      departure: z.iso.date(),
      expected: z.int().positive().optional(),
    })
    .parse(await c.req.json())
  const { tenant, id } = await linked(token, c.get('tenant'))
  return c.json(
    await transaction(tenant, async (t) => {
      const [b] = await list(t, tenant, id)
      if (!['pending', 'confirmed'].includes(b.status)) fail('This stay can no longer be changed.')
      if (!beforeCheckIn(b.stay.arrival))
        fail('Online changes closed at 2 pm on your arrival date. Please contact the hotel.')
      const next = stay.parse({ ...b.stay, arrival, departure })
      if (!beforeCheckIn(arrival)) fail('It is too late to arrive today. Choose a later date.')
      if (!expected) return quoteChange(t, tenant, id, next)
      await reserve(t, tenant, next, b.guest, expected, b.status, id)
      return { ok: true }
    }),
  )
})
app.post('/lookup', async (c) => {
  const k = c.get('tenant'),
    input = lookup.parse(await c.req.json())
  await throttle('lookup:' + input.reference, 5, 15)
  return c.json(
    await transaction(k, async (t) => {
      const [row] =
        await t`select b.id from bookings b join guests g on g.tenant=b.tenant and g.id=b.guest where b.tenant=${k} and b.id=${input.reference} and lower(g.data->>'email')=${input.email.toLowerCase()}`
      if (!row) fail('We could not find a booking with that reference and email.')
      return { token: await createLink(t, k, row.id) }
    }),
  )
})
app.get('/account', async (c) => {
  const k = c.get('tenant'),
    account = await accounts.current(c, k)
  return c.json({
    account: account ? await transaction(k, (t) => accounts.profile(t, k, account)) : null,
  })
})
app.post('/account/register', async (c) => {
  await accounts.register(c, c.get('tenant'), signUp.parse(await c.req.json()))
  return c.json({ ok: true }, 201)
})
app.post('/account/login', async (c) => {
  const k = c.get('tenant'),
    input = signIn.parse(await c.req.json())
  await throttle('account:' + hash(k + input.email.toLowerCase()), 8, 15)
  await accounts.authenticate(c, k, input)
  return c.json({ ok: true })
})
app.post('/account/logout', async (c) => {
  await accounts.leave(c)
  return c.json({ ok: true })
})
app.post('/account/claim', async (c) => {
  const k = c.get('tenant'),
    account = await accounts.required(c, k),
    { token } = z.object({ token: z.string() }).parse(await c.req.json())
  const { tenant, id } = await linked(token, k)
  if (tenant !== k) fail('This booking is on the main site. Leave the demo to add it to an account.')
  await transaction(k, (t) => accounts.claim(t, k, id, account.id))
  return c.json({ ok: true })
})
app.post('/account/open', async (c) => {
  const k = c.get('tenant'),
    account = await accounts.required(c, k),
    { id } = z.object({ id: z.string() }).parse(await c.req.json())
  return c.json(
    await transaction(k, async (t) => {
      const [row] =
        await t`select id from bookings where tenant=${k} and id=${id} and account=${account.id}`
      if (!row) fail('This booking is not in your account.')
      return { token: await createLink(t, k, id) }
    }),
  )
})
app.post('/enquiries', async (c) => {
  const k = c.get('tenant'),
    input = enquiry.parse(await c.req.json())
  await transaction(k, (t) =>
    save(t, k, 'enquiries', { ...input, id: crypto.randomUUID(), active: true }),
  )
  return c.json({ ok: true }, 201)
})
app.post('/login', async (c) =>
  login(c, z.object({ email: z.email(), password: z.string().max(180) }).parse(await c.req.json())),
)
app.post('/demo', (c) => login(c))
app.post('/logout', async (c) => {
  await sql`delete from sessions where hash=${session(c)}`
  deleteCookie(c, 'solea', { path: '/' })
  return c.json({ ok: true })
})
app.get('/admin', async (c) => {
  const k = c.get('tenant')
  return c.body(await transaction(k, (t) => dashboard(t, k, c.get('email'))), 200, {
    'Content-Type': 'application/json',
  })
})
app.post('/admin/read', async (c) => {
  const k = c.get('tenant')
  const { id, all } = z
    .object({ id: z.string().regex(/^[1-9][0-9]{0,17}$/), all: z.boolean().default(false) })
    .parse(await c.req.json())
  await transaction(k, (t) => markRead(t, k, id, all))
  return c.json({ ok: true })
})
app.post('/admin/reset', async (c) => {
  const k = c.get('tenant')
  if (k === 'main') return c.json({ error: 'Demo only.' }, 403)
  await transaction(k, async (t) => {
    await t`delete from estates where tenant=${k}`
    await seed(t, k)
  })
  return c.json({ ok: true })
})
app.post('/admin/save', async (c) => {
  const k = c.get('tenant'),
    { kind, data, adding } = z
      .object({ kind: z.enum(resources), data: z.unknown(), adding: z.boolean().default(false) })
      .parse(await c.req.json())
  await transaction(k, (t) => (adding ? create : save)(t, k, kind, data))
  return c.json({ ok: true })
})
app.post('/admin/bookings', async (c) => {
  const k = c.get('tenant'),
    b = z.object({ stay, guest, expected: z.int().positive() }).parse(await c.req.json())
  return c.json(await transaction(k, (t) => reserve(t, k, b.stay, b.guest, b.expected)), 201)
})
app.post('/admin/link', async (c) => {
  const k = c.get('tenant'),
    { id } = z.object({ id: z.string() }).parse(await c.req.json())
  return c.json(
    await transaction(k, async (t) => {
      if (!(await list(t, k, id)).length) fail('Booking not found.')
      return { token: await createLink(t, k, id) }
    }),
  )
})
app.post('/admin/booking', async (c) => {
  const k = c.get('tenant'),
    { id, status, arrival, departure, units } = z
      .object({
        id: z.string(),
        status: z.string().optional(),
        arrival: z.iso.date().optional(),
        departure: z.iso.date().optional(),
        units: z.array(z.string()).optional(),
      })
      .parse(await c.req.json())
  await transaction(k, async (t) => {
    if (status) return change(t, k, id, status)
    const [b] = await list(t, k, id)
    if (!b || !['pending', 'confirmed'].includes(b.status)) fail('Only pending or confirmed stays can be moved.')
    await reserve(
      t,
      k,
      stay.parse({ ...b.stay, arrival, departure }),
      b.guest,
      null,
      b.status,
      id,
      units,
    )
  })
  return c.json({ ok: true })
})
export default app
