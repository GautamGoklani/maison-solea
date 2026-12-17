import type { Option } from '../../components/controls'
import { today, shift, type Reservation, type resources } from '../../services'
export type Kind = (typeof resources)[number]
export type Row = Record<string, string | number | boolean | string[] | number[]>
export type Data = Record<Kind, Row[]> & {
  bookings: Reservation[]
  calendar: { unit: string; night: string; booking: string | null; block: string | null }[]
  logs: { created: string; action: string }[]
  inbox: {
    unread: number
    items: {
      id: string
      created: string
      unread: boolean
      subject: string
      source: 'booking' | 'enquiry'
      reference: string
    }[]
  }
  demo: boolean
  email: string
}
export type Action = (path: string, body: unknown) => Promise<boolean>
export const labels: Record<string, string> = {
  overview: 'Overview',
  inbox: 'Inbox',
  new: 'New booking',
  reservations: 'Reservations',
  calendar: 'Calendar',
  guests: 'Guests',
  enquiries: 'Enquiries',
  categories: 'Room categories',
  rooms: 'Physical rooms',
  rates: 'Seasonal rates',
  blocks: 'Maintenance',
  experiences: 'Experiences & extras',
  coupons: 'Offers',
  reviews: 'Reviews',
  settings: 'Hotel settings',
  analytics: 'Reports',
  logs: 'Activity log',
  profile: 'Profile',
}
export const groups: [string, string[]][] = [
  ['Today', ['overview', 'inbox', 'calendar']],
  ['Bookings', ['new', 'reservations', 'guests', 'enquiries']],
  ['Rooms & rates', ['categories', 'rooms', 'rates', 'blocks']],
  ['Website', ['experiences', 'coupons', 'reviews', 'settings']],
  ['Records', ['analytics', 'logs', 'profile']],
]
export type FieldDef = {
  name: string
  label: string
  type?:
    | 'area'
    | 'email'
    | 'number'
    | 'price'
    | 'list'
    | 'check'
    | 'date'
    | 'time'
    | 'select'
    | 'photo'
    | 'photos'
  options?: Option[] | 'categories' | 'rooms'
  help?: string
  optional?: boolean
  /** Only typed when the record is first added. */
  once?: boolean
}
const active = (label: string): FieldDef => ({ name: 'active', label, type: 'check' }),
  name: FieldDef = { name: 'name', label: 'Name' },
  description: FieldDef = { name: 'description', label: 'Description', type: 'area' },
  image: FieldDef = { name: 'image', label: 'Cover photograph', type: 'photo' },
  dates: FieldDef[] = [
    { name: 'arrival', label: 'First night', type: 'date' },
    { name: 'departure', label: 'Ends on', type: 'date', help: 'The night before this date is the last.' },
  ]
export const fields: Record<Kind, FieldDef[]> = {
  categories: [
    name,
    description,
    { name: 'kind', label: 'Room type', type: 'select', options: ['Room', 'Suite', 'Villa'] },
    { name: 'price', label: 'Price a night (₹)', type: 'price' },
    { name: 'capacity', label: 'Guests per room', type: 'number' },
    { name: 'size', label: 'Size (m²)', type: 'number' },
    { name: 'bed', label: 'Beds', help: 'For example: King bed' },
    { name: 'amenities', label: 'Amenities', type: 'list', help: 'Separate with commas.' },
    image,
    { name: 'images', label: 'Gallery photographs', type: 'photos' },
    active('Show on the website'),
  ],
  rooms: [
    { name: 'id', label: 'Room number', once: true, help: 'For example: 107. It cannot be changed later.' },
    { name: 'category', label: 'Room category', type: 'select', options: 'categories' },
    active('In service'),
  ],
  experiences: [
    name,
    description,
    {
      name: 'type',
      label: 'Show as',
      type: 'select',
      options: [
        ['experience', 'Experience (listed on the Experiences page)'],
        ['addon', 'Stay add-on (offered only while booking)'],
      ],
    },
    { name: 'price', label: 'Price per stay (₹)', type: 'price' },
    image,
    active('Available to guests'),
  ],
  coupons: [
    { name: 'id', label: 'Offer code', once: true, help: 'What guests type, such as SUMMER20. It cannot be changed later.' },
    name,
    description,
    { name: 'price', label: 'Discount (%)', type: 'number' },
    { name: 'minNights', label: 'Minimum nights', type: 'number' },
    image,
    active('Available to guests'),
  ],
  rates: [
    { name: 'category', label: 'Room category', type: 'select', options: 'categories' },
    ...dates,
    { name: 'price', label: 'Price a night (₹)', type: 'price' },
    active('In use'),
  ],
  blocks: [
    { name: 'unit', label: 'Room', type: 'select', options: 'rooms' },
    ...dates,
    active('Keep this room closed'),
  ],
  reviews: [{ ...name, label: 'Guest', help: 'For example: Mira · Pune' }, { ...description, label: 'Review' }, active('Show on the website')],
  guests: [
    { name: 'name', label: 'Full name' },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'phone', label: 'Phone' },
    { name: 'country', label: 'Country' },
    { name: 'time', label: 'Arrival time', type: 'time' },
    { name: 'occasion', label: 'Occasion', optional: true },
    { name: 'requests', label: 'Special requests', type: 'area', optional: true },
  ],
  enquiries: [
    { name: 'name', label: 'Full name' },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'phone', label: 'Phone' },
    { name: 'message', label: 'Message', type: 'area' },
    active('Still open'),
  ],
  settings: [
    { name: 'name', label: 'Hotel name', help: 'Used in browser titles and confirmations.' },
    { name: 'email', label: 'Contact email', type: 'email', help: 'Shown to guests.' },
    { name: 'price', label: 'Tax (%)', type: 'number' },
  ],
}
const item = { active: true, name: '', description: '', image: 1, price: 100000 },
  range = { active: true, arrival: today(), departure: shift(today(), 1) }
/** Starting values for a new record. Kinds without one cannot be added by hand. */
export const defaults: Partial<Record<Kind, Row>> = {
  categories: {
    ...item,
    capacity: 2,
    kind: 'Room',
    bed: 'King bed',
    size: 45,
    amenities: ['Wi-Fi'],
    images: [1, 7],
  },
  rooms: { id: '', active: true, category: '' },
  experiences: { ...item, type: 'experience' },
  coupons: { ...item, id: '', price: 10, minNights: 1 },
  rates: { ...range, category: '', price: 950000 },
  blocks: { ...range, unit: '' },
  reviews: { active: true, name: '', description: '' },
}
export const singular: Record<Kind, string> = {
  categories: 'room category',
  rooms: 'room',
  experiences: 'experience or extra',
  coupons: 'offer',
  rates: 'seasonal rate',
  blocks: 'maintenance',
  reviews: 'review',
  guests: 'guest',
  enquiries: 'enquiry',
  settings: 'hotel settings',
}
