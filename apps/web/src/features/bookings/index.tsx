import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowRight, X } from 'lucide-react'
import { Select } from '../../components/controls'
import { Field, Modal, Photo, Search } from '../../components/ui'
import { Breakdown, Fit } from '../rooms'
import { PolicyText, policyTitles, type Policy } from '../pages/policies'
import {
  api,
  arrivalTimes,
  dateText,
  draft,
  earlyCheckIn,
  guest,
  holdMinutes,
  money,
  nights,
  party,
  plural,
  problems,
  useAccount,
  useAvailability,
  useHotel,
  type Availability,
  type Guest,
  type Stay,
} from '../../services'
export const steps = ['Dates & guests', 'Your room', 'Extras', 'Your details', 'Review', 'Confirmation']
export function Steps({ step, go }: { step: number; go?: (n: number) => void }) {
  return (
    <nav className="steps" aria-label="Booking progress">
      <p>
        Step {step} of {steps.length} <strong>{steps[step - 1]}</strong>
      </p>
      <ol>
        {steps.map((name, i) => (
          <li key={name} className={i + 1 === step ? 'current' : i + 1 < step ? 'complete' : ''}>
            {go && i + 1 < step ? (
              <button onClick={() => go(i + 1)}>{name}</button>
            ) : (
              <span aria-current={i + 1 === step ? 'step' : undefined}>{name}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
export function Summary({ s }: { s: Stay }) {
  return (
    <p>
      {dateText(s.arrival)} – {dateText(s.departure)} · {plural(nights(s.arrival, s.departure), 'night')}
      <br />
      {party(s)}
    </p>
  )
}
/** The offer and extras already chosen, each removable. */
function Chosen({ offerError }: { offerError?: string }) {
  const { s, update, experiences, coupons } = useHotel()
  const extras = experiences.filter((e) => s.extras.includes(e.id))
  if (!s.coupon && !extras.length) return null
  const offer = coupons.find((c) => c.id === s.coupon.toLowerCase())
  return (
    <div className="chosen">
      <h3>Added to your stay</h3>
      <ul>
        {s.coupon && (
          <li className={offerError ? 'problem' : ''}>
            <span>
              <strong>{offer ? `${offer.name} · ${offer.price}% off` : s.coupon}</strong>
              {offerError
                ? offerError + ' It is not applied to your total.'
                : 'Code ' + s.coupon + ' is applied to your room rate.'}
            </span>
            <button aria-label={'Remove offer ' + s.coupon} onClick={() => update({ coupon: '' })}>
              <X /> Remove
            </button>
          </li>
        )}
        {extras.map((e) => (
          <li key={e.id}>
            <span>
              <strong>{e.name}</strong>
              {money(e.price)} per stay
            </span>
            <button
              aria-label={'Remove ' + e.name}
              onClick={() => update({ extras: s.extras.filter((x) => x !== e.id) })}
            >
              <X /> Remove
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
function OfferCode({ offerError }: { offerError?: string }) {
  const { s, update } = useHotel(),
    [code, set] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  if (s.coupon)
    return (
      <div className={'offer' + (offerError ? ' problem' : '')} role="status">
        <span>{offerError ? offerError + ' It is not applied.' : s.coupon + ' applied'}</span>
        <button aria-label={'Remove offer ' + s.coupon} onClick={() => update({ coupon: '' })}>
          <X /> Remove
        </button>
      </div>
    )
  return (
    <form
      className="offerForm"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault()
        const coupon = code.trim().toUpperCase()
        if (!coupon) return fail('Enter an offer code.')
        wait(true)
        try {
          // Check the code first, so a wrong one never touches the rooms or prices on screen.
          const { offerError } = await api<Availability>('availability', { ...s, coupon })
          if (offerError) fail(offerError)
          else {
            fail('')
            set('')
            update({ coupon })
          }
        } catch (e) {
          fail((e as Error).message)
        } finally {
          wait(false)
        }
      }}
    >
      <Field label="Offer code" error={error}>
        <input
          value={code}
          maxLength={32}
          autoComplete="off"
          onChange={(e) => {
            set(e.target.value)
            fail('')
          }}
        />
      </Field>
      <button className="btn secondary" disabled={busy}>
        {busy ? 'Checking…' : 'Apply'}
      </button>
    </form>
  )
}
const details = [
  ['name', 'Full name', 'name'],
  ['email', 'Email', 'email'],
  ['phone', 'Phone', 'tel'],
  ['country', 'Country', 'country-name'],
  ['occasion', 'Occasion (optional)', 'off'],
  ['requests', 'Special requests (optional)', 'off'],
] as const
const blank: Guest = {
  name: '',
  email: '',
  phone: '',
  country: '',
  occasion: '',
  requests: '',
  time: '15:00',
}
export default function Book() {
  const { s, update, reset, experiences } = useHotel(),
    nav = useNavigate(),
    client = useQueryClient(),
    [params] = useSearchParams()
  const [busy, pending] = useState(false),
    [accepted, accept] = useState(false),
    [hold, request] = useState(false),
    [policy, read] = useState<Policy>()
  const a = useAvailability(),
    offerError = a.isPlaceholderData ? undefined : a.data?.offerError,
    q = a.data?.quotes.find((x) => x.room.id === s.category),
    valid = !!q && q.available >= s.quantity
  const form = useForm<Guest>({ defaultValues: { ...blank, ...draft.guest() } }),
    { register, handleSubmit, getValues, setValue, setError, watch, formState } = form
  const account = useAccount().data?.account
  useEffect(() => {
    const saved = watch((v) => draft.save('guest', v))
    return () => saved.unsubscribe()
  }, [watch])
  useEffect(() => {
    if (!account) return
    for (const k of ['name', 'email'] as const) if (!getValues(k)) setValue(k, account[k])
  }, [account])
  const options = arrivalTimes(s.extras),
    time = watch('time')
  useEffect(() => {
    if (!options.includes(time)) setValue('time', '15:00')
  }, [time, options.length])
  // The address holds the step, but never skips ahead of what has been filled in.
  const furthest = !s.category ? 2 : guest.safeParse(getValues()).success ? 5 : 4
  const step = Math.min(Math.max(1, Math.trunc(Number(params.get('step'))) || 1), furthest)
  const title = useRef<HTMLHeadingElement>(null),
    shown = useRef(step)
  useEffect(() => {
    if (shown.current === step) return
    shown.current = step
    window.scrollTo(0, 0)
    title.current?.focus({ preventScroll: true })
  }, [step])
  const go = (n: number) => nav('/book?step=' + n)
  // Clear the finished booking only once this page is gone. Clearing it sooner sends the guest
  // back to the room list while a slow device is still opening the confirmation.
  const booked = useRef(false)
  useEffect(
    () => () => {
      if (!booked.current) return
      reset()
      client.invalidateQueries()
    },
    [],
  )
  async function submit() {
    if (!q || busy || booked.current) return
    pending(true)
    try {
      const { token } = await api<{ token: string }>('bookings', {
        stay: { ...s, coupon: offerError ? '' : s.coupon },
        guest: getValues(),
        expected: q.total,
        accepted,
        hold,
      })
      booked.current = true
      draft.clear()
      nav('/confirmation#' + token, { replace: true })
    } catch (e) {
      toast.error((e as Error).message)
      a.refetch()
      pending(false)
    }
  }
  const values = getValues()
  return (
    <div className="wrap top booking">
      <Steps step={step} go={go} />
      <h1 ref={title} tabIndex={-1}>
        {steps[step - 1]}
      </h1>
      {step === 1 ? (
        <>
          <p>Choose your dates and party. Prices and free rooms update as you go.</p>
          <Search action="See rooms" onGo={() => go(2)} />
          <Summary s={s} />
          <Chosen offerError={offerError} />
        </>
      ) : (
        <div className="split">
          <article>
            {step === 2 && (
              <div className="choices" aria-busy={a.isFetching}>
                {a.isPending && a.fetchStatus !== 'idle' && (
                  <div role="status">
                    <p>Finding rooms for your dates…</p>
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="choice skeleton" />
                    ))}
                  </div>
                )}
                {!a.data && a.isError && (
                  <div className="notice" role="alert">
                    <h3>We could not load the rooms</h3>
                    <p>{a.error.message}</p>
                    <button className="btn" onClick={() => a.refetch()}>
                      Try again
                    </button>
                  </div>
                )}
                {!a.data && !a.isError && a.fetchStatus === 'idle' && (
                  <div className="notice" role="alert">
                    <h3>Check your dates and party</h3>
                    <p>Choose 1 to 60 nights from today, with at least one adult in each room.</p>
                    <button className="btn" onClick={() => go(1)}>
                      Change dates
                    </button>
                  </div>
                )}
                {a.data && !a.data.quotes.some((x) => x.available >= s.quantity) && (
                  <div className="notice" role="status">
                    <h3>No room fits this stay as it is</h3>
                    <p>Use a suggestion below, or try other dates or a smaller party.</p>
                    <button className="btn" onClick={() => go(1)}>
                      Change dates or party
                    </button>
                  </div>
                )}
                {[...(a.data?.quotes ?? [])]
                  .sort((x, y) => Number(y.available >= s.quantity) - Number(x.available >= s.quantity))
                  .map((x) => {
                    const open = x.available >= s.quantity,
                      chosen = x.room.id === s.category
                    return (
                      <div
                        key={x.room.id}
                        className={'choice' + (open ? '' : ' full') + (open && chosen ? ' selected' : '')}
                      >
                        <Photo id={x.room.image} alt="" />
                        <div className="grow">
                          <h3>{x.room.name}</h3>
                          <p>
                            {x.room.size} m² · {x.room.bed} · Sleeps {x.room.capacity}
                          </p>
                          <Fit q={x} />
                        </div>
                        {open && (
                          <div className="price">
                            <strong>{money(x.total)}</strong>
                            <small>
                              Total for {plural(nights(s.arrival, s.departure), 'night')}, with tax
                            </small>
                            <button
                              className={'btn' + (chosen ? '' : ' secondary')}
                              aria-pressed={chosen}
                              aria-label={(chosen ? 'Selected ' : 'Select ') + x.room.name}
                              onClick={() => update({ category: x.room.id })}
                            >
                              {chosen ? 'Selected' : 'Select'}
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
              </div>
            )}
            {step === 3 && (
              <>
                <p>Optional. Each extra is charged once per stay.</p>
                {experiences.map((e) => (
                  <label className="choice extra" key={e.id}>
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
                    <span className="grow">
                      <strong>{e.name}</strong>
                      <br />
                      {e.description}
                    </span>
                    <span>{money(e.price)}</span>
                  </label>
                ))}
                {!experiences.length && <p>No extras are available at the moment.</p>}
              </>
            )}
            {step === 4 && (
              <form
                id="guest"
                noValidate
                className="fields"
                onSubmit={handleSubmit((data) => {
                  const found = problems(guest.safeParse(data))
                  Object.entries(found).forEach(([k, message], i) =>
                    setError(k as keyof Guest, { message }, { shouldFocus: !i }),
                  )
                  if (!Object.keys(found).length) go(5)
                })}
              >
                {details.map(([k, label, autoComplete], i) => (
                  <Field
                    key={k}
                    label={label}
                    error={formState.errors[k]?.message}
                    wide={k === 'requests'}
                  >
                    {k === 'requests' ? (
                      <textarea maxLength={800} {...register(k)} />
                    ) : (
                      <input
                        required={i < 4}
                        maxLength={i === 4 ? 100 : 180}
                        type={k === 'email' ? 'email' : k === 'phone' ? 'tel' : 'text'}
                        autoComplete={autoComplete}
                        {...register(k)}
                      />
                    )}
                  </Field>
                ))}
                <Select
                  label="Arrival time"
                  value={time}
                  time
                  options={options}
                  onChange={(v) => setValue('time', v)}
                />
                <p className="help wide">
                  {s.extras.includes(earlyCheckIn)
                    ? 'Early check-in is added, so you can arrive from 11 am.'
                    : 'Rooms are ready from 2 pm. Add early check-in under Extras to arrive from 11 am.'}
                </p>
              </form>
            )}
            {step === 5 && (
              <>
                <dl className="facts">
                  {[
                    ['Guest', values.name],
                    ['Email', values.email],
                    ['Phone', values.phone],
                    ['Country', values.country],
                    ['Arrival time', values.time],
                    ['Occasion', values.occasion],
                    ['Requests', values.requests],
                  ]
                    .filter(([, v]) => v)
                    .map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                </dl>
                <button className="underline" onClick={() => go(4)}>
                  Edit details
                </button>
                <fieldset className="confirmAs">
                  <legend>How would you like to book?</legend>
                  {[false, true].map((value) => (
                    <label key={String(value)}>
                      <input
                        type="radio"
                        name="hold"
                        checked={hold === value}
                        onChange={() => request(value)}
                      />
                      <span>
                        <strong>{value ? 'Ask the host first' : 'Confirm now'}</strong>
                        <br />
                        {value
                          ? `We hold your room for ${holdMinutes} minutes while a host decides.`
                          : 'Your room is booked straight away.'}
                      </span>
                    </label>
                  ))}
                </fieldset>
                <div className="accept">
                  <input
                    id="accept"
                    type="checkbox"
                    checked={accepted}
                    onChange={(e) => accept(e.target.checked)}
                  />
                  <p>
                    <label htmlFor="accept">I accept the</label>{' '}
                    <button className="underline" onClick={() => read('terms')}>
                      terms of stay
                    </button>{' '}
                    and{' '}
                    <button className="underline" onClick={() => read('cancellation')}>
                      cancellation policy
                    </button>
                    . You can cancel free of charge until 2 pm on your arrival date.
                  </p>
                </div>
              </>
            )}
            {step > 2 && a.data && !a.isPlaceholderData && !valid && (
              <div className="notice" role="alert">
                <p>Your room no longer fits these dates or your party.</p>
                <button className="btn" onClick={() => go(2)}>
                  Choose another room
                </button>
              </div>
            )}
            <div className="actions">
              <button className="btn secondary" onClick={() => go(step - 1)}>
                Back
              </button>
              {step === 4 ? (
                <button className="btn" form="guest">
                  Review stay <ArrowRight />
                </button>
              ) : (
                <button
                  className="btn"
                  disabled={!valid || busy || a.isPlaceholderData || (step === 5 && !accepted)}
                  onClick={() => (step === 5 ? submit() : go(step + 1))}
                >
                  {step === 5 ? (busy ? 'Booking…' : hold ? 'Request stay' : 'Confirm stay') : 'Continue'}
                  <ArrowRight />
                </button>
              )}
              {step === 2 && a.data && !valid && <span>Select a room to continue.</span>}
              {step === 5 && !accepted && <span>Accept the policies to continue.</span>}
            </div>
          </article>
          <aside className="panel">
            <h2>{q?.room.name || 'Your stay'}</h2>
            <Summary s={s} />
            <button className="underline" onClick={() => go(1)}>
              Change dates or party
            </button>
            {q && valid && <Breakdown q={q} />}
            <OfferCode offerError={offerError} />
          </aside>
        </div>
      )}
      {policy && (
        <Modal title={policyTitles[policy]} close={() => read(undefined)}>
          <div className="pad wide">
            <h2>{policyTitles[policy]}</h2>
            <PolicyText name={policy} />
            <button className="btn" onClick={() => read(undefined)}>
              Back to booking
            </button>
          </div>
        </Modal>
      )}
      <p className="demoNote">
        This is a fictional hotel. No payment is taken, so please use made-up details.{' '}
        <Link to="/privacy">How we use your details</Link>
      </p>
    </div>
  )
}
