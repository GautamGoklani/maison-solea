import type { Catalog } from './services'
const pages: Record<string, [string, string]> = {
  rooms: [
    'Rooms & suites',
    'Garden rooms, lake view suites and private villas in Udaipur. See live prices and availability for your dates.',
  ],
  experiences: [
    'Experiences',
    'Sunset boats, heritage walks, yoga, cooking and spa rituals to add to your stay on Lake Pichola.',
  ],
  dining: [
    'Dining',
    'Breakfast on your terrace, Mewari lunches and candlelit dinners by the lake. Request a table online.',
  ],
  gallery: ['Gallery', 'Photographs of the courtyards, rooms, pool, dining and lake at Maison Solea.'],
  about: ['Our story', 'How a shaded courtyard in Udaipur became Maison Solea, and the people who look after it.'],
  offers: ['Offers', 'Current room offers at Maison Solea, with the minimum stay for each.'],
  contact: ['Contact', 'Find Maison Solea on the west bank of Lake Pichola, plan your journey or write to us.'],
  saved: ['Saved rooms', 'The rooms you have saved at Maison Solea.'],
  compare: ['Compare rooms', 'Compare up to three rooms side by side: price, size, bed, guests and amenities.'],
  book: ['Book your stay', 'Choose your dates, room and extras, and book your stay at Maison Solea.'],
  confirmation: ['Booking confirmation', 'Your Maison Solea booking reference and private link.'],
  manage: ['Manage booking', 'Find your booking to see the details, change your dates or cancel.'],
  account: ['My bookings', 'Sign in to see all your Maison Solea bookings in one place.'],
  admin: ['Host desk', 'Run reservations, rooms and rates at Maison Solea.'],
  privacy: ['Privacy policy', 'What Maison Solea records when you book or write, and how it is used.'],
  terms: ['Terms of stay', 'Arrival, rates, extras and house guidelines for stays at Maison Solea.'],
  cancellation: [
    'Cancellation policy',
    'Change or cancel free of charge until 2 pm on your arrival date.',
  ],
}
/** Browser title and search description for an address. */
export function pageInfo(pathname: string, catalog: Catalog): [string, string] {
  const [, path, id] = pathname.split('/'),
    hotel = catalog.settings[0]?.name || 'Maison Solea'
  if (!path)
    return [
      hotel + ' | Lakeside hotel in Udaipur',
      'A fictional lakeside hotel in Udaipur. Discover rooms, private villas and experiences, and try a full booking.',
    ]
  const item =
    id &&
    (path === 'rooms' ? catalog.categories : path === 'experiences' ? catalog.experiences : []).find(
      (x) => x.id === id,
    )
  if (item) return [item.name + ' | ' + hotel, item.description]
  const page = path === 'admin' || !id ? pages[path] : undefined
  return page
    ? [page[0] + ' | ' + hotel, page[1]]
    : ['Page not found | ' + hotel, 'This page does not exist or has moved.']
}
