import { DateField } from './controls'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import {
  ArrowLeft,
  ArrowRight,
  X,
  UsersRound,
  ChevronDown,
  Minus,
  Plus,
  Pause,
  Play,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useHotel, shift, today, stay, plural } from '../services'
import { toast, Toaster } from 'sonner'
export function Photo({ id, alt = '', eager = false }: { id: number; alt?: string; eager?: boolean }) {
  return (
    <img
      className="photo"
      src={'/images/' + id + '.webp'}
      srcSet={`/images/${id}-sm.webp ${id ? 350 : 850}w, /images/${id}.webp ${id ? 620 : 1672}w`}
      sizes={id ? '(max-width:760px) 100vw, 55vw' : '100vw'}
      alt={alt}
      fetchPriority={eager ? 'high' : 'auto'}
      decoding="async"
      loading={eager ? 'eager' : 'lazy'}
    />
  )
}
export function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '80px' }}
      transition={{ duration: 0.6 }}
    >
      {children}
    </motion.div>
  )
}
export function Modal({
  children,
  close,
  title,
  className = '',
}: {
  children: ReactNode
  close: () => void
  title: string
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialogbody">
        <button className="close circle" aria-label="Close" onClick={close}>
          <X />
        </button>
        {children}
      </div>
      {/* Open dialogs cover the page, so each one shows its own messages on top. */}
      <Toaster richColors />
    </dialog>
  )
}
export function Field({
  label,
  error,
  help,
  children,
  wide = false,
}: {
  label: string
  error?: string
  help?: string
  children: ReactNode
  wide?: boolean
}) {
  return (
    <label className={'field' + (wide ? ' wide' : '') + (error ? ' invalid' : '')}>
      <span>{label}</span>
      {children}
      {help && !error && <span className="help">{help}</span>}
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
    </label>
  )
}
export function Arrows({ move }: { move: (n: number) => void }) {
  return (
    <>
      <button aria-label="Previous" className="circle" onClick={() => move(-1)}>
        <ArrowLeft />
      </button>
      <button aria-label="Next" className="circle" onClick={() => move(1)}>
        <ArrowRight />
      </button>
    </>
  )
}
export function Lightbox({ ids, start, close }: { ids: number[]; start: number; close: () => void }) {
  const [i, set] = useState(start),
    touch = useRef(0)
  const move = (d: number) => set((j) => (j + d + ids.length) % ids.length)
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'ArrowRight') move(1)
      if (e.key === 'ArrowLeft') move(-1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [ids.length])
  return (
    <Modal title="Photography" close={close}>
      <div
        className="lightbox"
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const delta = touch.current - e.changedTouches[0].clientX
          if (Math.abs(delta) > 40) move(Math.sign(delta))
        }}
      >
        <Photo key={i} id={ids[i]} eager alt={'Photo ' + (i + 1)} />
        <div className="row justify-center">
          <Arrows move={move} />
          {i + 1} / {ids.length}
        </div>
      </div>
    </Modal>
  )
}
export function Hero({
  title,
  image,
  home = false,
  children,
}: {
  title: string
  image: number
  home?: boolean
  children?: ReactNode
}) {
  const reduce = useReducedMotion(),
    [i, set] = useState(0),
    [pause, stop] = useState(false)
  const slides = [image, 18, 10]
  const move = (n: number) => set((j) => (j + n + 3) % 3)
  useEffect(() => {
    if (home && !reduce && !pause) {
      const timer = setInterval(() => move(1), 11000)
      return () => clearInterval(timer)
    }
  }, [home, pause, reduce])
  return (
    <section className={home ? 'hero home' : 'hero'}>
      <div className="scenery">
        {(home ? slides : [image]).map((n, j) => (
          <div key={j} className={j === i ? 'visibleSlide' : ''}>
            <Photo id={n} eager={j === 0} />
          </div>
        ))}
      </div>
      <div className="headline">
        <div className="eyebrow ornament">Udaipur, Rajasthan</div>
        <h1>
          {home ? (
            <>
              Maison <em>Solea</em>
            </>
          ) : (
            title
          )}
        </h1>
        {home && <p>A lakeside sanctuary in the Aravalli hills</p>}
        {children}
      </div>
      {home && (
        <>
          <div className="slidebar row">
            <span>0{i + 1}</span>
            <div className="track">
              <div style={{ width: ((i + 1) * 100) / 3 + '%' }} />
            </div>
            03
            <button aria-label={pause ? 'Play' : 'Pause'} onClick={() => stop(!pause)}>
              {pause ? <Play /> : <Pause />}
            </button>
            <div className="grow" />
            <Arrows
              move={(n) => {
                stop(true)
                move(n)
              }}
            />
          </div>
          <Search />
        </>
      )}
    </section>
  )
}
export function Search({
  action = 'Check availability',
  onGo,
  category,
}: {
  category?: string
  action?: string
  onGo?: () => void
}) {
  const { s, update } = useHotel(),
    [open, set] = useState(false),
    nav = useNavigate()
  return (
    <div className="search">
      {(['arrival', 'departure'] as const).map((k, i) => (
        <DateField
          key={k}
          compact
          category={i ? undefined : category}
          quantity={s.quantity}
          label={i ? 'Check-out' : 'Check-in'}
          value={s[k]}
          range={[s.arrival, s.departure]}
          min={i ? shift(s.arrival, 1) : today()}
          max={i ? shift(s.arrival, 60) : undefined}
          onChange={(v) =>
            update({
              [k]: v,
              ...(!i && (v >= s.departure || shift(v, 60) < s.departure)
                ? { departure: shift(v, 1) }
                : {}),
            })
          }
        />
      ))}
      <button className="dateField" onClick={() => set(true)}>
        <UsersRound />
        <span>
          <small>Guests & rooms</small>
          {plural(s.adults + s.children, 'guest')}, {plural(s.quantity, 'room')}
        </span>
        <ChevronDown />
      </button>
      <button
        className="btn"
        onClick={() => {
          const valid = stay.safeParse(s)
          if (!valid.success) return toast.error(valid.error.issues[0].message)
          if (onGo) onGo()
          else nav('/rooms?available=1')
        }}
      >
        {action}
        <ArrowRight />
      </button>
      {open && (
        <Modal title="Guests and rooms" close={() => set(false)}>
          <div className="pad">
            <h3>Your party</h3>
            {(['adults', 'children', 'quantity'] as const).map((k, i) => (
              <div key={k} className="row py-4">
                <span className="grow">{['Adults', 'Children', 'Rooms'][i]}</span>
                <button
                  aria-label={'Remove ' + k}
                  className="circle"
                  disabled={s[k] <= (i === 1 ? 0 : 1)}
                  onClick={() => update({ [k]: s[k] - 1 })}
                >
                  <Minus />
                </button>
                {s[k]}
                <button
                  className="circle"
                  aria-label={'Add ' + k}
                  disabled={s[k] >= (i === 2 ? 8 : 24)}
                  onClick={() => update({ [k]: s[k] + 1 })}
                >
                  <Plus />
                </button>
              </div>
            ))}
            <button className="btn" onClick={() => set(false)}>
              Done
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
export function Story({
  img,
  label,
  title,
  children,
  to,
  link = 'Discover more',
}: {
  img: number
  label: string
  title: string
  children: ReactNode
  to?: string
  link?: string
}) {
  return (
    <Reveal className="story">
      <Photo id={img} alt={title} />
      <div>
        <small>{label}</small>
        <h2>{title}</h2>
        {children}
        {to && (
          <Link className="line" to={to}>
            {link}
            <ArrowRight />
          </Link>
        )}
      </div>
    </Reveal>
  )
}
