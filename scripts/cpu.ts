// Measures the CPU time the API uses for each kind of request, without the time spent waiting for
// PostgreSQL. Run `pnpm cpu`. Cloudflare Workers Free allows 10 ms per request.
import { createHash } from 'node:crypto'
import { shift, today } from '../packages/shared/index.ts'
process.loadEnvFile()
const { app } = await import('../apps/api/src/app.ts')
const { sql } = await import('../packages/database/index.ts')
const limit = 10
let cookie = ''
const digest = (jar: string) => createHash('sha256').update(jar.split('=')[1]).digest('hex')
async function send(path: string, body?: unknown) {
  const res = await app.request('/api/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { origin: process.env.ORIGIN!, cookie, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) throw Error(path + ' ' + res.status + ' ' + (await res.text()))
  return res
}
const results: Record<string, object> = {}
/**
 * Processor time of the API's own thread, so waiting and other programs do not count. It still includes
 * socket handling that Workers does for you, which makes these figures higher than on Cloudflare.
 * The lowest of several batches is used, because a busy computer only ever adds time.
 */
async function measure(name: string, run: (i: number) => Promise<unknown>, n = 20, batches = 4) {
  let i = -n
  for (; i < 0; i++) await run(i)
  let best = Infinity
  for (let b = 0; b < batches; b++) {
    await sql`delete from limits`
    const start = process.threadCpuUsage()
    for (let j = 0; j < n; j++) await run(i++)
    const used = process.threadCpuUsage(start)
    best = Math.min(best, (used.user + used.system) / 1000 / n)
  }
  results[name] = { 'CPU ms': +best.toFixed(1), ok: best < limit }
}
// On a busy or slow computer everything takes longer, so a fixed loop shows how this one compares.
const loop = () => {
  let x = 0
  for (let i = 0; i < 1e6; i++) x += i % 7
  return x
}
for (let i = 0; i < 50; i++) loop()
const began = process.cpuUsage()
for (let i = 0; i < 200; i++) loop()
const spent = process.cpuUsage(began)
console.log('Reference loop:', ((spent.user + spent.system) / 200000).toFixed(1), 'ms')
const stay = {
  arrival: shift(today(), 400),
  departure: shift(today(), 403),
  quantity: 1,
  adults: 2,
  children: 0,
  extras: [],
  coupon: '',
  category: 'garden-retreat-room',
}
const guest = {
  name: 'Test Guest',
  email: 'test@example.test',
  phone: '12345678',
  country: 'India',
  requests: '',
  occasion: '',
  time: '15:00',
}
const demos: string[] = []
try {
  await sql`delete from limits`
  await measure(
    'open a demo',
    async () => {
      const res = await send('demo', {})
      demos.push(res.headers.get('set-cookie')!.split(';')[0])
    },
    15,
    2,
  )
  cookie = demos[0]
  const account = (i: number) => ({ name: 'Test Guest', email: `cpu${i}@example.test`, password: 'a long password' })
  let token = ''
  await measure('catalogue', () => send('catalog'))
  await measure('room search', () => send('availability', stay))
  await measure('calendar', () => send('calendar', { start: today(), category: stay.category }))
  await measure('search, then book', async (i) => {
    const arrival = shift(today(), 500 + (i + 30) * 4)
    const dates = { ...stay, arrival, departure: shift(arrival, 3) }
    const now = (await (await send('availability', dates)).json()).quotes.find(
      (q: { room: { id: string } }) => q.room.id === stay.category,
    )
    token = (
      await (await send('bookings', { stay: dates, guest, accepted: true, expected: now.total })).json()
    ).token
  })
  await measure('open a booking', () => send('manage', { token }))
  await measure('price new dates', () =>
    send('manage/dates', { token, arrival: stay.arrival, departure: stay.departure }),
  )
  await measure('create account', (i) => send('account/register', account(i)), 15, 2)
  await measure('guest sign in', () => send('account/login', account(0)), 7, 3)
  await measure('host desk, 49 bookings', () => send('admin'))
  const [{ tenant }] = await sql`select tenant from sessions where hash=${digest(cookie)}`
  await sql`insert into guests select tenant,'CPU-'||i,data from guests, generate_series(1,950) i where tenant=${tenant} and id=(select min(id) from guests where tenant=${tenant})`
  await sql`insert into bookings(tenant,id,guest,status,stay,quote,units) select tenant,'CPU-'||i,'CPU-'||i,'cancelled',stay,quote,units from bookings, generate_series(1,950) i where tenant=${tenant} and id=(select min(id) from bookings where tenant=${tenant} and id like 'MS-%')`
  await measure('host desk, 1,000 bookings', () => send('admin'))
} finally {
  // Leave nothing behind.
  const hashes = demos.map(digest)
  await sql`delete from estates where tenant!='main' and tenant in (select tenant from sessions where hash=any(${hashes}))`
  await sql`delete from sessions where hash=any(${hashes})`
  await sql`delete from limits`
  await sql.end()
}
console.table(results)
