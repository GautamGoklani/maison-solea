import { afterAll, beforeAll, expect, it } from 'vitest'
import { arrivalTimes, booking, earlyCheckIn, overdue, shift, today } from '../packages/shared/index.ts'
import type { Reservation, Stay } from '../packages/shared/index.ts'
import { change, createLink, quoteChange, reserve } from '../apps/api/src/features/bookings/service.ts'
import { create } from '../apps/api/src/features/dashboard/service.ts'
import { list } from '../apps/api/src/features/bookings/repository.ts'
process.loadEnvFile()
const { app } = await import('../apps/api/src/app.ts')
const { sql, transaction } = await import('../packages/database/index.ts')
const post = (path: string, body: unknown, cookie = '') =>
  app.request('/api/' + path, {
    method: 'POST',
    headers: { origin: process.env.ORIGIN!, cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0]
const g = {
  name: 'Test Guest',
  email: 'test@example.test',
  time: '16:00',
  phone: '12345678',
  country: 'India',
  requests: '',
  occasion: '',
}
const s: Stay = {
  arrival: shift(today(), 200),
  departure: shift(today(), 203),
  quantity: 1,
  category: 'lake-view-suite',
  adults: 2,
  children: 0,
  extras: [],
  coupon: '',
}
let cookie = '',
  k = ''
// Everything runs in a throwaway demo, so the hotel's own records are never touched.
beforeAll(async () => {
  cookie = cookieOf(await post('demo', {}))
  const { createHash } = await import('node:crypto')
  const hash = createHash('sha256').update(cookie.split('=')[1]).digest('hex')
  k = (await sql`select tenant from sessions where hash=${hash}`)[0].tenant
  expect(k).not.toBe('main')
}, 30000)
afterAll(async () => {
  if (k && k !== 'main') await sql`delete from estates where tenant=${k}`
  await sql.end()
})
const total = async (input: Stay) => {
  const body = await (await post('availability', input, cookie)).json()
  return body.quotes.find((q: { room: { id: string } }) => q.room.id === input.category).total
}
async function book(input: Stay, jar = cookie) {
  const res = await post(
    'bookings',
    { stay: input, guest: g, accepted: true, expected: await total(input) },
    jar,
  )
  expect(res.status).toBe(201)
  return (await res.json()) as { id: string; token: string }
}

it('rejects only the offer code and keeps rooms and prices', async () => {
  const plain = await total(s)
  const wrong = await (await post('availability', { ...s, coupon: 'NOPE' }, cookie)).json()
  expect(wrong.offerError).toMatch(/NOPE/)
  expect(wrong.quotes).toHaveLength(6)
  expect(await total({ ...s, coupon: 'NOPE' })).toBe(plain)
  const short = { ...s, departure: shift(s.arrival, 2), coupon: 'SLOW15' }
  expect((await (await post('availability', short, cookie)).json()).offerError).toMatch(/3 nights/)
  expect(await total({ ...s, coupon: 'SLOW15' })).toBeLessThan(plain)
})

it('accepts early arrival only with the early check-in extra', () => {
  expect(arrivalTimes([])[0]).toBe('14:00')
  expect(arrivalTimes([earlyCheckIn])[0]).toBe('11:00')
  const input = { stay: s, guest: { ...g, time: '11:30' }, accepted: true, expected: 1 }
  expect(booking.safeParse(input).success).toBe(false)
  expect(booking.safeParse({ ...input, stay: { ...s, extras: [earlyCheckIn] } }).success).toBe(true)
})

it('bills whole rupees that add up to the total', async () => {
  const { id } = await book({ ...s, extras: ['extra-10'], coupon: 'LAKE10' })
  const [b] = await transaction(k, (t) => list(t, k, id))
  const lines = Object.entries(b.quote.lines)
  expect(lines.every(([, n]) => n % 100 === 0)).toBe(true)
  expect(lines.reduce((a, [, n]) => a + n, 0)).toBe(b.quote.total)
})

it('lets a guest change dates at the quoted price and keeps the room', async () => {
  const input = { ...s, arrival: shift(today(), 230), departure: shift(today(), 233) }
  const { id, token } = await book(input)
  const before = (await transaction(k, (t) => list(t, k, id)))[0]
  const next = { arrival: shift(input.arrival, 1), departure: shift(input.departure, 2) }
  const offer = await (await post('manage/dates', { token, ...next }, cookie)).json()
  expect(offer.available).toBe(true)
  expect((await post('manage/dates', { token, ...next, expected: offer.quote.total + 100 }, cookie)).status).toBe(
    409,
  )
  expect((await post('manage/dates', { token, ...next, expected: offer.quote.total }, cookie)).status).toBe(200)
  const after = (await transaction(k, (t) => list(t, k, id)))[0]
  expect(after.stay).toMatchObject(next)
  expect(after.units).toEqual(before.units)
  expect(after.quote.total).toBe(offer.quote.total)
})

it('drops an offer that the new dates no longer qualify for', async () => {
  const input = { ...s, arrival: shift(today(), 250), departure: shift(today(), 254), coupon: 'SLOW15' }
  const { id } = await book(input)
  const short = { ...input, departure: shift(input.arrival, 2) }
  const result = await transaction(k, (t) => quoteChange(t, k, id, short))
  expect(result.offerDropped).toBe(true)
  expect(result.stay.coupon).toBe('')
})

it('closes guest changes at check-in while hosts can still cancel', async () => {
  const { id, token } = await book({ ...s, arrival: shift(today(), 260), departure: shift(today(), 262) })
  const past = JSON.stringify({ arrival: shift(today(), -1), departure: shift(today(), 1) })
  await sql`update bookings set stay=stay || ${past}::jsonb where tenant=${k} and id=${id}`
  const res = await post('manage', { token, cancel: true }, cookie)
  expect(res.status).toBe(409)
  expect((await res.json()).error).toMatch(/2 pm/)
  await transaction(k, (t) => change(t, k, id, 'cancelled'))
})

it('flags missed stays and lets the host close them', async () => {
  const { id } = await book({ ...s, arrival: shift(today(), 270), departure: shift(today(), 272) })
  const read = async () => (await transaction(k, (t) => list(t, k, id)))[0] as Reservation
  expect(overdue(await read())).toBe(false)
  await expect(transaction(k, (t) => change(t, k, id, 'checked out'))).rejects.toThrow(/departure date/)
  const past = JSON.stringify({ arrival: shift(today(), -4), departure: shift(today(), -2) })
  await sql`update bookings set stay=stay || ${past}::jsonb where tenant=${k} and id=${id}`
  expect(overdue(await read())).toBe(true)
  await transaction(k, (t) => change(t, k, id, 'checked out'))
  expect(overdue(await read())).toBe(false)
})

it('finds a lost booking by reference and email, and earlier links keep working', async () => {
  const { id, token } = await book({ ...s, arrival: shift(today(), 280), departure: shift(today(), 282) })
  expect((await post('lookup', { reference: id, email: 'other@example.test' }, cookie)).status).toBe(409)
  const found = await (await post('lookup', { reference: id, email: 'TEST@example.test' }, cookie)).json()
  const sent = await transaction(k, (t) => createLink(t, k, id))
  for (const link of [token, found.token, sent])
    expect((await (await post('manage', { token: link }, cookie)).json()).id).toBe(id)
  // Another visitor cannot open a demo booking, even with its link.
  expect((await post('manage', { token })).status).toBe(409)
})

it('keeps bookings in a guest account without exposing other people’s', async () => {
  const details = { name: 'Test Guest', email: 'account@example.test', password: 'a long password' }
  const jar = cookie + '; ' + cookieOf(await post('account/register', details, cookie))
  expect((await post('account/register', details, cookie)).status).toBe(409)
  expect((await post('account/login', { ...details, password: 'wrong' }, cookie)).status).not.toBe(200)
  const mine = await book({ ...s, arrival: shift(today(), 290), departure: shift(today(), 292) }, jar)
  const other = await book({ ...s, arrival: shift(today(), 294), departure: shift(today(), 296) })
  const read = async () =>
    (await (await app.request('/api/account', { headers: { cookie: jar } })).json()).account
  expect((await read()).bookings.map((b: { id: string }) => b.id)).toEqual([mine.id])
  expect((await post('account/open', { id: other.id }, jar)).status).toBe(409)
  expect((await post('account/claim', { token: other.token }, jar)).status).toBe(200)
  expect((await read()).bookings).toHaveLength(2)
  expect((await post('account/open', { id: mine.id }, cookie)).status).not.toBe(200)
})

it('never replaces a record when a host adds one', async () => {
  const add = (kind: 'rooms' | 'coupons' | 'reviews', data: unknown) =>
    transaction(k, (t) => create(t, k, kind, data))
  await expect(add('rooms', { id: '101', category: 'garden-retreat-room', active: true })).rejects.toThrow(
    /already exists/,
  )
  await add('reviews', { name: 'Asha · Delhi', description: 'Quiet mornings.', active: true })
  await add('reviews', { name: 'Asha · Delhi', description: 'A second visit.', active: true })
  const rows =
    await sql`select id from catalog where tenant=${k} and kind='reviews' and id like 'asha-delhi%' order by id`
  expect(rows.map((r) => r.id)).toEqual(['asha-delhi', 'asha-delhi-2'])
})

it('refuses rooms taken by someone else while a host moves a stay', async () => {
  const input = { ...s, category: 'presidential-villa', arrival: shift(today(), 300), departure: shift(today(), 302) }
  await book(input)
  await expect(transaction(k, (t) => reserve(t, k, input, g, null))).rejects.toThrow(/unavailable/i)
})
