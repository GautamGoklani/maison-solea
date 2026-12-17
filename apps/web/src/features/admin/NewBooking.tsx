import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Select, DateField } from '../../components/controls'
import { Field } from '../../components/ui'
import { Breakdown, fit } from '../rooms'
import {
  api,
  arrivalTimes,
  availabilityQuery,
  guest,
  initial,
  money,
  nights,
  problems,
  shift,
  today,
  useHotel,
  type Stay,
} from '../../services'
export function NewBooking({ done }: { done: (id: string) => Promise<void> }) {
  const { experiences } = useHotel(),
    [s, set] = useState<Stay>(initial),
    [time, at] = useState('15:00'),
    [errors, fail] = useState<Record<string, string>>({}),
    [busy, wait] = useState(false)
  const update = (patch: Partial<Stay>) => set((old) => ({ ...old, ...patch })),
    a = useQuery(availabilityQuery(s)),
    offerError = a.data?.offerError,
    q = a.data?.quotes.find((x) => x.room.id === s.category),
    ready = !!q && q.available >= s.quantity && !a.isPlaceholderData,
    options = arrivalTimes(s.extras)
  const numbers = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => String(from + i))
  return (
    <form
      noValidate
      className="split newBooking"
      onSubmit={async (e) => {
        e.preventDefault()
        const input = guest.safeParse({
          ...Object.fromEntries(new FormData(e.currentTarget)),
          time: options.includes(time) ? time : '15:00',
        })
        fail(problems(input))
        if (!input.success) return toast.error('Please check the guest details.')
        if (!ready) return toast.error('Choose a room that is free for these dates.')
        wait(true)
        try {
          const { id } = await api<{ id: string }>('admin/bookings', {
            stay: { ...s, coupon: offerError ? '' : s.coupon },
            guest: input.data,
            expected: q.total,
          })
          toast.success('Booking ' + id + ' confirmed')
          await done(id)
        } catch (e) {
          toast.error((e as Error).message)
          a.refetch()
        } finally {
          wait(false)
        }
      }}
    >
      <div>
        <fieldset className="card">
          <legend>1. Dates and party</legend>
          <div className="fields">
            <DateField
              label="Check-in"
              value={s.arrival}
              min={today()}
              onChange={(arrival) =>
                update({
                  arrival,
                  ...(arrival >= s.departure || nights(arrival, s.departure) > 60
                    ? { departure: shift(arrival, 1) }
                    : {}),
                })
              }
            />
            <DateField
              label="Check-out"
              value={s.departure}
              min={shift(s.arrival, 1)}
              max={shift(s.arrival, 60)}
              onChange={(departure) => update({ departure })}
            />
            <Select
              label="Adults"
              value={String(s.adults)}
              options={numbers(1, 24)}
              onChange={(v) => update({ adults: +v, quantity: Math.min(s.quantity, +v) })}
            />
            <Select
              label="Children"
              value={String(s.children)}
              options={numbers(0, 24)}
              onChange={(v) => update({ children: +v })}
            />
            <Select
              label="Rooms"
              value={String(s.quantity)}
              options={numbers(1, Math.min(8, s.adults))}
              onChange={(v) => update({ quantity: +v })}
            />
            <Field label="Offer code (optional)" error={offerError}>
              <input
                defaultValue=""
                autoComplete="off"
                onBlur={(e) => update({ coupon: e.target.value.trim().toUpperCase() })}
              />
            </Field>
          </div>
        </fieldset>
        <fieldset className="card">
          <legend>2. Room</legend>
          {a.isPending && <p role="status">Finding rooms…</p>}
          {a.error && (
            <p className="error" role="alert">
              {a.error.message}
            </p>
          )}
          {a.data?.quotes.map((x) => {
            const { reason } = fit(x, s)
            return (
              <label key={x.room.id} className={'choice extra' + (reason ? ' full' : '')}>
                <input
                  type="radio"
                  name="category"
                  value={x.room.id}
                  disabled={!!reason}
                  checked={!reason && s.category === x.room.id}
                  onChange={() => update({ category: x.room.id })}
                />
                <span className="grow">
                  <strong>{x.room.name}</strong>
                  <br />
                  {reason ?? `Sleeps ${x.room.capacity} · ${x.available} free`}
                </span>
                {!reason && <span>{money(x.total)}</span>}
              </label>
            )
          })}
        </fieldset>
        <fieldset className="card">
          <legend>3. Extras (optional)</legend>
          <div className="checks">
            {experiences.map((e) => (
              <label key={e.id} className="check">
                <input
                  type="checkbox"
                  checked={s.extras.includes(e.id)}
                  onChange={(v) =>
                    update({
                      extras: v.target.checked
                        ? [...s.extras, e.id]
                        : s.extras.filter((x) => x !== e.id),
                    })
                  }
                />
                {e.name} · {money(e.price)}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="card">
          <legend>4. Guest</legend>
          <div className="fields">
            <Field label="Full name" error={errors.name}>
              <input name="name" required />
            </Field>
            <Field label="Email" error={errors.email}>
              <input name="email" type="email" required />
            </Field>
            <Field label="Phone" error={errors.phone}>
              <input name="phone" type="tel" required />
            </Field>
            <Field label="Country" error={errors.country}>
              <input name="country" required defaultValue="India" />
            </Field>
            <Select
              label="Arrival time"
              time
              value={options.includes(time) ? time : '15:00'}
              options={options}
              onChange={at}
            />
            <Field label="Occasion (optional)" error={errors.occasion}>
              <input name="occasion" />
            </Field>
            <Field label="Special requests (optional)" error={errors.requests} wide>
              <textarea name="requests" />
            </Field>
          </div>
        </fieldset>
      </div>
      <aside className="panel">
        <h2>{q?.room.name ?? 'Booking summary'}</h2>
        {q && ready ? <Breakdown q={q} /> : <p>Choose a room to see the total.</p>}
        <button className="btn" disabled={busy || !ready}>
          {busy ? 'Booking…' : 'Confirm booking'}
        </button>
      </aside>
    </form>
  )
}
