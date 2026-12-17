import { HTTPException } from 'hono/http-exception'
import { createHash, randomBytes } from 'node:crypto'
import {
  type Stay,
  type Guest,
  type Coupon,
  type Item,
  type Room,
  beforeCheckIn,
  nights,
  plural,
  today,
  transitions,
} from '../../../../../packages/shared/index.ts'
import type { Tx } from '../../../../../packages/database/index.ts'
import { price, type Rate } from '../pricing/service.ts'
import { inventory, allocate, list, log } from './repository.ts'
export const hash = (s: string) => createHash('sha256').update(s).digest('hex')
export function fail(message: string): never {
  throw new HTTPException(409, { message })
}
async function coupon(t: Tx, k: string, code: string, retired: boolean) {
  const [row] =
    await t`select data from catalog where tenant=${k} and kind='coupons' and id=${code.toLowerCase()} and (${retired} or data->>'active'='true')`
  return row?.data as Coupon | undefined
}
/** Why an offer code cannot be used for this stay, or undefined when it can. */
export async function offerProblem(t: Tx, k: string, s: Stay, retired = false) {
  if (!s.coupon) return
  const promo = await coupon(t, k, s.coupon, retired)
  if (!promo) return 'We don’t recognise the offer code ' + s.coupon + '.'
  if (nights(s.arrival, s.departure) < (promo.minNights ?? 1))
    return s.coupon + ' needs a stay of ' + plural(promo.minNights, 'night') + ' or more.'
}
/** Pass `existing` to price a saved booking: it keeps what it already holds, even if since retired. */
export async function quotes(t: Tx, k: string, s: Stay, existing = '') {
  const rows =
    await t`select kind,data from catalog where tenant=${k} and kind in ('settings','categories','experiences','rates') and (data->>'active'='true' or (${!!existing} and (kind='categories' and id=${s.category ?? ''} or kind='experiences' and id=any(${s.extras})))) order by id`
  const data = <T>(kind: string): T[] => rows.filter((r) => r.kind === kind).map((r) => r.data)
  const problem = await offerProblem(t, k, s, !!existing)
  if (problem) fail(problem)
  const promo = s.coupon ? await coupon(t, k, s.coupon, !!existing) : undefined
  const extras = data<Item>('experiences').filter((i) => s.extras.includes(i.id))
  if (extras.length !== s.extras.length) fail('Please review your selected extras.')
  const free = await inventory(t, k, s, existing)
  return data<Room>('categories')
    .map((room) => ({ room, open: free.filter((u) => u.category === room.id).length }))
    .map(({ room, open }) => ({
      room,
      free: open,
      available: room.capacity * s.quantity >= s.adults + s.children ? open : 0,
      ...price(
        room,
        s,
        extras,
        data<Rate>('rates'),
        promo?.price ?? 0,
        data<Item>('settings')[0]?.price ?? 12,
      ),
    }))
    .sort((a, b) => a.total - b.total)
}
/** New price for a saved booking on other dates. An offer that no longer qualifies is dropped. */
export async function quoteChange(t: Tx, k: string, id: string, s: Stay) {
  const offerDropped = !!(await offerProblem(t, k, s, true))
  const stay = offerDropped ? { ...s, coupon: '' } : s
  const quote = (await quotes(t, k, stay, id)).find((q) => q.room.id === s.category)
  if (!quote) fail('This room category is no longer offered.')
  return { quote, stay, offerDropped, available: quote.available >= s.quantity }
}
/** Adds a private link. Earlier links keep working, up to the ten most recent. */
export async function createLink(t: Tx, k: string, id: string) {
  const token = randomBytes(32).toString('hex')
  await t`insert into booking_links(hash,tenant,booking) values(${hash(token)},${k},${id})`
  await t`delete from booking_links where tenant=${k} and booking=${id} and hash not in (select hash from booking_links where tenant=${k} and booking=${id} order by created desc limit 10)`
  return token
}
export async function reserve(
  t: Tx,
  k: string,
  s: Stay,
  g: Guest,
  expected: number | null,
  status = 'confirmed',
  edit?: string,
  requested?: string[],
) {
  const revised = edit ? await quoteChange(t, k, edit, s) : undefined
  if (revised) s = revised.stay
  const q = revised?.quote ?? (await quotes(t, k, s)).find((q) => q.room.id === s.category)
  if (!q || q.available < s.quantity) fail('Room unavailable. Choose another room or dates.')
  if (expected !== null && q.total !== expected)
    fail('The price changed. Refresh and review your total.')
  const held: string[] = []
  if (edit) {
    const [b] = await list(t, k, edit)
    held.push(...b.units)
    await t`delete from occupancy where tenant=${k} and booking=${edit}`
  }
  // Keep the guest in the same rooms when a date change allows it.
  const free = (await inventory(t, k, s))
    .filter((u) => u.category === s.category)
    .map((u) => u.id)
    .sort((a, b) => Number(held.includes(b)) - Number(held.includes(a)))
  const units = requested ?? free.slice(0, s.quantity)
  if (
    new Set(units).size !== s.quantity ||
    units.length !== s.quantity ||
    units.some((u) => !free.includes(u))
  )
    fail('Choose available units of the correct category.')
  const id = edit ?? 'MS-' + randomBytes(6).toString('hex').toUpperCase()
  if (edit)
    await t`update bookings set stay=${JSON.stringify(s)}::jsonb,quote=${JSON.stringify(q)}::jsonb,units=${units} where tenant=${k} and id=${id}`
  else {
    await t`insert into guests values(${k},${id},${JSON.stringify(g)}::jsonb)`
    await t`insert into bookings(tenant,id,guest,status,stay,quote,units) values(${k},${id},${id},${status},${JSON.stringify(s)}::jsonb,${JSON.stringify(q)}::jsonb,${units})`
  }
  await allocate(t, k, units, s, id, null)
  await log(t, k, (edit ? 'Reassigned ' : status + ' ') + id)
  return { id, token: edit ? '' : await createLink(t, k, id) }
}
export async function change(t: Tx, k: string, id: string, status: string, byGuest = false) {
  const [b] = await list(t, k, id)
  if (!b || !transitions[b.status]?.includes(status)) fail('Status change unavailable.')
  if (byGuest && !beforeCheckIn(b.stay.arrival))
    fail('Online cancellation closed at 2 pm on your arrival date. Please contact the hotel.')
  if (b.status === 'confirmed' && status === 'checked out' && today() < b.stay.departure)
    fail('A stay can be recorded as completed from its departure date. Check the guest in first.')
  if (status === 'checked in' && (today() < b.stay.arrival || today() >= b.stay.departure))
    fail('Check-in is only possible between the arrival and departure dates.')
  if (status === 'no-show' && today() < b.stay.arrival) fail('A no-show can be recorded from the arrival date.')
  if (!transitions[status]) await t`delete from occupancy where tenant=${k} and booking=${id}`
  await t`update bookings set status=${status} where tenant=${k} and id=${id}`
  await log(t, k, status + ' ' + id)
}
