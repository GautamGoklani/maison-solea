import { useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Heart, Scale, Check, Images, ArrowRight, Minus, X } from 'lucide-react'
import { Select } from '../../components/controls'
import { Arrows, Field, Hero, Photo, Lightbox, Search, Reveal } from '../../components/ui'
import {
  compareLimit,
  money,
  nights,
  plural,
  stay,
  useAvailability,
  useHotel,
  type Quote,
  type Room,
  type Stay,
} from '../../services'
// Saved bookings keep their lines in any order, so the order is set here.
const order = [/night/, /^Seasonal/, /^Weekend/, /^Offer/, /^Extra guests/, /^Extra ·/, /tax/i]
const rank = (line: string) => order.findIndex((x) => x.test(line))
const tidy = (line: string) =>
  line
    .replace(/ \([a-z0-9-]+\)$/, '')
    .replace(/\b1 nights/, '1 night')
    .replace(/\b1 rooms/, '1 room')
export function Breakdown({ q }: { q: Quote }) {
  return (
    <div className="bill">
      {Object.entries(q.lines)
        .sort(([a], [b]) => rank(a) - rank(b))
        .map(([key, n]) => (
          <div key={key}>
            <span>{tidy(key)}</span>
            {money(n)}
          </div>
        ))}
      <div>
        <strong>Total</strong>
        <strong>{money(q.total)}</strong>
      </div>
    </div>
  )
}
/** Why a room cannot be booked for this stay, and how many rooms would fix it. */
export function fit(q: Quote, s: Stay): { reason?: string; rooms?: number } {
  if (q.available >= s.quantity) return {}
  const guests = s.adults + s.children,
    needed = Math.ceil(guests / q.room.capacity)
  if (!q.free) return { reason: 'Fully booked for these dates.' }
  if (guests > q.room.capacity * s.quantity) {
    const reason = `Sleeps ${q.room.capacity} per room and your party is ${guests}.`
    if (needed <= Math.min(q.free, 8) && s.adults >= needed) return { reason, rooms: needed }
    return {
      reason:
        reason +
        (needed > q.free
          ? ` You would need ${needed} rooms and ${q.free} ${q.free === 1 ? 'is' : 'are'} free.`
          : ' Each room needs at least one adult.'),
    }
  }
  return { reason: `Only ${plural(q.free, 'room')} left for these dates.` }
}
export function Fit({ q }: { q: Quote }) {
  const { s, update } = useHotel(),
    nav = useNavigate(),
    { reason, rooms } = fit(q, s)
  if (!reason) return <p className="free">{plural(q.available, 'room')} available</p>
  return (
    <div className="reason">
      <p>{reason}</p>
      {rooms && (
        <button
          className="btn secondary"
          onClick={() => {
            update({ quantity: rooms, category: q.room.id })
            nav('/book?step=2')
          }}
        >
          Book {rooms} rooms
        </button>
      )}
    </div>
  )
}
function Buttons({ r }: { r: Room }) {
  const { saved, compare, toggle } = useHotel(),
    isSaved = saved.includes(r.id),
    compared = compare.includes(r.id)
  return (
    <div className="row flex-wrap tools">
      <button className="row" aria-pressed={isSaved} onClick={() => toggle(r.id, 'saved')}>
        <Heart fill={isSaved ? 'currentColor' : 'none'} />
        {isSaved ? 'Saved' : 'Save'}
      </button>
      <button className="row" aria-pressed={compared} onClick={() => toggle(r.id, 'compare')}>
        <Scale />
        {compared ? 'Remove from compare' : 'Compare'}
      </button>
      {compare.length > 0 && (
        <Link className="underline" to="/compare">
          View comparison ({compare.length})
        </Link>
      )}
    </div>
  )
}
function Album({ r }: { r: Room }) {
  const [i, set] = useState(0),
    [open, show] = useState(false)
  return (
    <div className="album">
      <button aria-label={'Open photos of ' + r.name} onClick={() => show(true)}>
        <Photo key={i} id={r.images[i]} alt={r.name} />
      </button>
      <div className="row">
        <Arrows move={(n) => set((i + n + r.images.length) % r.images.length)} />
        {i + 1} / {r.images.length}
      </div>
      {open && <Lightbox ids={r.images} start={i} close={() => show(false)} />}
    </div>
  )
}
function Specs({ r }: { r: Room }) {
  return (
    <>
      <p>
        {r.size} m² · {r.bed} · Sleeps {r.capacity}
      </p>
      <ul className="amenityList">
        {r.amenities.map((x) => (
          <li key={x}>
            <Check />
            {x}
          </li>
        ))}
      </ul>
    </>
  )
}
function BookRoom({ r, q }: { r: Room; q?: Quote }) {
  const { s, update } = useHotel(),
    nav = useNavigate(),
    open = !!q && q.available >= s.quantity
  return (
    <div className="bookRoom">
      <p>
        From <strong>{money(r.price)}</strong> a night
        {open && (
          <>
            <br />
            <strong>{money(q.total)}</strong> total for{' '}
            {plural(nights(s.arrival, s.departure), 'night')}, with tax
          </>
        )}
      </p>
      {q && <Fit q={q} />}
      {(open || !q) && (
        <button
          className="btn"
          disabled={!open}
          onClick={() => {
            update({ category: r.id })
            nav('/book?step=2')
          }}
        >
          Reserve room
          <ArrowRight />
        </button>
      )}
    </div>
  )
}
function Status() {
  const { s } = useHotel(),
    a = useAvailability(),
    invalid = stay.safeParse(s).error?.issues[0].message
  if (a.error && !a.data)
    return (
      <div className="notice problem" role="alert">
        <p>{a.error.message}</p>
        <button className="btn secondary" onClick={() => a.refetch()}>
          Try again
        </button>
      </div>
    )
  const message =
    invalid ||
    (a.isPending ? 'Checking availability…' : a.data?.offerError && a.data.offerError + ' It is not applied.')
  return message ? <p role="status">{message}</p> : null
}
function Detail({ r }: { r: Room }) {
  const { s, categories } = useHotel(),
    a = useAvailability(),
    [open, show] = useState(false),
    q = a.data?.quotes.find((x) => x.room.id === r.id)
  const others = categories
    .filter((x) => x.id !== r.id)
    .sort((x, y) => Math.abs(x.price - r.price) - Math.abs(y.price - r.price))
    .slice(0, 3)
  return (
    <>
      <Hero image={r.image} title={r.name}>
        <button className="line" onClick={() => show(true)}>
          <Images /> View photographs
        </button>
      </Hero>
      {open && <Lightbox ids={r.images} start={0} close={() => show(false)} />}
      <div className="wrap split">
        <article>
          <Buttons r={r} />
          <h2>{r.name}</h2>
          <Specs r={r} />
          <p>{r.description}</p>
          <Album r={r} />
          <h3>Included in your stay</h3>
          <p>
            Welcome drink, daily housekeeping, pool access and evening turndown. You can add experiences
            and transfers when you book.
          </p>
          <h3>Arrival & departure</h3>
          <p>
            Check in from 2 pm and check out by 11 am. You can change or cancel free of charge until 2 pm
            on your arrival date. <Link to="/cancellation">Read the cancellation policy</Link>.
          </p>
        </article>
        <aside className="panel">
          <h2>Plan your stay</h2>
          <Search category={r.id} action="Refresh rates" onGo={() => a.refetch()} />
          <Status />
          {q && !fit(q, s).reason && <Breakdown q={q} />}
          <BookRoom r={r} q={q} />
        </aside>
      </div>
      <div className="wrap pt-0">
        <h2>Other rooms you may like</h2>
        <Suggestions rooms={others} />
      </div>
    </>
  )
}
function Suggestions({ rooms }: { rooms: Room[] }) {
  return (
    <div className="cards suggestions">
      {rooms.map((x) => (
        <Link key={x.id} to={'/rooms/' + x.id}>
          <Photo id={x.image} alt="" />
          <h3>{x.name}</h3>
          <p>
            From {money(x.price)} a night · Sleeps {x.capacity}
          </p>
        </Link>
      ))}
    </div>
  )
}
function Empty({ title, children }: { title: string; children: string }) {
  const { categories } = useHotel()
  return (
    <section className="wrap">
      <div className="notice">
        <h2>{title}</h2>
        <p>{children}</p>
        <Link className="btn" to="/rooms">
          Browse rooms
        </Link>
      </div>
      <h2 className="mt-16">Rooms to start with</h2>
      <Suggestions rooms={[...categories].sort((a, b) => a.price - b.price).slice(0, 3)} />
    </section>
  )
}
function Compare() {
  const { categories, compare, toggle } = useHotel(),
    a = useAvailability()
  const rooms = compare.flatMap((id) => categories.find((r) => r.id === id) ?? [])
  if (!rooms.length)
    return (
      <Empty title="Nothing to compare yet">
        {`Choose Compare on up to ${compareLimit} rooms to see them side by side.`}
      </Empty>
    )
  const quote = (r: Room) => a.data?.quotes.find((x) => x.room.id === r.id)
  const rows: [string, (r: Room) => ReactNode][] = [
    ['Price a night', (r) => 'From ' + money(r.price)],
    [
      'Your dates',
      (r) => {
        const q = quote(r)
        return q ? <BookRoom r={r} q={q} /> : a.error ? 'Not available right now' : 'Checking…'
      },
    ],
    ['Type', (r) => r.kind],
    ['Size', (r) => r.size + ' m²'],
    ['Bed', (r) => r.bed],
    ['Sleeps', (r) => r.capacity],
    ...[...new Set(rooms.flatMap((r) => r.amenities))].map(
      (x) =>
        [
          x,
          (r: Room) =>
            r.amenities.includes(x) ? <Check aria-label="Yes" /> : <Minus aria-label="No" />,
        ] as [string, (r: Room) => ReactNode],
    ),
  ]
  return (
    <section className="wrap">
      <Search action="Update prices" onGo={() => a.refetch()} />
      <Status />
      <div className="compareTable" tabIndex={0} role="region" aria-label="Room comparison">
        <table>
          <thead>
            <tr>
              <td />
              {rooms.map((r) => (
                <th key={r.id} scope="col">
                  <Photo id={r.image} alt="" />
                  <Link to={'/rooms/' + r.id}>{r.name}</Link>
                  <button
                    className="row"
                    aria-label={'Remove ' + r.name}
                    onClick={() => toggle(r.id, 'compare')}
                  >
                    <X /> Remove
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {rooms.map((r) => (
                  <td key={r.id}>{value(r)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rooms.length < compareLimit && (
        <Link className="line" to="/rooms">
          Add another room <ArrowRight />
        </Link>
      )}
    </section>
  )
}
const none = { kind: '', amenity: '', min: '', max: '', sort: 'asc' }
function List({ only }: { only?: string[] }) {
  const { s, categories } = useHotel(),
    a = useAvailability(),
    [params, setParams] = useSearchParams(),
    [filter, set] = useState(none)
  const free = params.get('available') === '1',
    setFree = (on: boolean) => setParams(on ? { available: '1' } : {}, { replace: true })
  const quote = (r: Room) => a.data?.quotes.find((x) => x.room.id === r.id)
  const matching = categories
    .filter(
      (r) =>
        (!only || only.includes(r.id)) &&
        (!filter.kind || r.kind === filter.kind) &&
        (!filter.amenity || r.amenities.includes(filter.amenity)) &&
        r.price >= Number(filter.min) * 100 &&
        (!filter.max || r.price <= Number(filter.max) * 100),
    )
    .sort((a, b) => (a.price - b.price) * (filter.sort === 'asc' ? 1 : -1))
  // Until prices arrive nothing is hidden, so the list never flashes empty.
  const shown = matching.filter((r) => !free || !a.data || (quote(r)?.available ?? 0) >= s.quantity),
    hidden = matching.length - shown.length
  return (
    <section className="wrap">
      <Search
        onGo={() => {
          setFree(true)
          a.refetch()
        }}
      />
      <Status />
      {!only && (
        <div className="filters">
          <Select
            label="Room type"
            value={filter.kind}
            onChange={(kind) => set({ ...filter, kind })}
            options={[['', 'All'], ...new Set(categories.map((x) => x.kind))]}
          />
          <Select
            label="Amenity"
            value={filter.amenity}
            onChange={(amenity) => set({ ...filter, amenity })}
            options={[['', 'All'], ...new Set(categories.flatMap((x) => x.amenities))]}
          />
          {(['min', 'max'] as const).map((k, i) => (
            <Field key={k} label={['Lowest price ₹', 'Highest price ₹'][i]}>
              <input
                type="number"
                min="0"
                inputMode="numeric"
                placeholder="Any"
                value={filter[k]}
                onChange={(e) => set({ ...filter, [k]: e.target.value.replace('-', '') })}
              />
            </Field>
          ))}
          <Select
            label="Sort by price"
            value={filter.sort}
            onChange={(sort) => set({ ...filter, sort })}
            options={[
              ['asc', 'Low to high'],
              ['desc', 'High to low'],
            ]}
          />
          <div className="filterEnd">
            <label className="check">
              <input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} /> Only
              available rooms
            </label>
            <button
              className="underline"
              onClick={() => {
                set(none)
                setFree(false)
              }}
            >
              Clear filters
            </button>
          </div>
        </div>
      )}
      {hidden > 0 && (
        <p className="notice hiddenRooms" role="status">
          <span>
            {plural(hidden, 'room type')} hidden because {hidden === 1 ? 'it does' : 'they do'} not fit
            your dates or party.
          </span>
          <button className="underline" onClick={() => setFree(false)}>
            Show all with reasons
          </button>
        </p>
      )}
      {!shown.length && !hidden && (
        <div className="notice">
          <h3>No rooms match these filters</h3>
          <p>Try a wider price range or a different amenity.</p>
          <button className="btn" onClick={() => set(none)}>
            Clear filters
          </button>
        </div>
      )}
      {shown.map((r) => (
        <Reveal className="story room" key={r.id}>
          <Album r={r} />
          <div>
            <Buttons r={r} />
            <h2>
              <Link to={'/rooms/' + r.id}>{r.name}</Link>
            </h2>
            <Specs r={r} />
            <p>{r.description}</p>
            <BookRoom r={r} q={quote(r)} />
            <Link className="line" to={'/rooms/' + r.id}>
              Room details <ArrowRight />
            </Link>
          </div>
        </Reveal>
      ))}
    </section>
  )
}
export default function Rooms() {
  const path = useLocation().pathname,
    { id } = useParams(),
    { categories, saved } = useHotel()
  const r = categories.find((r) => r.id === id)
  if (r) return <Detail key={r.id} r={r} />
  if (id)
    return (
      <div className="wrap top">
        <h1>Room not found</h1>
        <p>This room may have been renamed or is no longer offered.</p>
        <Link className="btn" to="/rooms">
          View all rooms
        </Link>
      </div>
    )
  const mine = saved.filter((x) => categories.some((r) => r.id === x))
  return path === '/compare' ? (
    <>
      <Hero title="Compare rooms" image={9} />
      <Compare />
    </>
  ) : path === '/saved' ? (
    <>
      <Hero title="Saved rooms" image={9} />
      {mine.length ? (
        <List only={mine} />
      ) : (
        <Empty title="No saved rooms yet">
          Choose the heart on any room to keep it here. Saved rooms stay in this browser.
        </Empty>
      )}
    </>
  ) : (
    <>
      <Hero title="Rooms & suites" image={9} />
      <List />
    </>
  )
}
