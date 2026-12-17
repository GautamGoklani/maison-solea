import { useState } from 'react'
import { toast } from 'sonner'
import { DateField } from '../../components/controls'
import { Field, Modal } from '../../components/ui'
import { Breakdown } from '../rooms'
import {
  api,
  copy,
  dateText,
  manageLink,
  nights,
  overdue,
  party,
  shift,
  today,
  transitions,
  type Reservation,
} from '../../services'
import type { Action, Data } from './data'
const actions: Record<string, [string, string?]> = {
  confirmed: ['Confirm'],
  'checked in': ['Check in'],
  'checked out': ['Check out'],
  rejected: ['Reject', 'The guest will see that the request was declined, and the room is released.'],
  cancelled: ['Cancel stay', 'The room is released straight away.'],
  expired: ['Expire', 'The hold ends now and the room is released.'],
  'no-show': ['Mark no-show', 'The stay is closed and the room is released.'],
}
/** Only what the host can do today, so a button never leads to a refusal. */
function possible(b: Reservation) {
  const now = today()
  return (transitions[b.status] ?? []).filter((to) =>
    to === 'checked in'
      ? now >= b.stay.arrival && now < b.stay.departure
      : to === 'no-show'
        ? now >= b.stay.arrival
        : to === 'checked out' && b.status === 'confirmed'
          ? now >= b.stay.departure
          : true,
  )
}
function GuestLink({ b }: { b: Reservation }) {
  const [link, set] = useState('')
  if (!link)
    return (
      <button
        className="btn secondary"
        onClick={async () => {
          try {
            const { token } = await api<{ token: string }>('admin/link', { id: b.id })
            set(manageLink(token))
          } catch (e) {
            toast.error((e as Error).message)
          }
        }}
      >
        Create guest link
      </button>
    )
  const mail =
    'mailto:' +
    encodeURIComponent(b.guest.email) +
    '?subject=' +
    encodeURIComponent('Your booking ' + b.id) +
    '&body=' +
    encodeURIComponent(
      `Hello ${b.guest.name},\n\nOpen this private link to see, change or cancel your booking:\n${link}\n`,
    )
  return (
    <div className="linkBox">
      <Field
        label="Guest link"
        help="Opens this booking without signing in. Links sent earlier keep working."
      >
        <input value={link} readOnly onFocus={(e) => e.target.select()} />
      </Field>
      <div className="actions">
        <button className="btn secondary" onClick={() => copy(link)}>
          Copy link
        </button>
        <a className="btn secondary" href={mail}>
          Write email
        </a>
      </div>
    </div>
  )
}
function Move({ b, d, act, close }: { b: Reservation; d: Data; act: Action; close: () => void }) {
  const [dates, set] = useState({ arrival: b.stay.arrival, departure: b.stay.departure }),
    [units, pick] = useState(b.units)
  const rooms = d.rooms
    .filter((r) => r.category === b.stay.category && (r.active || b.units.includes(String(r.id))))
    .map((r) => String(r.id))
  const taken = (id: string) =>
    d.calendar.some(
      (c) =>
        c.unit === id && c.booking !== b.id && c.night >= dates.arrival && c.night < dates.departure,
    )
  const chosen = units.filter((x) => !taken(x)),
    enough = chosen.length === b.stay.quantity
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (await act('booking', { id: b.id, ...dates, units: chosen })) close()
      }}
    >
      <h3>Move or reassign</h3>
      <div className="fields">
        <DateField
          label="Arrival"
          value={dates.arrival}
          min={today()}
          onChange={(arrival) =>
            set((x) => ({
              arrival,
              departure:
                arrival < x.departure ? x.departure : shift(arrival, nights(b.stay.arrival, b.stay.departure)),
            }))
          }
        />
        <DateField
          label="Departure"
          value={dates.departure}
          min={shift(dates.arrival, 1)}
          max={shift(dates.arrival, 60)}
          onChange={(departure) => set((x) => ({ ...x, departure }))}
        />
      </div>
      <fieldset>
        <legend>
          Rooms ({chosen.length} of {b.stay.quantity} chosen)
        </legend>
        <div className="checks">
          {rooms.map((id) => (
            <label key={id} className="check">
              <input
                type="checkbox"
                disabled={taken(id)}
                checked={chosen.includes(id)}
                onChange={(e) =>
                  pick(
                    !e.target.checked
                      ? chosen.filter((x) => x !== id)
                      : b.stay.quantity === 1
                        ? [id]
                        : [...chosen, id],
                  )
                }
              />
              {id}
              {taken(id) && ' (taken)'}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="help">The stay is priced again at current rates when you save.</p>
      <button className="btn" disabled={!enough}>
        Save new dates and rooms
      </button>
    </form>
  )
}
export function Detail({
  b,
  d,
  act,
  close,
}: {
  b: Reservation
  d: Data
  act: Action
  close: () => void
}) {
  const [asking, ask] = useState<string>()
  const late = overdue(b),
    ended = b.stay.departure <= today()
  const label = (to: string) =>
    to === 'checked out' && b.status === 'confirmed' ? 'Record as completed' : (actions[to]?.[0] ?? to)
  return (
    <Modal title={'Booking ' + b.id} close={close}>
      <div className="pad wide">
        <span className={'badge ' + b.status.replace(' ', '-')}>{b.status}</span>
        {late && <span className="badge late">Overdue</span>}
        <h2>{b.guest.name}</h2>
        {late && (
          <p className="notice problem">
            {ended
              ? 'These dates have passed without a check-in. Record the stay as completed if the guest came, or mark it as a no-show.'
              : 'The guest was due on ' + dateText(b.stay.arrival) + '. Check them in or mark a no-show.'}
          </p>
        )}
        <dl className="facts">
          {[
            ['Reference', b.id],
            ['Email', b.guest.email],
            ['Phone', b.guest.phone],
            ['Country', b.guest.country],
            ['Room', b.quote.room.name + ' · ' + b.units.join(', ')],
            ['Dates', dateText(b.stay.arrival) + ' to ' + dateText(b.stay.departure)],
            ['Party', party(b.stay)],
            ['Arrival time', b.guest.time.slice(0, 5)],
            ['Occasion', b.guest.occasion],
            ['Requests', b.guest.requests],
          ]
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
        </dl>
        <Breakdown q={b.quote} />
        {asking ? (
          <div className="notice problem" role="alertdialog" aria-label={label(asking)}>
            <p>
              <strong>
                {label(asking)} for {b.guest.name}?
              </strong>
              <br />
              {actions[asking]?.[1] ?? 'The stay is closed as completed.'}
            </p>
            <div className="actions">
              <button
                className="btn danger"
                autoFocus
                onClick={async () => {
                  if (await act('booking', { id: b.id, status: asking })) close()
                  else ask(undefined)
                }}
              >
                Yes, {label(asking).toLowerCase()}
              </button>
              <button className="btn secondary" onClick={() => ask(undefined)}>
                No, go back
              </button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {possible(b).map((to) => {
              const careful = !!actions[to]?.[1] || (to === 'checked out' && b.status === 'confirmed')
              return (
                <button
                  key={to}
                  className={'btn' + (careful ? ' secondary' : '')}
                  onClick={async () => {
                    if (careful) return ask(to)
                    if (await act('booking', { id: b.id, status: to })) close()
                  }}
                >
                  {label(to)}
                </button>
              )
            })}
            <button className="btn secondary" onClick={() => window.print()}>
              Print
            </button>
          </div>
        )}
        <GuestLink b={b} />
        {['confirmed', 'pending'].includes(b.status) && b.stay.arrival >= today() && (
          <Move b={b} d={d} act={act} close={close} />
        )}
      </div>
    </Modal>
  )
}
