import { z } from 'zod'
export const plural = (n: number, one: string, many = one + 's') => n + ' ' + (n === 1 ? one : many)
// Plain-language defaults. A message set on a field still takes precedence.
z.config({
  customError: (issue) => {
    if (issue.code === 'invalid_type')
      return issue.input === undefined ? 'Please fill this in.' : 'Please enter a valid value.'
    if (issue.code === 'too_small') {
      if (issue.origin === 'string')
        return Number(issue.minimum) <= 1
          ? 'Please fill this in.'
          : 'Enter at least ' + plural(Number(issue.minimum), 'character') + '.'
      if (issue.origin === 'array') return 'Add at least ' + issue.minimum + '.'
      return issue.inclusive
        ? 'Must be ' + issue.minimum + ' or more.'
        : 'Must be more than ' + issue.minimum + '.'
    }
    if (issue.code === 'too_big')
      return issue.origin === 'string'
        ? 'Keep this under ' + plural(Number(issue.maximum), 'character') + '.'
        : 'Must be ' + issue.maximum + ' or less.'
    if (issue.code === 'invalid_format')
      return issue.format === 'email'
        ? 'Enter an email address, such as name@example.com.'
        : issue.format === 'date'
          ? 'Choose a valid date.'
          : 'Please check the format.'
    return 'Please enter a valid value.'
  },
})
export const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10)
export const shift = (date: string, n: number) =>
  new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10)
export const nights = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400000
export const party = (s: { adults: number; children: number; quantity: number }) =>
  [
    plural(s.adults, 'adult'),
    ...(s.children ? [plural(s.children, 'child', 'children')] : []),
    plural(s.quantity, 'room'),
  ].join(' · ')
export const holdMinutes = 15
/** Guests can change or cancel until check-in opens: 2 pm hotel time on the arrival date. */
export const beforeCheckIn = (arrival: string) => Date.now() < Date.parse(arrival + 'T14:00:00+05:30')
export const earlyCheckIn = 'extra-10'
export const times = Array.from(
  { length: 48 },
  (_, i) => String(Math.floor(i / 2)).padStart(2, '0') + ':' + (i % 2 ? '30' : '00'),
)
export const arrivalTimes = (extras: string[]) =>
  times.filter((t) => t >= (extras.includes(earlyCheckIn) ? '11:00' : '14:00'))
const id = z.string().regex(/^[a-z0-9-]{1,64}$/)
const count = z.number().int().min(1).max(24)
export const stay = z
  .object({
    arrival: z.iso.date(),
    departure: z.iso.date(),
    adults: count,
    children: count.or(z.literal(0)),
    quantity: count.max(8),
    extras: z.array(id).max(24),
    coupon: z.string().trim().toUpperCase().max(32),
    category: id.optional(),
  })
  .refine(
    (x) =>
      x.arrival >= today() &&
      x.arrival < '9999-01-01' &&
      x.arrival < x.departure &&
      nights(x.arrival, x.departure) <= 60 &&
      x.adults >= x.quantity,
    'Choose 1–60 nights from today and at least one adult per room.',
  )
export const contact = z.object({
  name: z.string().trim().min(2, 'Enter your full name.').max(100),
  email: z.email().max(180),
  phone: z
    .string()
    .trim()
    .max(25, 'Enter a shorter phone number.')
    .regex(/^[+() 0-9-]*$/, 'Use only numbers, spaces and + ( ) - in the phone number.')
    .refine((v) => v.replace(/\D/g, '').length >= 7, 'Enter a phone number with at least 7 digits.'),
})
export const guest = contact.extend({
  country: z.string().trim().min(2, 'Enter your country.').max(80),
  requests: z.string().max(800),
  occasion: z.string().max(100),
  time: z.iso.time(),
})
export const booking = z
  .object({
    stay,
    guest,
    hold: z.boolean().optional(),
    accepted: z.literal(true, 'Please accept the policies.'),
    expected: z.number().int().positive(),
  })
  .refine((b) => arrivalTimes(b.stay.extras).includes(b.guest.time.slice(0, 5)), {
    path: ['guest', 'time'],
    message: 'Arrivals are from 2 pm, or from 11 am with early check-in.',
  })
const password = z.string().min(10, 'Use at least 10 characters.').max(180)
export const signUp = z.object({ name: contact.shape.name, email: contact.shape.email, password })
export const signIn = z.object({
  email: contact.shape.email,
  password: z.string().min(1, 'Enter your password.').max(180),
})
export const lookup = z.object({
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^(MS|AV)-[0-9A-F]{12}$/, 'Enter the reference from your confirmation, such as MS-12AB34CD56EF.'),
  email: contact.shape.email,
})
/** First message for each field, ready to show beside it. */
export function problems(result: z.ZodSafeParseResult<unknown>) {
  const found: Record<string, string> = {}
  for (const issue of result.error?.issues ?? []) found[String(issue.path[0] ?? '')] ??= issue.message
  return found
}
export const enquiry = contact.extend({ message: z.string().trim().min(5, 'Tell us a little more.').max(1500) })
export const transitions: Record<string, string[]> = {
  pending: ['confirmed', 'rejected', 'cancelled', 'expired'],
  confirmed: ['checked in', 'checked out', 'cancelled', 'no-show'],
  'checked in': ['checked out'],
}
export const resources = [
  'categories',
  'rooms',
  'experiences',
  'coupons',
  'rates',
  'blocks',
  'reviews',
  'settings',
  'enquiries',
  'guests',
] as const
export const money = (p: number) =>
  (p < 0 ? '−₹' : '₹') + Math.abs(Math.round(p / 100)).toLocaleString('en-IN')
/** Confirmed, but the arrival date went by without a check-in. */
export const overdue = (b: { status: string; stay: { arrival: string } }) =>
  b.status === 'confirmed' && b.stay.arrival < today()
export type Stay = z.infer<typeof stay>
export type Guest = z.infer<typeof guest>
export type Item = {
  id: string
  name: string
  price: number
  description: string
  image: number
  active: boolean
}
export type Experience = Item & { type: 'experience' | 'addon' }
export type Coupon = Item & { minNights: number }
export type Room = Item & {
  capacity: number
  size: number
  bed: string
  amenities: string[]
  images: number[]
  kind: string
}
/** `free` counts unbooked rooms. `available` is 0 when the party does not fit the rooms chosen. */
export type Quote = {
  room: Room
  available: number
  free: number
  lines: Record<string, number>
  total: number
}
export type Availability = { quotes: Quote[]; offerError?: string }
export type Reservation = {
  id: string
  status: string
  stay: Stay
  quote: Quote
  guest: Guest
  units: string[]
  created: string
}
export type Catalog = {
  categories: Room[]
  demo: boolean
  experiences: Experience[]
  reviews: Item[]
  coupons: Coupon[]
  settings: { name: string; email: string; price: number }[]
}
export type ManagedStay = Reservation & { demo: boolean; linked: boolean }
export type Change = { quote: Quote; stay: Stay; available: boolean; offerDropped: boolean }
export type Account = {
  name: string
  email: string
  bookings: Pick<Reservation, 'id' | 'status' | 'stay' | 'quote'>[]
}
