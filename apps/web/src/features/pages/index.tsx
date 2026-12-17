import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Field, Hero, Story, Photo, Lightbox } from '../../components/ui'
import { FAQ } from '../home'
import { useHotel, api, money, enquiry, plural, problems } from '../../services'
import { PolicyText, policyTitles, type Policy } from './policies'
const groups: Record<string, number[]> = {
  Retreat: [0, 7, 8, 13, 14, 24],
  Rooms: [1, 2, 3, 4, 5, 6, 9, 10, 11, 12],
  Experiences: [15, 16, 17, 18],
  Dining: [19, 20, 21, 22, 23],
}
function Gallery() {
  const [group, set] = useState('All'),
    [photo, show] = useState(-1)
  const ids = groups[group] ?? Object.values(groups).flat()
  return (
    <div className="wrap">
      <div className="tabs" role="group" aria-label="Choose photographs">
        {['All', ...Object.keys(groups)].map((x) => (
          <button aria-pressed={x === group} key={x} onClick={() => set(x)}>
            {x}
          </button>
        ))}
      </div>
      <div className="mosaic">
        {ids.map((id, i) => (
          <button key={id} onClick={() => show(i)}>
            <Photo id={id} alt={'Open photo ' + (i + 1)} />
          </button>
        ))}
      </div>
      {photo >= 0 && <Lightbox ids={ids} start={photo} close={() => show(-1)} />}
    </div>
  )
}
function Contact({ dining = false }) {
  const { settings } = useHotel(),
    {
      register,
      handleSubmit,
      setError,
      reset,
      formState: { isSubmitting, errors },
    } = useForm<{ name: string; email: string; phone: string; message: string }>()
  const [sent, set] = useState('')
  return (
    <section className="wrap narrow">
      <h2>{dining ? 'Request a table' : 'Write to us'}</h2>
      {sent ? (
        <div className="notice" role="status">
          <h3>Thank you, {sent}</h3>
          <p>
            Your {dining ? 'table request' : 'message'} has been recorded, and a host can read it now.
            This is a demo, so no reply will be sent.
          </p>
          <button className="btn secondary" onClick={() => set('')}>
            Send another
          </button>
        </div>
      ) : (
        <form
          noValidate
          className="fields"
          onSubmit={handleSubmit(async (v) => {
            const found = problems(enquiry.safeParse(v))
            Object.entries(found).forEach(([k, message], i) =>
              setError(k as 'name', { message }, { shouldFocus: !i }),
            )
            if (Object.keys(found).length) return
            try {
              await api('enquiries', { ...v, message: (dining ? 'Dining · ' : '') + v.message })
              reset()
              set(v.name.trim().split(' ')[0])
            } catch (e) {
              toast.error((e as Error).message)
            }
          })}
        >
          <Field label="Full name" error={errors.name?.message}>
            <input required autoComplete="name" {...register('name')} />
          </Field>
          <Field label="Email" error={errors.email?.message}>
            <input required type="email" autoComplete="email" {...register('email')} />
          </Field>
          <Field label="Phone" error={errors.phone?.message}>
            <input required type="tel" autoComplete="tel" {...register('phone')} />
          </Field>
          <Field
            wide
            label={dining ? 'Date, time and party size' : 'Message'}
            error={errors.message?.message}
            help={dining ? 'For example: Saturday, 8 pm, four guests.' : undefined}
          >
            <textarea required maxLength={1400} {...register('message')} />
          </Field>
          <p className="help wide">
            This is a demo. Please use made-up details.
            {!dining && settings[0]?.email && (
              <>
                {' '}
                You can also write to{' '}
                <a href={'mailto:' + settings[0].email}>{settings[0].email}</a>.
              </>
            )}
          </p>
          <div className="actions wide">
            <button className="btn" disabled={isSubmitting}>
              {isSubmitting ? 'Sending…' : dining ? 'Request table' : 'Send message'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
export default function Pages() {
  const [, path, id] = useLocation().pathname.split('/')
  const { experiences, coupons, update, s, settings } = useHotel()
  const dinner = experiences.find((x) => x.image === 23)
  if (path === 'gallery')
    return (
      <>
        <Hero image={13} title="The gallery" />
        <Gallery />
      </>
    )
  if (path === 'experiences') {
    const items = experiences.filter((x) => (id ? x.id === id : x.type === 'experience'))
    if (!id || items.length)
      return (
        <>
          <Hero image={items[0]?.image ?? 18} title={id ? items[0].name : 'Experiences'} />
          <div className="wrap">
            {items.map((e) => (
              <Story
                key={e.id}
                img={e.image}
                label={money(e.price) + ' per stay'}
                title={e.name}
                to={id ? '/experiences' : '/experiences/' + e.id}
                link={id ? 'All experiences' : 'Read more'}
              >
                <p>{e.description}</p>
                <Link
                  className={'btn mr-5' + (s.extras.includes(e.id) ? ' secondary' : '')}
                  to="/book"
                  onClick={() => update({ extras: [...new Set([...s.extras, e.id])] })}
                >
                  {s.extras.includes(e.id) ? 'Added · View stay' : 'Add to stay'}
                </Link>
              </Story>
            ))}
          </div>
        </>
      )
  }
  if (path === 'offers')
    return (
      <>
        <Hero image={10} title="Special offers" />
        <div className="wrap">
          {!coupons.length && <p>There are no offers at the moment. Please check again soon.</p>}
          {coupons.map((e) => (
            <Story key={e.id} img={e.image} label={'Code ' + e.id} title={e.name}>
              <p>{e.description}</p>
              <p>
                {e.minNights > 1
                  ? 'For stays of ' + plural(e.minNights, 'night') + ' or more.'
                  : 'For any length of stay.'}{' '}
                One offer can be used per stay.
              </p>
              <Link className="btn" to="/book" onClick={() => update({ coupon: e.id.toUpperCase() })}>
                Apply {e.price}% offer
              </Link>
            </Story>
          ))}
        </div>
      </>
    )
  if (path === 'dining')
    return (
      <>
        <Hero image={19} title="The lake kitchen" />
        <div className="wrap">
          <Story img={20} label="Breakfast · 7–10.30 am" title="First light">
            <p>
              Order a pot of masala chai and warm poha, or take a tray of fruit and flaky pastries to
              your terrace.
            </p>
          </Story>
          <Story img={21} label="Lunch · noon–3 pm" title="From the farms of Mewar">
            <p>
              Our thali brings together smoked aubergine, ker sangri, fresh curd and baati broken into
              warm ghee.
            </p>
          </Story>
          <Story img={23} label="Dinner · 7–10.30 pm" title="After sunset" to={dinner ? '/experiences/' + dinner.id : undefined} link="Reserve a private dinner">
            <p>
              Reserve a private table for two. The kitchen serves slow-braised laal maas and saffron
              kulfi by candlelight.
            </p>
          </Story>
        </div>
        <Contact dining />
      </>
    )
  if (path === 'about')
    return (
      <>
        <Hero image={14} title="Our story" />
        <div className="wrap">
          <Story img={8} label="Architecture" title="A house built around shade">
            <p>
              Maison Solea began with a courtyard. Inspired by Mewar’s garden houses, the retreat connects low
              pavilions with covered walks. Deep scalloped arches shade the rooms and draw cool air from
              the lake.
            </p>
          </Story>
          <Story img={7} label="Stewardship" title="In the garden">
            <p>
              Our gardener Leela tends native grasses and jasmine with harvested rainwater. Each morning
              she brings mint to the kitchen for the first pot of tea.
            </p>
          </Story>
          <Story img={22} label="Meet the team" title="Welcome to our table">
            <p>
              Host Anaya plans unhurried days around each guest. Chef Kiran invites visitors into the
              kitchen to learn the dishes he grew up making with his family.
            </p>
          </Story>
        </div>
      </>
    )
  if (path === 'contact')
    return (
      <>
        <Hero image={17} title="Find us" />
        <div className="wrap">
          <Story img={13} label="Udaipur · sample distances" title="Journey to the lake">
            <p>
              West bank, Lake Pichola, Udaipur
              <br />
              <a href={'mailto:' + settings[0]?.email}>{settings[0]?.email}</a>
            </p>
            <p>
              Allow an hour from Maharana Pratap Airport (26 km) or 25 minutes from Udaipur City station
              (6 km). You can add a transfer when you book. City Palace and Jagdish Temple are a short
              boat ride away, across the lake in the old city.
            </p>
            <a
              className="line"
              target="_blank"
              rel="noreferrer"
              href="https://www.google.com/maps/dir/?api=1&destination=Lake+Pichola+Udaipur"
            >
              Directions to Lake Pichola
            </a>
          </Story>
        </div>
        <Contact />
        <FAQ />
      </>
    )
  if (path in policyTitles && !id)
    return (
      <>
        <Hero image={8} title={policyTitles[path as Policy]} />
        <div className="wrap narrow">
          <PolicyText name={path as Policy} />
          <div className="actions">
            {Object.entries(policyTitles)
              .filter(([k]) => k !== path)
              .map(([k, title]) => (
                <Link key={k} className="btn secondary" to={'/' + k}>
                  {title}
                </Link>
              ))}
          </div>
        </div>
      </>
    )
  return (
    <>
      <Hero image={8} title="Page not found" />
      <div className="wrap narrow">
        <p>This page does not exist or has moved.</p>
        <div className="actions">
          <Link className="btn" to="/">
            Return home
          </Link>
          <Link className="btn secondary" to="/rooms">
            Browse rooms
          </Link>
        </div>
      </div>
    </>
  )
}
