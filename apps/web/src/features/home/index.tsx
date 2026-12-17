import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Flower2, Sun, Waves, Coffee, ArrowRight } from 'lucide-react'
import { Hero, Story, Photo, Reveal, Arrows, Lightbox } from '../../components/ui'
import { useHotel, money } from '../../services'
export function FAQ() {
  return (
    <section className="wrap narrow">
      <small>Planning your visit</small>
      <h2>Before you arrive</h2>
      {[
        [
          'When can we check in?',
          'Rooms are ready from 2 pm and departure is by 11 am. Add early check-in or late check-out when you book, subject to confirmation.',
        ],
        [
          'Can we bring children?',
          'Yes. Include every child in your party when you search, and we will show the rooms that fit.',
        ],
        [
          'What is the cancellation policy?',
          'Change or cancel free of charge until 2 pm on your arrival date, using your private link or guest account.',
        ],
        [
          'How do we get there?',
          'Add an airport transfer when you book, or take a taxi from Udaipur City railway station.',
        ],
      ].map(([q, a]) => (
        <details key={q}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </section>
  )
}
export default function Home() {
  const { categories, reviews, experiences } = useHotel(),
    [idx, set] = useState(0),
    [photo, show] = useState(-1),
    [review, next] = useState(0)
  const rooms = [...categories].sort((a, b) => a.price - b.price),
    r = rooms[(idx + 2) % rooms.length],
    ids = [8, 14, 20, 11]
  // Seeded experiences first, then whatever the host desk offers.
  const activities = experiences.filter((x) => x.type === 'experience'),
    days = [...activities]
      .sort((a, b) => Number([18, 17, 16].includes(b.image)) - Number([18, 17, 16].includes(a.image)))
      .slice(0, 3),
    spa = activities.find((x) => x.image === 15)
  const testimonial = reviews[review % reviews.length]
  return (
    <>
      <Hero home title="Maison Solea" image={0} />
      <div className="wrap">
        <Story img={13} label="Our story" title="Between the hills and the water" to="/about">
          <p>
            On a quiet bend of Lake Pichola, a garden path winds through limewashed courtyards to the
            water. Our 21 rooms share a simple pleasure, a place to sit and watch the light change.
          </p>
        </Story>
        <div className="amenities">
          {[Waves, Flower2, Coffee, Sun].map((Icon, i) => (
            <span key={i}>
              <Icon />
              {['Infinity pool', 'Garden spa', 'All-day dining', 'Morning yoga'][i]}
            </span>
          ))}
        </div>
      </div>
      {r && (
        <section className="dark">
          <div className="wrap">
            <Story
              img={r.image}
              label="Rooms & suites"
              title={r.name}
              to={'/rooms/' + r.id}
              link="Explore room"
            >
              <p>{r.description}</p>
              <div className="row my-6">
                <Arrows move={(n) => set(idx + rooms.length + n)} />
                From {money(r.price)} a night
              </div>
            </Story>
            <Link to="/rooms" className="line">
              View all accommodation <ArrowRight />
            </Link>
          </div>
        </section>
      )}
      <section className="wrap">
        <small>Beyond your room</small>
        <h2>Days at Maison Solea</h2>
        <div className="cards">
          {days.map((e) => (
            <Reveal key={e.id}>
              <Link to={'/experiences/' + e.id}>
                <Photo id={e.image} alt="" />
                <h3>{e.name}</h3>
              </Link>
            </Reveal>
          ))}
        </div>
        <Story img={19} label="The lake kitchen" title="A table by the water" to="/dining">
          <p>
            Share a pot of slow-cooked dal, warm breads and stories from the farms that supply our
            kitchen.
          </p>
        </Story>
        <Story
          img={15}
          label="Spa & wellness"
          title="An hour of stillness"
          to={spa ? '/experiences/' + spa.id : '/experiences'}
          link="Explore the spa ritual"
        >
          <p>
            Retreat to the cool stone of the garden spa for a warm oil ritual and tea made with petals
            from our roses.
          </p>
        </Story>
      </section>
      <div className="band">
        <Photo id={10} />
        <div>
          <small>Seasonal invitations</small>
          <h2>Stay a little longer</h2>
          <Link className="btn" to="/offers">
            Explore offers
          </Link>
        </div>
      </div>
      <div className="wrap">
        <Link className="line" to="/gallery">
          The gallery <ArrowRight />
        </Link>
        <div className="mosaic">
          {ids.map((id, i) => (
            <button key={id} onClick={() => show(i)}>
              <Photo id={id} alt={'Open photo ' + (i + 1)} />
            </button>
          ))}
        </div>
        {photo >= 0 && <Lightbox ids={ids} start={photo} close={() => show(-1)} />}
      </div>
      {testimonial && (
        <div className="dark text-center">
          <div className="wrap narrow">
            <small>Guest notes · fictional</small>
            <h3>“{testimonial.description}”</h3>
            <div className="row justify-center">
              {testimonial.name}
              <Arrows move={(n) => next(review + n + reviews.length)} />
            </div>
          </div>
        </div>
      )}
      <div className="wrap">
        <Story
          img={9}
          label="Find us"
          title="On the shores of Pichola"
          to="/contact"
          link="Plan your journey"
        >
          <p>
            Cross the water to the City Palace, wander the old lanes or spend the afternoon among the
            fountains at Saheliyon Ki Bari.
          </p>
        </Story>
      </div>
      <FAQ />
      <section className="band">
        <Photo id={24} />
        <div>
          <h2>Your room awaits</h2>
          <Link className="btn" to="/book">
            Book a stay
          </Link>
        </div>
      </section>
    </>
  )
}
