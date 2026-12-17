import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Ban, CalendarX2, CheckCircle2, Clock3, DoorOpen, Flag, Hourglass } from 'lucide-react'
import { DateField } from '../../components/controls'
import { Field, Hero, Modal } from '../../components/ui'
import { Breakdown } from '../rooms'
import { Steps, Summary } from '.'
import {
  api,
  beforeCheckIn,
  copy,
  dateText,
  download,
  holdMinutes,
  lookup,
  manageLink,
  money,
  nights,
  party,
  plural,
  problems,
  shift,
  today,
  useAccount,
  useHotel,
  type Change,
  type ManagedStay,
} from '../../services'
const states: Record<string, [typeof Clock3, string, string]> = {
  pending: [Hourglass, 'Waiting for the host', 'We are holding your room while a host decides.'],
  confirmed: [CheckCircle2, 'Stay confirmed', 'Your room is booked. We look forward to welcoming you.'],
  'checked in': [DoorOpen, 'Enjoy your stay', 'You are checked in.'],
  'checked out': [Flag, 'Stay completed', 'Thank you for staying with us.'],
  cancelled: [Ban, 'Stay cancelled', 'Your rooms have been released. Nothing was charged.'],
  rejected: [Ban, 'Request declined', 'The host could not accept this request. Nothing was charged.'],
  expired: [Clock3, 'Request expired', 'The request was not approved in time, so the room was released.'],
  'no-show': [CalendarX2, 'Marked as no-show', 'Please contact the hotel if this is a mistake.'],
}
function useBooking(token: string) {
  return useQuery({
    queryKey: ['booking', token],
    queryFn: () => api<ManagedStay>('manage', { token }),
    enabled: !!token,
    staleTime: 0,
    refetchInterval: (q) =>
      !q.state.data ? false : q.state.data.status === 'pending' ? 10000 : 60000,
  })
}
function Countdown({ b, done }: { b: ManagedStay; done: () => void }) {
  const end = Date.parse(b.created) + holdMinutes * 60000,
    [left, set] = useState(end - Date.now())
  useEffect(() => {
    const timer = setInterval(() => set(end - Date.now()), 1000)
    return () => clearInterval(timer)
  }, [end])
  const over = left <= 0
  useEffect(() => {
    if (over) done()
  }, [over])
  const s = Math.max(0, Math.ceil(left / 1000))
  return (
    <p className="notice">
      {over
        ? 'The hold has ended. Checking the result…'
        : `Held for another ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}. This page updates by itself.`}
    </p>
  )
}
function calendar(b: ManagedStay, hotel: string) {
  const day = (s: string) => s.replaceAll('-', '')
  download(
    b.id + '.ics',
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Maison Solea//Stay//EN',
      'BEGIN:VEVENT',
      'UID:' + b.id + '@maisonsolea.example',
      'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''),
      'DTSTART;VALUE=DATE:' + day(b.stay.arrival),
      'DTEND;VALUE=DATE:' + day(b.stay.departure),
      'SUMMARY:' + (hotel + ' - ' + b.quote.room.name).replace(/[,;\r\n]/g, ' '),
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n'),
    'text/calendar',
  )
}
function text(b: ManagedStay, hotel: string, link: string) {
  download(
    b.id + '.txt',
    [
      hotel + ' · Simulated reservation',
      'Reference: ' + b.id,
      'Status: ' + b.status,
      'Guest: ' + b.guest.name,
      'Room: ' + b.quote.room.name,
      'Dates: ' + dateText(b.stay.arrival) + ' to ' + dateText(b.stay.departure),
      'Party: ' + party(b.stay),
      'Total: ' + money(b.quote.total),
      'Manage: ' + link,
    ].join('\n'),
  )
}
function Facts({ b }: { b: ManagedStay }) {
  return (
    <dl className="facts">
      {[
        ['Reference', b.id],
        ['Guest', b.guest.name],
        ['Email', b.guest.email],
        ['Phone', b.guest.phone],
        ['Country', b.guest.country],
        ['Arrival time', b.guest.time.slice(0, 5) + ' (rooms ready from 2 pm)'],
        ['Occasion', b.guest.occasion],
        ['Requests', b.guest.requests],
        ['Extras', b.stay.extras.length ? 'A host will arrange times with you after booking.' : ''],
      ]
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
    </dl>
  )
}
function PrivateLink({ token }: { token: string }) {
  const link = manageLink(token)
  return (
    <div className="linkBox">
      <Field
        label="Your private link"
        help="Anyone with this link can manage the booking. We do not send emails, so please save it."
      >
        <input value={link} readOnly onFocus={(e) => e.target.select()} />
      </Field>
      <button className="btn secondary" onClick={() => copy(link)}>
        Copy link
      </button>
    </div>
  )
}
/** Adds the booking to the signed-in account, or offers to create one. */
function KeepInAccount({ b, token }: { b: ManagedStay; token: string }) {
  const client = useQueryClient(),
    { demo } = useHotel(),
    account = useAccount().data?.account
  if (b.linked || b.demo !== demo) return null
  return account ? (
    <div className="notice">
      <p>Signed in as {account.email}.</p>
      <button
        className="btn secondary"
        onClick={async () => {
          try {
            await api('account/claim', { token })
            await client.invalidateQueries()
            toast.success('Added to your bookings')
          } catch (e) {
            toast.error((e as Error).message)
          }
        }}
      >
        Add to my bookings
      </button>
    </div>
  ) : (
    <div className="notice">
      <p>Create a guest account to see this and future bookings in one place.</p>
      <Link className="btn secondary" to="/account" state={{ claim: token }}>
        Create account or sign in
      </Link>
    </div>
  )
}
function ChangeDates({ b, token, close }: { b: ManagedStay; token: string; close: () => void }) {
  const client = useQueryClient(),
    [dates, set] = useState({ arrival: b.stay.arrival, departure: b.stay.departure }),
    [busy, wait] = useState(false)
  const same = dates.arrival === b.stay.arrival && dates.departure === b.stay.departure
  const { data, error, isFetching } = useQuery({
    queryKey: ['change', token, dates],
    queryFn: () => api<Change>('manage/dates', { token, ...dates }),
    enabled: !same,
    staleTime: 0,
  })
  const difference = data ? data.quote.total - b.quote.total : 0
  return (
    <Modal title="Change dates" close={close}>
      <div className="pad">
        <h2>Change dates</h2>
        <p>Your room type, party and extras stay the same.</p>
        <div className="fields">
          <DateField
            label="New check-in"
            value={dates.arrival}
            min={today()}
            onChange={(arrival) =>
              set((d) => ({
                arrival,
                departure:
                  arrival < d.departure && nights(arrival, d.departure) <= 60
                    ? d.departure
                    : shift(arrival, nights(b.stay.arrival, b.stay.departure)),
              }))
            }
          />
          <DateField
            label="New check-out"
            value={dates.departure}
            min={shift(dates.arrival, 1)}
            max={shift(dates.arrival, 60)}
            onChange={(departure) => set((d) => ({ ...d, departure }))}
          />
        </div>
        <div aria-live="polite">
          {same && <p>Choose new dates to see the price.</p>}
          {!same && isFetching && !data && <p>Checking your room…</p>}
          {!same && error && <p className="error">{error.message}</p>}
          {!same && data && !data.available && (
            <p className="error">Your room is not free on those dates. Please try others.</p>
          )}
          {!same && data?.available && (
            <>
              <Breakdown q={data.quote} />
              {data.offerDropped && (
                <p className="notice">Your offer needs a longer stay, so it is not included.</p>
              )}
              <p>
                {difference
                  ? `${money(Math.abs(difference))} ${difference > 0 ? 'more' : 'less'} than now (${money(b.quote.total)}).`
                  : 'The total stays the same.'}
              </p>
            </>
          )}
        </div>
        <div className="actions">
          <button
            className="btn"
            disabled={same || !data?.available || busy || isFetching}
            onClick={async () => {
              wait(true)
              try {
                await api('manage/dates', { token, ...dates, expected: data!.quote.total })
                await client.invalidateQueries()
                toast.success('Your dates are changed')
                close()
              } catch (e) {
                toast.error((e as Error).message)
              } finally {
                wait(false)
              }
            }}
          >
            {busy ? 'Saving…' : 'Confirm new dates'}
          </button>
          <button className="btn secondary" onClick={close}>
            Keep current dates
          </button>
        </div>
      </div>
    </Modal>
  )
}
function Find({ message }: { message?: string }) {
  const nav = useNavigate(),
    [errors, set] = useState<Record<string, string>>({}),
    [busy, wait] = useState(false)
  return (
    <div className="wrap narrow">
      <h2>Find your booking</h2>
      {message && (
        <p className="notice problem" role="alert">
          {message}
        </p>
      )}
      <form
        noValidate
        className="fields"
        onSubmit={async (e) => {
          e.preventDefault()
          const input = lookup.safeParse(Object.fromEntries(new FormData(e.currentTarget)))
          set(problems(input))
          if (!input.success) return
          wait(true)
          try {
            const { token } = await api<{ token: string }>('lookup', input.data)
            nav('/manage#' + token)
          } catch (e) {
            set({ form: (e as Error).message })
          } finally {
            wait(false)
          }
        }}
      >
        <Field label="Booking reference" error={errors.reference}>
          <input name="reference" required placeholder="MS-12AB34CD56EF" autoComplete="off" />
        </Field>
        <Field label="Email used to book" error={errors.email}>
          <input name="email" type="email" required autoComplete="email" />
        </Field>
        {errors.form && (
          <p className="error wide" role="alert">
            {errors.form}
          </p>
        )}
        <div className="actions wide">
          <button className="btn" disabled={busy}>
            {busy ? 'Searching…' : 'Find booking'}
          </button>
        </div>
      </form>
      <hr />
      <h3>Have your private link?</h3>
      <form
        className="offerForm"
        onSubmit={(e) => {
          e.preventDefault()
          const link = String(new FormData(e.currentTarget).get('link')).trim()
          nav('/manage#' + link.split('#').at(-1))
        }}
      >
        <Field label="Private link">
          <input name="link" required placeholder="Paste the whole link" autoComplete="off" />
        </Field>
        <button className="btn secondary">Open booking</button>
      </form>
      <hr />
      <p>
        Have a guest account? <Link to="/account">See all your bookings</Link>. Lost both the link and
        the reference? <Link to="/contact">Contact us</Link> and a host will send you a new link.
      </p>
    </div>
  )
}
function Details({ b, token, refetch }: { b: ManagedStay; token: string; refetch: () => void }) {
  const { settings, demo } = useHotel(),
    client = useQueryClient(),
    hotel = settings[0]?.name ?? 'Maison Solea',
    [open, set] = useState<'cancel' | 'dates'>()
  const [Icon, title, message] = states[b.status] ?? states.confirmed
  const live = ['pending', 'confirmed'].includes(b.status),
    editable = live && beforeCheckIn(b.stay.arrival)
  return (
    <div className="wrap narrow">
      <div className={'status ' + b.status.replace(' ', '-')} role="status">
        <Icon />
        <div>
          <h2>{title}</h2>
          <p>{message}</p>
        </div>
      </div>
      {demo && !b.demo && <p className="notice">This booking is on the main site, not in your demo.</p>}
      {b.status === 'pending' && <Countdown b={b} done={refetch} />}
      <h3>{b.quote.room.name}</h3>
      <Summary s={b.stay} />
      <Facts b={b} />
      <Breakdown q={b.quote} />
      {live && (
        <>
          <div className="actions">
            {editable && (
              <>
                <button className="btn" onClick={() => set('dates')}>
                  Change dates
                </button>
                <button className="btn secondary" onClick={() => set('cancel')}>
                  Cancel stay
                </button>
              </>
            )}
            {b.status === 'confirmed' && (
              <button className="btn secondary" onClick={() => calendar(b, hotel)}>
                Add to calendar
              </button>
            )}
            <button className="btn secondary" onClick={() => text(b, hotel, manageLink(token))}>
              Download details
            </button>
          </div>
          <p>
            {editable
              ? `You can change or cancel free of charge until 2 pm on ${dateText(b.stay.arrival)}.`
              : 'Online changes have closed for this stay. Please contact the hotel.'}
          </p>
        </>
      )}
      <PrivateLink token={token} />
      <KeepInAccount b={b} token={token} />
      {open === 'dates' && <ChangeDates b={b} token={token} close={() => set(undefined)} />}
      {open === 'cancel' && (
        <Modal title="Cancel stay" close={() => set(undefined)}>
          <div className="pad">
            <h2>Cancel this stay?</h2>
            <p>
              {b.quote.room.name}, {dateText(b.stay.arrival)} to {dateText(b.stay.departure)}. Your rooms
              will be released straight away. This cannot be undone.
            </p>
            <div className="actions">
              <button
                className="btn danger"
                onClick={async () => {
                  try {
                    await api('manage', { token, cancel: true })
                    set(undefined)
                    await client.invalidateQueries()
                  } catch (e) {
                    toast.error((e as Error).message)
                  }
                }}
              >
                Yes, cancel
              </button>
              <button className="btn secondary" onClick={() => set(undefined)}>
                Keep stay
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
export default function Manage() {
  const token = useLocation().hash.slice(1),
    { data: b, error, refetch } = useBooking(token)
  return (
    <>
      <Hero image={14} title={b ? 'Your reservation' : 'Manage booking'} />
      {b ? (
        <Details b={b} token={token} refetch={refetch} />
      ) : token && !error ? (
        <div className="wrap narrow" role="status">
          <p>Opening your booking…</p>
        </div>
      ) : (
        <Find message={error?.message} />
      )}
    </>
  )
}
export function Confirmation() {
  const token = useLocation().hash.slice(1),
    { data: b, error, refetch } = useBooking(token),
    { settings } = useHotel()
  if (!token || error)
    return (
      <div className="top">
        <Find message={error?.message} />
      </div>
    )
  if (!b)
    return (
      <div className="wrap top" role="status">
        <p>Opening your confirmation…</p>
      </div>
    )
  const pending = b.status === 'pending',
    hotel = settings[0]?.name ?? 'Maison Solea'
  const [Icon, title, message] = states[b.status] ?? states.confirmed
  return (
    <div className="wrap top booking">
      <Steps step={6} />
      <div className={'status ' + b.status.replace(' ', '-')} role="status">
        <Icon />
        <div>
          <h1>
            {b.status === 'confirmed'
              ? 'Thank you, ' + b.guest.name.split(' ')[0]
              : pending
                ? 'Request sent'
                : title}
          </h1>
          <p>
            {message} Your reference is <strong>{b.id}</strong>.
          </p>
        </div>
      </div>
      {pending && <Countdown b={b} done={refetch} />}
      <div className="split">
        <article>
          <PrivateLink token={token} />
          <h3>What happens next</h3>
          <ul className="next">
            <li>Save your private link or your reference. You need one of them to open this booking.</li>
            {pending && <li>A host will approve or decline your request within {holdMinutes} minutes.</li>}
            {b.stay.extras.length > 0 && <li>A host will arrange times for your extras.</li>}
            <li>
              Change or cancel free of charge until 2 pm on {dateText(b.stay.arrival)}, when your room is
              ready.
            </li>
          </ul>
          <div className="actions">
            <Link className="btn" to={'/manage#' + token}>
              Manage booking
            </Link>
            {b.status === 'confirmed' && (
              <button className="btn secondary" onClick={() => calendar(b, hotel)}>
                Add to calendar
              </button>
            )}
            <button className="btn secondary" onClick={() => text(b, hotel, manageLink(token))}>
              Download details
            </button>
          </div>
          <KeepInAccount b={b} token={token} />
        </article>
        <aside className="panel">
          <h2>{b.quote.room.name}</h2>
          <p>
            {dateText(b.stay.arrival)} – {dateText(b.stay.departure)} ·{' '}
            {plural(nights(b.stay.arrival, b.stay.departure), 'night')}
            <br />
            {party(b.stay)}
          </p>
          <Breakdown q={b.quote} />
        </aside>
      </div>
    </div>
  )
}
