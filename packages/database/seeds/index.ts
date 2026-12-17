import { randomBytes } from 'node:crypto'
import type { Tx } from '../index.ts'
import { shift, today, type Guest, type Stay } from '../../shared/index.ts'
import { price } from '../../../apps/api/src/features/pricing/service.ts'
const names = [
  'Garden Retreat Room',
  'Heritage Courtyard Room',
  'Lake View Suite',
  'Royal Terrace Suite',
  'Private Pool Villa',
  'Presidential Villa',
]
const rooms = names.map((name, i) => ({
  id: name.toLowerCase().replaceAll(' ', '-'),
  name,
  price: [6500, 8500, 12000, 16500, 24000, 35000][i] * 100,
  image: i + 1,
  images: [i + 1, i + 7, i === 5 ? 10 : 12],
  active: true,
  kind: name.split(' ').at(-1)!,
  capacity: [2, 3, 3, 4, 4, 6][i],
  size: [39, 46, 63, 85, 120, 220][i],
  bed: i === 1 ? 'Twin beds' : i === 5 ? 'Two king beds' : 'King bed',
  amenities: [
    'Wi-Fi',
    'Tea service',
    'Soaking tub',
    ...[
      ['Garden patio'],
      ['Courtyard'],
      ['Lake view', 'Balcony'],
      ['Lake view', 'Terrace'],
      ['Plunge pool', 'Garden patio'],
      ['Lake view', 'Terrace', 'Butler'],
    ][i],
  ],
  description: [
    'Open the shutters to jasmine and neem. A shaded patio catches the last light of the afternoon.',
    'Twin beds dressed in hand-blocked cotton look onto a fountain courtyard, cool even at midday.',
    'A deep window seat frames the lake. Watch the boats return as lamps begin to glow along the far shore.',
    'Step past the canopy bed onto a private roof terrace, with space for supper beneath the stars.',
    'Swim straight from your bedroom into a secluded pool ringed by palms and warm sandstone.',
    'Two bedrooms and a generous salon share a sweep of lake views, with a private host on hand.',
  ][i],
}))
const activities: [string, number, number, string][] = [
  [
    'Spa ritual',
    4200,
    15,
    'Warm sesame oil, a slow massage and rose tea. Allow 75 minutes for one guest.',
  ],
  ['Sunrise yoga', 1500, 16, 'An hour of breathwork and gentle movement for two on the east terrace.'],
  ['Lakeside dining', 3800, 19, 'Share a three-course Mewari lunch for two at the water’s edge.'],
  [
    'Heritage walk',
    1800,
    17,
    'Follow our guide through old gateways to the miniature painters’ quarter. Two hours for two.',
  ],
  [
    'Sunset boat ride',
    2600,
    18,
    'A quiet 45-minute crossing for two as the city turns copper. Subject to weather.',
  ],
  ['Cooking workshop', 3200, 22, 'Grind spices and shape baati with our chef. Includes lunch for two.'],
  [
    'Romantic dinner',
    6500,
    23,
    'A private table on the jetty, marigolds and a five-course supper for two.',
  ],
  [
    'Local sightseeing',
    4500,
    13,
    'Spend half a day with a driver visiting the palace and gardens. Up to four guests.',
  ],
  ['Airport transfer', 2000, 14, 'One-way car for up to four guests.'],
  ['Breakfast package', 1800, 20, 'A morning tray for two on your first morning.'],
  ['Early check-in', 1800, 7, 'From 11 am, subject to confirmation.'],
  ['Late check-out', 1800, 9, 'Until 3 pm, subject to confirmation.'],
]
/** Fills a new workspace. Rows are built first and sent together, so opening a demo stays quick. */
export async function seed(t: Tx, k: string) {
  if (!(await t`insert into estates values(${k}) on conflict do nothing returning tenant`).length) return
  const catalog: { kind: string; id: string; data: object }[] = [],
    units: { id: string; category: string }[] = [],
    guests: { id: string; data: Guest }[] = [],
    bookings: object[] = []
  const put = (kind: string, item: { id: string } & Record<string, unknown>) =>
    catalog.push({ kind, id: item.id, data: { active: true, ...item } })
  for (const [i, r] of rooms.entries()) {
    put('categories', r)
    for (let j = 1; j <= [6, 5, 4, 3, 2, 1][i]; j++)
      units.push({ id: String(100 * (i + 1) + j), category: r.id })
  }
  for (const [i, [name, price, image, description]] of activities.entries())
    put('experiences', {
      id: 'extra-' + i,
      name,
      price: price * 100,
      image,
      description,
      type: i < 8 ? 'experience' : 'addon',
    })
  put('settings', {
    id: 'hotel',
    name: 'Maison Solea',
    email: 'hello@maisonsolea.example',
    price: 12,
  })
  put('coupons', {
    id: 'lake10',
    name: 'A lakeside escape',
    price: 10,
    minNights: 1,
    image: 9,
    description: 'Save 10% on your room with any length of stay.',
  })
  put('coupons', {
    id: 'slow15',
    name: 'Slow mornings',
    price: 15,
    minNights: 3,
    image: 20,
    description: 'Stay three nights or longer and save 15% on your room.',
  })
  const festival = {
    id: 'festival',
    category: rooms[2].id,
    arrival: shift(today(), 21),
    departure: shift(today(), 26),
    price: 1450000,
  }
  put('rates', festival)
  for (const [id, name, description] of [
    [
      '1',
      'Mira · Pune',
      'We sat on the terrace until the last boat came in. By morning, the same table was set for tea.',
    ],
    [
      '2',
      'Kabir · Delhi',
      'My daughter still talks about making baati in the kitchen. We brought home the recipe, written by hand.',
    ],
  ])
    put('reviews', { id, name, description })
  for (let i = 0; i < 14; i++) {
    // Stays in the same category never overlap, so each one can take the first room.
    const offset = [0, -2, 1, 3, 5, 7, 10, 13, 17, 20, 23, 26, 29, 32][i],
      room = rooms[i % 6],
      id = 'MS-' + randomBytes(6).toString('hex').toUpperCase()
    const stay: Stay = {
      category: room.id,
      arrival: shift(today(), offset),
      departure: shift(today(), offset + 2),
      quantity: 1,
      adults: 2,
      children: 0,
      coupon: '',
      extras: [],
    }
    const bill = price(room, stay, [], [festival], 0, 12)
    guests.push({
      id,
      data: {
        name: ['Mira Shah', 'Arun Das', 'Riya Patel', 'Leo Sen', 'Asha Rao', 'Dev Jain', 'Jaya Roy'][i % 7],
        country: 'India',
        email: 'guest' + i + '@example.test',
        phone: '0000000000',
        requests: '',
        occasion: 'Leisure',
        time: '15:00',
      },
    })
    bookings.push({
      id,
      status: i === 2 ? 'pending' : 'confirmed',
      stay,
      quote: { room, free: 1, available: 1, ...bill },
      unit: String(100 * ((i % 6) + 1) + 1),
      age: i === 2 ? 0 : i % 7,
    })
  }
  await t`insert into catalog(tenant,kind,id,data) select ${k},kind,id,data from jsonb_to_recordset(${JSON.stringify(catalog)}::jsonb) as x(kind text,id text,data jsonb)`
  await t`insert into units(tenant,id,category) select ${k},id,category from jsonb_to_recordset(${JSON.stringify(units)}::jsonb) as x(id text,category text)`
  await t`insert into guests(tenant,id,data) select ${k},id,data from jsonb_to_recordset(${JSON.stringify(guests)}::jsonb) as x(id text,data jsonb)`
  const rows = JSON.stringify(bookings)
  await t`insert into bookings(tenant,id,guest,status,stay,quote,units,created) select ${k},id,id,status,stay,quote,array[unit],now()-age*interval '1 day' from jsonb_to_recordset(${rows}::jsonb) as x(id text,status text,stay jsonb,quote jsonb,unit text,age int)`
  await t`insert into occupancy(tenant,unit,night,booking) select ${k},unit,(stay->>'arrival')::date+n,id from jsonb_to_recordset(${rows}::jsonb) as x(id text,stay jsonb,unit text), generate_series(0,1) n`
  await t`insert into events(tenant,action) select ${k},status||' '||id from jsonb_to_recordset(${rows}::jsonb) as x(id text,status text)`
}
