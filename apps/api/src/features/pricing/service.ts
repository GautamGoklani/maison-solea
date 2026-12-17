import { nights, plural, shift, type Stay, type Room, type Item } from '../../../../../packages/shared/index.ts'
export type Rate = { arrival: string; departure: string; category: string; price: number }
// Every line is a whole rupee, so the lines always add up to the total.
const rupees = (paise: number) => Math.round(paise / 100) * 100
export function price(
  room: Room,
  s: Stay,
  extras: Item[],
  rates: Rate[],
  discount: number,
  tax: number,
) {
  const n = nights(s.arrival, s.departure)
  const lines: Record<string, number> = {
    [plural(n, 'night') + ' × ' + plural(s.quantity, 'room')]: rupees(room.price * n * s.quantity),
  }
  let seasonal = 0,
    weekend = 0
  for (let i = 0; i < n; i++) {
    const date = shift(s.arrival, i)
    const rate =
      rates.find((r) => r.category === room.id && r.arrival <= date && date < r.departure)?.price ??
      room.price
    seasonal += (rate - room.price) * s.quantity
    if ([5, 6].includes(new Date(date).getUTCDay())) weekend += Math.round(rate / 10) * s.quantity
  }
  if (seasonal) lines['Seasonal adjustment'] = rupees(seasonal)
  if (weekend) lines['Weekend · 10%'] = rupees(weekend)
  const sum = () => Object.values(lines).reduce((a, b) => a + b, 0)
  if (discount) lines['Offer · ' + discount + '%'] = -rupees((sum() * discount) / 100)
  const additional = Math.max(0, s.adults + s.children - 2 * s.quantity)
  if (additional) lines['Extra guests'] = additional * n * 150000
  for (const item of extras) lines['Extra · ' + item.name + ' (' + item.id + ')'] = rupees(item.price)
  lines['Sample tax · ' + tax + '%'] = rupees((sum() * tax) / 100)
  return { lines, total: sum() }
}
