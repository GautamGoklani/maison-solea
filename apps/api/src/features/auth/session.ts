import { randomBytes } from 'node:crypto'
import { getCookie, setCookie } from 'hono/cookie'
import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { sql, transaction } from '../../../../../packages/database/index.ts'
import { seed } from '../../../../../packages/database/seeds/index.ts'
import { hash } from '../bookings/service.ts'
import { checkPassword } from './password.ts'
/** The website's address. Locally a proxy hides it from the API, so ORIGIN supplies it. */
export const site = (c: Context) => process.env.ORIGIN || new URL(c.req.url).origin
export const session = (c: Context) => hash(getCookie(c, 'solea') ?? '')
export async function login(c: Context, credentials?: { email: string; password: string }) {
  const key = randomBytes(32).toString('hex')
  let tenant = crypto.randomUUID().toString()
  if (credentials) {
    const [user] = await sql`select password from users where email=${credentials.email}`
    if (!(await checkPassword(credentials.password, user?.password)))
      throw new HTTPException(401, { message: 'That email and password do not match.' })
    tenant = 'main'
  } else await transaction(tenant, (t) => seed(t, tenant))
  await sql`delete from sessions where expires<now() or hash=${session(c)}`
  await sql`delete from estates where tenant!='main' and created<now()-interval '1 day' and not exists(select 1 from sessions s where s.tenant=estates.tenant)`
  await sql`insert into sessions values(${hash(key)},${tenant},${credentials?.email ?? null},now()+interval '8 hours')`
  setCookie(c, 'solea', key, {
    httpOnly: true,
    sameSite: 'Strict',
    secure: site(c).startsWith('https:'),
    path: '/',
    maxAge: 28800,
  })
  return c.json({ ok: true })
}
