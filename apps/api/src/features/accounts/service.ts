import { randomBytes } from 'node:crypto'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { HTTPException } from 'hono/http-exception'
import type { Context } from 'hono'
import type { z } from 'zod'
import { sql, transaction, type Tx } from '../../../../../packages/database/index.ts'
import type { Account, signIn, signUp } from '../../../../../packages/shared/index.ts'
import { checkPassword, hashPassword } from '../auth/password.ts'
import { site } from '../auth/session.ts'
import { fail, hash } from '../bookings/service.ts'
const cookie = 'solea_guest'
const days = 30
const key = (c: Context) => hash(getCookie(c, cookie) ?? '')
type Guest = { id: string; name: string; email: string }
/** The signed-in guest for this workspace, if any. */
export async function current(c: Context, k: string) {
  if (!getCookie(c, cookie)) return
  const [row] = await sql<
    Guest[]
  >`select a.id,a.name,a.email from account_sessions s join accounts a on a.tenant=s.tenant and a.id=s.account where s.hash=${key(c)} and s.tenant=${k} and s.expires>now()`
  return row as Guest | undefined
}
export async function required(c: Context, k: string) {
  const account = await current(c, k)
  if (!account) throw new HTTPException(401, { message: 'Please sign in to your account.' })
  return account
}
async function open(c: Context, k: string, account: string) {
  const token = randomBytes(32).toString('hex')
  await sql`delete from account_sessions where expires<now() or hash=${key(c)}`
  await sql`insert into account_sessions values(${hash(token)},${k},${account},now()+${String(days)}::integer*interval '1 day')`
  setCookie(c, cookie, token, {
    httpOnly: true,
    sameSite: 'Strict',
    secure: site(c).startsWith('https:'),
    path: '/',
    maxAge: days * 86400,
  })
}
export async function register(c: Context, k: string, input: z.infer<typeof signUp>) {
  const email = input.email.toLowerCase(),
    id = crypto.randomUUID(),
    password = await hashPassword(input.password)
  await transaction(k, async (t) => {
    const added =
      await t`insert into accounts(tenant,id,email,name,password) values(${k},${id},${email},${input.name},${password}) on conflict do nothing returning id`
    if (!added.length) fail('An account with this email already exists. Please sign in.')
  })
  await open(c, k, id)
}
export async function authenticate(c: Context, k: string, input: z.infer<typeof signIn>) {
  const [row] =
    await sql`select id,password from accounts where tenant=${k} and email=${input.email.toLowerCase()}`
  if (!(await checkPassword(input.password, row?.password)))
    throw new HTTPException(401, { message: 'That email and password do not match.' })
  await open(c, k, row.id)
}
export async function leave(c: Context) {
  await sql`delete from account_sessions where hash=${key(c)}`
  deleteCookie(c, cookie, { path: '/' })
}
/** Callers must hold a private link to the booking. Knowing an email address is never enough. */
export async function claim(t: Tx, k: string, id: string, account: string) {
  const [row] =
    await t`update bookings set account=${account} where tenant=${k} and id=${id} and (account is null or account=${account}) returning id`
  if (!row) fail('This booking is already in another account.')
}
export async function profile(t: Tx, k: string, account: Guest): Promise<Account> {
  const bookings = await t<
    Account['bookings']
  >`select id,status,stay,quote from bookings where tenant=${k} and account=${account.id} order by stay->>'arrival' desc`
  return { name: account.name, email: account.email, bookings }
}
