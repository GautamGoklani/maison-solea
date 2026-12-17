import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Field, Modal } from '../../components/ui'
import {
  api,
  ApiError,
  dateText,
  dayText,
  momentText,
  money,
  nights,
  overdue,
  resources,
  shift,
  today,
  type Reservation,
} from '../../services'
import { Inbox } from './Inbox'
import { Reports } from './Reports'
import { Reservations, Table, Calendar } from './Bookings'
import { Detail } from './Detail'
import { NewBooking } from './NewBooking'
import Records from './Records'
import { type Kind, type Data, type Action, groups, labels } from './data'
import './style.css'
function Overview({ d, view }: { d: Data; view: (b: Reservation) => void }) {
  const all = d.bookings,
    active = all.filter((b) => ['confirmed', 'checked in', 'checked out'].includes(b.status))
  const sold = active.reduce((a, b) => a + nights(b.stay.arrival, b.stay.departure) * b.stay.quantity, 0)
  const revenue = active.reduce((a, b) => a + b.quote.total, 0)
  const roomRevenue = active.reduce(
    (a, b) =>
      a +
      Object.entries(b.quote.lines)
        .filter(([k]) => !k.startsWith('Extra') && !k.startsWith('Sample'))
        .reduce((v, [, n]) => v + n, 0),
    0,
  )
  const occupied = d.calendar.filter((c) => c.night === today()),
    count = d.rooms.filter((x) => x.active).length
  const dates = active.flatMap((b) => [b.stay.arrival, b.stay.departure]).sort()
  const attention = all.filter(
    (b) =>
      b.status === 'pending' ||
      overdue(b) ||
      (b.status === 'checked in' && b.stay.departure <= today()),
  )
  const metrics = {
    'Arriving today': active.filter((b) => b.stay.arrival === today()).length,
    'Leaving today': active.filter((b) => b.stay.departure === today()).length,
    'Waiting for approval': all.filter((b) => b.status === 'pending').length,
    'Occupied tonight':
      Math.round((100 * occupied.filter((c) => c.booking).length) / Math.max(count, 1)) + '%',
    'Rooms free tonight': count - occupied.length,
    'All bookings': all.length,
    'Booked revenue': money(revenue),
    'Average room rate': money(roomRevenue / (sold || 1)),
    'Revenue per available room': money(
      dates.length ? roomRevenue / (count * nights(dates[0], dates.at(-1)!) || 1) : 0,
    ),
  }
  function chart(title: string, series: [string, number][]) {
    return (
      <div className="chart">
        <h2>{title}</h2>
        {series.map(([name, n]) => (
          <div key={name}>
            <span>{name}</span> <strong>{n}</strong>
            <div style={{ width: (n * 100) / Math.max(1, ...series.map((x) => x[1])) + '%' }} />
          </div>
        ))}
      </div>
    )
  }
  return (
    <>
      <p>Today is {dateText(today())}.</p>
      {attention.length > 0 && (
        <section className="attention">
          <h2>Needs your attention ({attention.length})</h2>
          <Table rows={attention} view={view} />
        </section>
      )}
      <div className="metrics">
        {Object.entries(metrics).map(([name, value]) => (
          <div key={name}>
            {name}
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <p className="help">Revenue and rates cover all confirmed, current and completed stays.</p>
      <h2>Next arrivals</h2>
      <Table
        rows={active
          .filter((b) => b.stay.arrival >= today() && b.status === 'confirmed')
          .sort((a, b) => a.stay.arrival.localeCompare(b.stay.arrival))
          .slice(0, 6)}
        view={view}
      />
      <h2>Latest bookings</h2>
      <Table rows={all.slice(0, 5)} view={view} />
      <div className="charts">
        {chart(
          'New bookings, last 7 days',
          Array.from({ length: 7 }, (_, i) => {
            const x = shift(today(), i - 6)
            return [
              dayText(x),
              all.filter((b) => new Date(Date.parse(b.created) + 19800000).toISOString().startsWith(x))
                .length,
            ]
          }),
        )}
        {chart(
          'Bookings by room category',
          d.categories.map((r) => [
            String(r.name),
            active.filter((b) => b.stay.category === r.id).length,
          ]),
        )}
      </div>
    </>
  )
}
function Login({ enter }: { enter: (path: string, body?: unknown) => void }) {
  return (
    <div className="login">
      <div className="pad">
        <Link to="/">← Maison Solea</Link>
        <h1>Host desk</h1>
        <p>Try the desk with your own copy of the hotel. Other visitors cannot see your changes.</p>
        <button className="btn" type="button" onClick={() => enter('demo')}>
          Explore the demo
        </button>
        <hr />
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            enter('login', Object.fromEntries(new FormData(e.currentTarget)))
          }}
        >
          <h2>Staff sign in</h2>
          <Field label="Staff email">
            <input name="email" type="email" required autoComplete="username" />
          </Field>
          <Field label="Password">
            <input name="password" type="password" required autoComplete="current-password" />
          </Field>
          <button className="btn secondary">Sign in</button>
        </form>
      </div>
    </div>
  )
}
export default function Admin() {
  const client = useQueryClient(),
    nav = useNavigate(),
    { tab = 'overview' } = useParams(),
    [reset, ask] = useState(false),
    [detail, view] = useState<Reservation>()
  const {
    data: d,
    error,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['admin'],
    refetchInterval: (q) => (q.state.data ? 30000 : false),
    queryFn: () => api<Data>('admin'),
    staleTime: 0,
  })
  async function auth(path: string, body: unknown = {}) {
    try {
      await api(path, body)
      if (path === 'logout') location.assign('/')
      else location.reload()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  const act: Action = async (path, body) => {
    try {
      await api('admin/' + path, body)
      await client.invalidateQueries()
      if (path !== 'read') toast.success('Changes saved')
      return true
    } catch (e) {
      toast.error((e as Error).message)
      if (e instanceof ApiError && e.status === 401) client.invalidateQueries({ queryKey: ['admin'] })
      return false
    }
  }
  if (isLoading) return <div className="loading">Opening the host desk…</div>
  // Only a finished session leads back to sign-in. Anything else is a problem worth retrying.
  if (error instanceof ApiError && error.status === 401) return <Login enter={auth} />
  if (!d)
    return (
      <div className="loading" role="alert">
        <div>
          <h1>We could not load the host desk</h1>
          <p>{error?.message} You are still signed in.</p>
          <button className="btn" disabled={isFetching} onClick={() => refetch()}>
            {isFetching ? 'Trying…' : 'Try again'}
          </button>
        </div>
      </div>
    )
  const page = labels[tab] ? tab : 'overview',
    open = detail && (d.bookings.find((b) => b.id === detail.id) ?? detail)
  return (
    <div
      className="admin"
      onInvalidCapture={(event) => {
        event.preventDefault()
        const field = event.target as HTMLInputElement
        if (field.form?.querySelector(':invalid') !== field) return
        field.focus()
        const name = field.closest('label')?.querySelector('span')?.textContent
        toast.error(
          field.validity.valueMissing
            ? 'Please fill in “' + name + '”.'
            : name + ': ' + field.validationMessage,
        )
      }}
    >
      <aside>
        <Link to="/admin" className="deskName">
          <img src="/mark.svg" alt="" />
          <span>
            Maison Solea<small>Host desk</small>
          </span>
        </Link>
        <nav aria-label="Host desk">
          {groups.map(([title, items]) => (
            <div key={title}>
              <h2>{title}</h2>
              {items.map((x) => (
                <Link
                  key={x}
                  to={x === 'overview' ? '/admin' : '/admin/' + x}
                  aria-current={page === x ? 'page' : undefined}
                >
                  {labels[x]}
                  {x === 'inbox' && d.inbox.unread > 0 && <span className="count">{d.inbox.unread}</span>}
                </Link>
              ))}
            </div>
          ))}
          <div>
            <h2>Leave</h2>
            <Link to="/">View website</Link>
            <button onClick={() => auth('logout')}>Sign out</button>
          </div>
        </nav>
      </aside>
      <section>
        <div className="between deskHead">
          <div>
            <small>{d.demo ? 'Demo · only you can see this' : 'Hotel administration'}</small>
            <h1>{labels[page]}</h1>
          </div>
          <div className="actions">
            {d.demo && (
              <button className="btn secondary" onClick={() => ask(true)}>
                Reset demo
              </button>
            )}
            {page !== 'new' && (
              <Link className="btn" to="/admin/new">
                New booking
              </Link>
            )}
          </div>
        </div>
        {error && (
          <p className="notice problem" role="alert">
            We could not refresh the desk. {error.message}{' '}
            <button className="underline" onClick={() => refetch()}>
              Try again
            </button>
          </p>
        )}
        {page === 'inbox' ? (
          <Inbox d={d} act={act} view={view} enquiries={() => nav('/admin/enquiries')} />
        ) : page === 'new' ? (
          <NewBooking
            done={async (id) => {
              await client.invalidateQueries()
              const made = client.getQueryData<Data>(['admin'])?.bookings.find((b) => b.id === id)
              nav('/admin/reservations')
              if (made) view(made)
            }}
          />
        ) : page === 'analytics' ? (
          <Reports d={d} />
        ) : page === 'overview' ? (
          <Overview d={d} view={view} />
        ) : page === 'reservations' ? (
          <Reservations d={d} view={view} />
        ) : page === 'calendar' ? (
          <Calendar d={d} view={view} />
        ) : page === 'logs' ? (
          <div className="overflow-auto">
            <table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>What happened</th>
                </tr>
              </thead>
              <tbody>
                {d.logs.map((x, i) => (
                  <tr key={i}>
                    <td>{momentText(x.created)}</td>
                    <td>{x.action[0].toUpperCase() + x.action.slice(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : page === 'profile' ? (
          <div className="record">
            <div>
              <strong>{d.email}</strong>
              <br />
              {d.demo ? 'Demo host' : 'Administrator'} · You stay signed in for 8 hours.
            </div>
          </div>
        ) : (
          resources.includes(page as Kind) && <Records key={page} d={d} kind={page as Kind} act={act} />
        )}
        {reset && (
          <Modal title="Reset demo" close={() => ask(false)}>
            <div className="pad">
              <h2>Restore demo records?</h2>
              <p>This replaces every change you made in your own demo, including bookings.</p>
              <div className="actions">
                <button
                  className="btn danger"
                  onClick={async () => {
                    if (await act('reset', {})) ask(false)
                  }}
                >
                  Restore records
                </button>
                <button className="btn secondary" onClick={() => ask(false)}>
                  Keep my changes
                </button>
              </div>
            </div>
          </Modal>
        )}
        {open && <Detail b={open} d={d} act={act} close={() => view(undefined)} />}
      </section>
    </div>
  )
}
