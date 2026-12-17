import { useState } from 'react'
import { DateField } from '../../components/controls'
import { money, nights, today, shift, download } from '../../services'
import type { Data } from './data'

export function Reports({ d }: { d: Data }) {
  const [from, setFrom] = useState(today())
  const [to, setTo] = useState(shift(today(), 30))
  const rows = d.bookings.filter(
    (b) =>
      ['confirmed', 'checked in', 'checked out'].includes(b.status) &&
      b.stay.arrival >= from &&
      b.stay.arrival <= to,
  )
  const reports = d.categories.map((r) => {
    const matches = rows.filter((b) => b.stay.category === r.id)
    const units = matches.reduce(
      (n, b) => n + b.stay.quantity * nights(b.stay.arrival, b.stay.departure),
      0,
    )
    const total = matches.reduce((n, b) => n + b.quote.total, 0)
    return { name: String(r.name), units, total, count: matches.length }
  })
  function exportReport() {
    const lines = reports.map((r) =>
      [
        JSON.stringify(r.name.replace(/^[=+@-]/, "'$&").replaceAll('"', '')),
        r.count,
        r.units,
        r.total / 100,
      ].join(','),
    )
    download(
      'arrivals-' + from + '.csv',
      ['Category,Stays,Room nights,Gross INR', ...lines].join('\r\n'),
      'text/csv',
    )
  }
  return (
    <>
      <p>Confirmed, current and completed stays that arrive in this period, with extras and tax.</p>
      <div className="filters">
        <DateField label="From" max={to} value={from} onChange={setFrom} />
        <DateField label="Through" min={from} value={to} onChange={setTo} />
        <button className="btn" onClick={exportReport}>
          Download report
        </button>
      </div>
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              <th>Category</th>
              <th>Stays</th>
              <th>Room nights</th>
              <th>Gross</th>
            </tr>
          </thead>
          <tbody>
            {reports.map((r) => (
              <tr key={r.name}>
                <td>{r.name}</td>
                <td>{r.count}</td>
                <td>{r.units}</td>
                <td>{money(r.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th>Total</th>
              <th>{rows.length}</th>
              <th>{reports.reduce((n, r) => n + r.units, 0)}</th>
              <th>{money(reports.reduce((n, r) => n + r.total, 0))}</th>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  )
}
