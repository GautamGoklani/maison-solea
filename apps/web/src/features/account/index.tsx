import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowRight } from 'lucide-react'
import { Field, Hero, Photo } from '../../components/ui'
import {
  api,
  dateText,
  money,
  party,
  problems,
  signIn,
  signUp,
  today,
  useAccount,
  useHotel,
  type Account as Profile,
} from '../../services'
function Enter() {
  const claim = (useLocation().state as { claim?: string } | null)?.claim,
    client = useQueryClient(),
    nav = useNavigate(),
    { demo } = useHotel()
  const [joining, join] = useState(!!claim),
    [errors, set] = useState<Record<string, string>>({}),
    [busy, wait] = useState(false)
  return (
    <div className="wrap narrow">
      <h2>{joining ? 'Create your account' : 'Sign in'}</h2>
      <p>
        {claim
          ? 'Your booking will be added to your account.'
          : joining
            ? 'Keep every booking in one place. An account is optional: you can always book without one.'
            : 'See and manage your bookings.'}
        {demo && ' Accounts made in a demo stay in that demo.'}
      </p>
      <form
        key={String(joining)}
        noValidate
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const input = (joining ? signUp : signIn).safeParse(
            Object.fromEntries(new FormData(e.currentTarget)),
          )
          set(problems(input))
          if (!input.success) return
          wait(true)
          try {
            await api(joining ? 'account/register' : 'account/login', input.data)
            if (claim) {
              // The account is ready either way, so a booking that cannot be added is only a warning.
              await api('account/claim', { token: claim }).then(
                () => toast.success('Booking added to your account'),
                (e: Error) => toast.error(e.message),
              )
              nav('/account', { replace: true, state: null })
            }
            await client.invalidateQueries()
          } catch (e) {
            set({ form: (e as Error).message })
          } finally {
            wait(false)
          }
        }}
      >
        {joining && (
          <Field label="Full name" error={errors.name}>
            <input name="name" required autoComplete="name" />
          </Field>
        )}
        <Field label="Email" error={errors.email}>
          <input name="email" type="email" required autoComplete="email" />
        </Field>
        <Field
          label="Password"
          error={errors.password}
          help={joining ? 'At least 10 characters.' : undefined}
        >
          <input
            name="password"
            type="password"
            required
            autoComplete={joining ? 'new-password' : 'current-password'}
          />
        </Field>
        {errors.form && (
          <p className="error" role="alert">
            {errors.form}
          </p>
        )}
        <div className="actions">
          <button className="btn" disabled={busy}>
            {busy ? 'Please wait…' : joining ? 'Create account' : 'Sign in'}
          </button>
          <button
            type="button"
            className="underline"
            onClick={() => {
              set({})
              join(!joining)
            }}
          >
            {joining ? 'I already have an account' : 'Create an account'}
          </button>
        </div>
      </form>
      <hr />
      <p>
        Booked without an account? <Link to="/manage">Find your booking</Link> with its reference and
        email.
      </p>
    </div>
  )
}
function Bookings({ account }: { account: Profile }) {
  const nav = useNavigate(),
    client = useQueryClient()
  const current = (b: Profile['bookings'][number]) =>
    ['pending', 'confirmed', 'checked in'].includes(b.status) && b.stay.departure >= today()
  const groups = [
    ['Upcoming stays', account.bookings.filter(current).reverse()],
    ['Past and cancelled', account.bookings.filter((b) => !current(b))],
  ] as const
  return (
    <div className="wrap">
      <div className="between">
        <div>
          <h2>Hello, {account.name.split(' ')[0]}</h2>
          <p>Signed in as {account.email}</p>
        </div>
        <button
          className="btn secondary"
          onClick={async () => {
            try {
              await api('account/logout', {})
              await client.invalidateQueries({ queryKey: ['account'] })
            } catch (e) {
              toast.error((e as Error).message)
            }
          }}
        >
          Sign out
        </button>
      </div>
      {!account.bookings.length && (
        <div className="notice">
          <h3>No bookings yet</h3>
          <p>
            Stays you book while signed in appear here. To add an earlier one, open it and choose Add to
            my bookings.
          </p>
          <div className="actions">
            <Link className="btn" to="/rooms">
              Browse rooms
            </Link>
            <Link className="btn secondary" to="/manage">
              Find a booking
            </Link>
          </div>
        </div>
      )}
      {groups.map(
        ([title, bookings]) =>
          bookings.length > 0 && (
            <section key={title} className="mt-10">
              <h3>{title}</h3>
              {bookings.map((b) => (
                <div className="choice" key={b.id}>
                  <Photo id={b.quote.room.image} alt="" />
                  <div className="grow">
                    <span className={'badge ' + b.status.replace(' ', '-')}>{b.status}</span>
                    <h3>{b.quote.room.name}</h3>
                    <p>
                      {dateText(b.stay.arrival)} – {dateText(b.stay.departure)}
                      <br />
                      {party(b.stay)} · {money(b.quote.total)}
                      <br />
                      {b.id}
                    </p>
                  </div>
                  <button
                    className="btn secondary"
                    onClick={async () => {
                      try {
                        const { token } = await api<{ token: string }>('account/open', { id: b.id })
                        nav('/manage#' + token)
                      } catch (e) {
                        toast.error((e as Error).message)
                      }
                    }}
                  >
                    View booking <ArrowRight />
                  </button>
                </div>
              ))}
            </section>
          ),
      )}
    </div>
  )
}
export default function Account() {
  const { data, error, refetch } = useAccount()
  return (
    <>
      <Hero image={14} title={data?.account ? 'My bookings' : 'Guest account'} />
      {data ? (
        data.account ? (
          <Bookings account={data.account} />
        ) : (
          <Enter />
        )
      ) : (
        <div className="wrap narrow">
          <p role="status">{error?.message ?? 'Opening your account…'}</p>
          {error && (
            <button className="btn" onClick={() => refetch()}>
              Try again
            </button>
          )}
        </div>
      )}
    </>
  )
}
