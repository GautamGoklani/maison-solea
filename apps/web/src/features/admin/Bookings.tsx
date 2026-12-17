import { Select, DateField } from '../../components/controls'
import { useState } from 'react'
import { Field } from '../../components/ui'
import {
  dateText,
  dayText,
  download,
  money,
  overdue,
  shift,
  today,
  type Reservation,
} from '../../services'
import type { Data } from './data'
export function Table({ rows, view }: { rows: Reservation[]; view: (b: Reservation) => void }) {
  return (
    <div className="overflow-auto">
      <table>
        <thead>
          <tr>
            {['Guest', 'Room', 'Dates', 'Status', 'Total'].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.id}>
              <td>
                <button className="underline" onClick={() => view(b)}>
                  {b.guest.name}
                </button>
                <br />
                {b.id}
              </td>
              <td>
                {b.units.join(', ')}
                <br />
                {b.quote.room.name}
              </td>
              <td>
                {dateText(b.stay.arrival)} to {dateText(b.stay.departure)}
              </td>
              <td>
                <span className={'badge ' + b.status.replace(' ', '-')}>{b.status}</span>
                {overdue(b) && <span className="badge late">Overdue</span>}
              </td>
              <td>{money(b.quote.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p>No reservations to show.</p>}
    </div>
  )
}
export function Reservations({ d, view }: { d: Data; view: (b: Reservation) => void }) {
  const [q, set] = useState(''),
    [date, when] = useState(''),
    [status, filter] = useState(''),
    [sort, order] = useState('Recent'),
    [page, go] = useState(0)
  const rows = d.bookings
    .filter(
      (b) =>
        JSON.stringify([b.guest, b.id, b.units]).toLowerCase().includes(q.toLowerCase()) &&
        (!date || (date >= b.stay.arrival && date <= b.stay.departure)) &&
        (!status || (status === 'overdue' ? overdue(b) : b.status === status)),
    )
    .sort((a, b) =>
      sort === 'Recent'
        ? 0
        : sort === 'Total'
          ? b.quote.total - a.quote.total
          : a.stay.arrival.localeCompare(b.stay.arrival),
    )
  function csv() {
    const encode = (s: string) => '"' + s.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"'
    download(
      'reservations.csv',
      [
        'Reference,Guest,Arrival,Departure,Status,Total INR',
        ...rows.map((b) =>
          [b.id, b.guest.name, b.stay.arrival, b.stay.departure, b.status, String(b.quote.total / 100)]
            .map(encode)
            .join(','),
        ),
      ].join('\r\n'),
      'text/csv',
    )
  }
  return (
    <>
      <div className="filters" onChange={() => go(0)}>
        <Field label="Search">
          <input
            type="search"
            placeholder="Name, reference, room"
            value={q}
            onChange={(e) => set(e.target.value)}
          />
        </Field>
        <DateField
          label="Staying on"
          clearable
          value={date}
          onChange={(v) => {
            when(v)
            go(0)
          }}
        />
        <Select
          label="Status"
          value={status}
          options={[
            ['', 'All'],
            ['overdue', 'Overdue'],
            ...[...new Set(d.bookings.map((b) => b.status))].map(
              (x) => [x, x[0].toUpperCase() + x.slice(1)] as [string, string],
            ),
          ]}
          onChange={(v) => {
            filter(v)
            go(0)
          }}
        />
        <Select
          label="Sort"
          value={sort}
          onChange={(v) => {
            order(v)
            go(0)
          }}
          options={[
            ['Recent', 'Newest first'],
            ['Arrival', 'Arrival date'],
            ['Total', 'Highest total'],
          ]}
        />
        <button className="btn secondary" onClick={csv}>
          Export CSV
        </button>
      </div>
      <Table rows={rows.slice(page * 10, page * 10 + 10)} view={view} />
      <div className="pager">
        <button className="btn secondary" disabled={!page} onClick={() => go(page - 1)}>
          Previous
        </button>
        Page {page + 1} of {Math.max(1, Math.ceil(rows.length / 10))}
        <button
          className="btn secondary"
          disabled={rows.length <= (page + 1) * 10} onClick={() => go(page + 1)}>
          Next
        </button>
      </div>
    </>
  )
}
export function Calendar({ d, view }: { d: Data; view: (b: Reservation) => void }) {
  const [date, set] = useState(today()),
    [month, toggle] = useState(false)
  const start = month ? date.slice(0, 8) + '01' : date
  const count = month ? new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7), 0)).getUTCDate() : 7
  const days = Array.from({ length: count }, (_, i) => shift(start, i))
  return (
    <>
      <div className="actions">
        <button className="btn secondary" onClick={() => set(shift(start, month ? -1 : -7))}>
          Earlier
        </button>
        <button className="btn secondary" onClick={() => set(today())}>
          Today
        </button>
        <button className="btn secondary" onClick={() => set(shift(start, count))}>
          Later
        </button>
        <button className="btn" onClick={() => toggle(!month)}>
          {month ? 'Show week' : 'Show month'}
        </button>
        <strong>
          {dateText(start)} to {dateText(days.at(-1)!)}
        </strong>
      </div>
      <div className="legend">
        {[
          ['taken', 'Booked'],
          ['hold', 'Waiting for approval'],
          ['blockDay', 'Maintenance'],
          ['', 'Free'],
        ].map(([style, text]) => (
          <span key={text}>
            <i className={style} /> {text}
          </span>
        ))}
      </div>
      <div className="overflow-auto">
        <table className="calendar">
          <thead>
            <tr>
              <th>Room</th>
              {days.map((x) => (
                <th key={x} className={x === today() ? 'now' : ''}>
                  {dayText(x)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {d.rooms
              .filter((x) => x.active)
              .map((r) => (
                <tr key={String(r.id)}>
                  <th>{String(r.id)}</th>
                  {days.map((x) => {
                    const o = d.calendar.find((c) => c.night === x && c.unit === r.id),
                      b = d.bookings.find((b) => b.id === o?.booking)
                    return (
                      <td
                        key={x}
                        className={
                          o?.block ? 'blockDay' : b?.status === 'pending' ? 'hold' : b ? 'taken' : ''
                        }
                      >
                        {b ? (
                          <button onClick={() => view(b)}>{b.guest.name.split(' ')[0]}</button>
                        ) : o ? (
                          'Closed'
                        ) : (
                          '–'
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
