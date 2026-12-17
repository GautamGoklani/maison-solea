import { createHash } from 'node:crypto'
import { sql } from '../../../../../packages/database/index.ts'
// A slow hash would use far more than the 10 ms of CPU a hosted worker gets, so PostgreSQL does it
// while the API waits. The password is digested first: bcrypt reads only 72 bytes, and the database
// never receives what the guest typed.
const digest = (password: string) => createHash('sha256').update(password).digest('base64')
export async function hashPassword(password: string) {
  const [row] = await sql`select crypt(${digest(password)},gen_salt('bf',11)) as hash`
  return row.hash as string
}
const nobody = '$2a$11$abcdefghijklmnopqrstuuWzKLkH1h0vXf8nE5Z6S5yqfJ6hFQ1aK'
/** Does the same work when there is no stored password, so timing reveals nothing. */
export async function checkPassword(password: string, stored?: string) {
  const known = stored ?? nobody
  const [row] = await sql`select crypt(${digest(password)},${known})=${known} as ok`
  return !!stored && row.ok === true
}
