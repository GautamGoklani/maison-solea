import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { shift, today, stay, type Stay } from '../packages/shared/index.ts'
import { price } from '../apps/api/src/features/pricing/service.ts'
import { seed } from '../packages/database/seeds/index.ts'
import { reserve, change, quotes } from '../apps/api/src/features/bookings/service.ts'
import { save } from '../apps/api/src/features/dashboard/service.ts'
process.loadEnvFile()
const { sql, transaction } = await import('../packages/database/index.ts')
const k = 'test-' + crypto.randomUUID()
const s: Stay = {
  arrival: shift(today(), 80),
  departure: shift(today(), 83),
  quantity: 1,
  category: 'presidential-villa',
  adults: 2,
  children: 0,
  extras: [],
  coupon: '',
}
const g = {
  name: 'Test Guest',
  email: 'test@example.test',
  time: '16:00',
  phone: '12345678',
  country: 'India',
  requests: '',
  occasion: '',
}
const book = (input: Stay) => transaction(k, (t) => reserve(t, k, input, g, null))
const get = (input: Stay) => transaction(k, (t) => quotes(t, k, input))
beforeAll(() => transaction(k, (t) => seed(t, k)), 30000)
afterAll(async () => {
  await sql`delete from estates where tenant=${k}`
  await sql.end()
})
describe('Hotel', () => {
  it('validates dates and parties', () => {
    for (const arrival of [s.departure, shift(today(), -1), '2027-02-30'])
      expect(stay.safeParse({ ...s, arrival }).success).toBe(false)
    expect(stay.safeParse({ ...s, quantity: 3 }).success).toBe(false)
  })
  it('prices weekend, seasonal, coupon, tax, extras and extra guest', async () => {
    const room = (await get(s))[0].room
    const input = { ...s, arrival: '2030-01-04', departure: '2030-01-06', adults: 3 }
    const result = price(
      room,
      input,
      [{ ...room, price: 10000 }],
      [{ ...input, category: room.id, price: 100000 }],
      10,
      12,
    )
    // Every line is a whole rupee, so ₹609.60 of tax becomes ₹610.
    expect(result.total).toBe(220000 * 0.9 + 300000 + 10000 + 61000)
    await expect(get({ ...s, coupon: 'INVALID' })).rejects.toThrow(/code/)
  })
  it('serializes competing stays, persists one, releases on cancellation, permits turnover', async () => {
    const results = await Promise.allSettled([book(s), book(s), book(s)])
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    const [b] = await sql`select id from bookings where tenant=${k} and stay->>'arrival'=${s.arrival}`
    expect(b.id).toBeTruthy()
    await expect(book({ ...s, arrival: shift(s.arrival, 1) })).rejects.toThrow(/unavailable/)
    await book({ ...s, arrival: s.departure, departure: shift(s.departure, 2) })
    await transaction(k, (t) => change(t, k, b.id, 'cancelled'))
    await book(s)
  })
  it('blocks maintenance and allocates multiple distinct rooms', async () => {
    const input = { ...s, category: 'private-pool-villa', quantity: 2 }
    await transaction(k, (t) => save(t, k, 'blocks', { ...s, unit: '501', id: 'repair', active: true }))
    await expect(book(input)).rejects.toThrow(/unavailable/)
    await transaction(k, (t) => save(t, k, 'blocks', { ...s, unit: '501', id: 'repair', active: false }))
    const b = await book(input)
    const nights = await sql`select unit from occupancy where tenant=${k} and booking=${b.id}`
    expect(nights).toHaveLength(6)
    expect(new Set(nights.map((n) => n.unit)).size).toBe(2)
    await expect(book({ ...s, category: 'garden-retreat-room', adults: 3 })).rejects.toThrow(
      /unavailable/,
    )
  })
})

it('releases expired holds and commits only notifications for successful transactions', async () => {
  const dates = { ...s, arrival: shift(today(), 120), departure: shift(today(), 122) }
  const pending = await transaction(k, (t) => reserve(t, k, dates, g, null, 'pending'))
  await expect(book(dates)).rejects.toThrow(/unavailable/)
  await sql`update bookings set created=now()-interval '16 minutes' where tenant=${k} and id=${pending.id}`
  await book(dates)
  const notices = await sql`select subject from notifications where tenant=${k} and reference=${pending.id} order by id`
  expect(notices.map(n => n.subject)).toEqual(['Approval requested', 'Reservation expired'])
  const other = { ...s, arrival: shift(today(), 160), departure: shift(today(), 162) }
  const count = async () => (await sql`select count(*) as n from notifications where tenant=${k}`)[0].n
  const before = await count()
  await expect(transaction(k, async t => {
    await reserve(t, k, other, g, null)
    throw new Error('rollback test')
  })).rejects.toThrow('rollback test')
  expect(await count()).toEqual(before)
  await book(other)
})
