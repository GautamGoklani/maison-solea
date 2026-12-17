import { useState } from 'react'
import { Bell, CheckCheck, Mail, CalendarDays } from 'lucide-react'
import { momentText, type Reservation } from '../../services'
import type { Action, Data } from './data'

export function Inbox({
  d,
  act,
  view,
  enquiries,
}: {
  d: Data
  act: Action
  view: (booking: Reservation) => void
  enquiries: () => void
}) {
  const [onlyNew, setOnlyNew] = useState(false)
  const { items, unread } = d.inbox
  const shown = items.filter((item) => !onlyNew || item.unread)
  return (
    <div className="inbox">
      <div className="between">
        <p>Booking updates and guest messages. The latest 100 are shown.</p>
        {unread > 0 && items.length > 0 && (
          <button
            className="btn secondary"
            onClick={() => act('read', { id: items[0].id, all: true })}
          >
            <CheckCheck /> Mark all read
          </button>
        )}
      </div>
      <div className="tabs">
        <button aria-pressed={!onlyNew} onClick={() => setOnlyNew(false)}>
          All
        </button>
        <button aria-pressed={onlyNew} onClick={() => setOnlyNew(true)}>
          Unread ({unread})
        </button>
      </div>
      {!shown.length && (
        <div className="record">
          <Bell />
          {onlyNew ? 'You are all caught up.' : 'Nothing here yet.'}
        </div>
      )}
      {shown.map((item) => {
        const booking = d.bookings.find((b) => b.id === item.reference)
        const message = d.enquiries?.find((e) => e.id === item.reference)
        return (
          <div key={item.id} className={'record ' + (item.unread ? 'unread' : '')}>
            {booking ? <CalendarDays /> : <Mail />}
            <div className="grow">
              <small>
                {momentText(item.created)}
              </small>
              <strong>{item.subject}</strong>
              <div>
                {booking ? booking.guest.name + ' · ' + booking.id : String(message?.name ?? 'Guest')}
              </div>
              {message && <p>{String(message.message)}</p>}
            </div>
            {item.unread && (
              <button className="underline" onClick={() => act('read', { id: item.id })}>
                Mark read
              </button>
            )}
            <button
              className="btn secondary"
              onClick={() => {
                if (item.unread) void act('read', { id: item.id })
                if (booking) view(booking)
                else enquiries()
              }}
            >
              {booking ? 'View stay' : 'View message'}
            </button>
          </div>
        )
      })}
    </div>
  )
}
