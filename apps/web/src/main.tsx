import { createRoot } from 'react-dom/client'
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { BrowserRouter, Link, Routes, Route, useLocation } from 'react-router-dom'
import { MotionConfig, motion, useReducedMotion } from 'motion/react'
import { Toaster, toast } from 'sonner'
import { Menu, Heart, CircleUserRound } from 'lucide-react'
import { api, Model, useHotel, useModel, type Catalog } from './services'
import { Modal } from './components/ui'
import { pageInfo } from './pageInfo'
import Home from './features/home'
import './styles.css'
const Rooms = lazy(() => import('./features/rooms')),
  Book = lazy(() => import('./features/bookings')),
  Manage = lazy(() => import('./features/bookings/manage')),
  Confirmation = lazy(() =>
    import('./features/bookings/manage').then((m) => ({ default: m.Confirmation })),
  ),
  Account = lazy(() => import('./features/account')),
  Admin = lazy(() => import('./features/admin')),
  Pages = lazy(() => import('./features/pages'))
const main = [
  ['rooms', 'Rooms'],
  ['experiences', 'Experiences'],
  ['dining', 'Dining'],
  ['offers', 'Offers'],
  ['gallery', 'Gallery'],
  ['about', 'Our story'],
  ['contact', 'Contact'],
]
const yours = [
  ['account', 'My bookings'],
  ['manage', 'Find a booking'],
  ['saved', 'Saved rooms'],
  ['compare', 'Compare rooms'],
]
const footer: [string, string[][]][] = [
  ['Stay', [['rooms', 'Rooms & suites'], ['offers', 'Offers'], ['book', 'Book a stay'], ['compare', 'Compare rooms']]],
  ['Discover', [['experiences', 'Experiences'], ['dining', 'Dining'], ['gallery', 'Gallery'], ['about', 'Our story'], ['contact', 'Contact']]],
  ['Your booking', [['account', 'My bookings'], ['manage', 'Find a booking'], ['saved', 'Saved rooms']]],
  ['Policies', [['cancellation', 'Cancellation'], ['terms', 'Terms of stay'], ['privacy', 'Privacy']]],
]
function Logo() {
  return (
    <Link to="/" className="logo" aria-label="Maison Solea, home">
      <img src="/mark.svg" alt="" />
      <span>
        Maison Solea<small>Udaipur</small>
      </span>
    </Link>
  )
}
function Header() {
  const [stuck, set] = useState(false),
    [menu, open] = useState(false),
    path = useLocation().pathname.split('/')[1],
    { saved } = useHotel()
  useEffect(() => {
    const scroll = () => set(scrollY > 40)
    scroll()
    addEventListener('scroll', scroll, { passive: true })
    return () => removeEventListener('scroll', scroll)
  }, [])
  const links = (items: string[][]) =>
    items.map(([k, name]) => (
      <Link key={k} to={'/' + k} aria-current={path === k ? 'page' : undefined}>
        {name}
      </Link>
    ))
  return (
    <>
      <header className={'site' + (stuck ? ' stuck' : '')}>
        <Logo />
        <nav className="mainNav" aria-label="Main">
          {links(main)}
        </nav>
        <div className="tools">
          <Link
            to="/saved"
            className="iconLink optional"
            aria-label={'Saved rooms' + (saved.length ? ', ' + saved.length : '')}
          >
            <Heart />
            {saved.length > 0 && <span className="count">{saved.length}</span>}
          </Link>
          <Link to="/account" className="iconLink optional" aria-label="My bookings">
            <CircleUserRound />
          </Link>
          <Link className="reserve" to="/book">
            Book<span>&nbsp;a stay</span>
          </Link>
          <button aria-label="Open menu" className="iconLink menuButton" onClick={() => open(true)}>
            <Menu />
          </button>
        </div>
      </header>
      {menu && (
        <Modal title="Menu" className="drawer" close={() => open(false)}>
          <nav
            aria-label="Menu"
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('a')) open(false)
            }}
          >
            <Logo />
            <div className="big">{links(main)}</div>
            <div className="small">{links(yours)}</div>
            <Link className="btn" to="/book">
              Book a stay
            </Link>
          </nav>
        </Modal>
      )}
    </>
  )
}
function DemoBar() {
  const [busy, wait] = useState(false)
  return (
    <div className="demoBar" role="region" aria-label="Demo">
      <span>
        <strong>Demo</strong> <span className="long">You are viewing your own copy of the hotel.</span>
      </span>
      <Link to="/admin">Host desk</Link>
      <button
        disabled={busy}
        onClick={async () => {
          wait(true)
          try {
            await api('logout', {})
            location.assign('/')
          } catch (e) {
            wait(false)
            toast.error((e as Error).message)
          }
        }}
      >
        Exit demo
      </button>
    </div>
  )
}
function Footer() {
  return (
    <footer>
      <div className="brand">
        <Logo />
        <p>
          A lakeside retreat in Udaipur, India.
          <br />
          This is a fictional hotel. Stays and messages are simulated.
        </p>
        <Link className="line" to="/admin">
          Explore the demo host desk
        </Link>
      </div>
      {footer.map(([title, items]) => (
        <nav key={title} aria-label={title}>
          <h2>{title}</h2>
          {items.map(([k, name]) => (
            <Link key={k} to={'/' + k}>
              {name}
            </Link>
          ))}
        </nav>
      ))}
      <p className="legal">© {new Date().getFullYear()} Maison Solea</p>
    </footer>
  )
}
function Loading() {
  return (
    <div className="loading" role="status">
      Opening Maison Solea…
    </div>
  )
}
function Site() {
  const reducedMotion = useReducedMotion()
  const loc = useLocation(),
    path = loc.pathname.split('/')[1],
    admin = path === 'admin',
    model = useModel()
  const query = useQuery({ queryKey: ['catalog'], queryFn: () => api<Catalog>('catalog') })
  const catalog = query.data
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [loc.pathname])
  useEffect(() => {
    if (!catalog) return
    const [title, description] = pageInfo(loc.pathname, catalog)
    document.title = title
    for (const name of ['name="description"', 'property="og:description"'])
      document.querySelector(`meta[${name}]`)?.setAttribute('content', description)
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', title)
  }, [loc.pathname, catalog])
  useEffect(() => {
    document.body.classList.toggle('demo', !!catalog?.demo && !admin)
  }, [catalog?.demo, admin])
  function build() {
    if (!catalog) return
    // Ignore choices this hotel no longer offers, such as a retired extra.
    const s = {
      ...model.s,
      extras: model.s.extras.filter((id) => catalog.experiences.some((e) => e.id === id)),
      category: catalog.categories.some((r) => r.id === model.s.category)
        ? model.s.category
        : undefined,
    }
    return { ...model, ...catalog, s }
  }
  const value = build()
  if (query.isError && !catalog)
    return (
      <div className="loading" role="alert">
        <div>
          <h1>We could not open the site</h1>
          <p>{query.error.message}</p>
          <button className="btn" onClick={() => query.refetch()}>
            Try again
          </button>
        </div>
      </div>
    )
  if (!value) return <Loading />
  return (
    <Model.Provider value={value}>
      {!admin && catalog?.demo && <DemoBar />}
      {!admin && <Header />}
      <Suspense fallback={<Loading />}>
        <motion.main
          key={admin ? 'admin' : loc.pathname}
          initial={reducedMotion || loc.key === 'default' ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.35 }}
        >
          <Routes>
            <Route path="/" element={<Home />} />
            {['rooms', 'rooms/:id', 'saved', 'compare'].map((p) => (
              <Route key={p} path={p} element={<Rooms />} />
            ))}
            <Route path="book" element={<Book />} />
            <Route path="confirmation" element={<Confirmation />} />
            <Route path="manage" element={<Manage />} />
            <Route path="account" element={<Account />} />
            <Route path="admin/:tab?" element={<Admin />} />
            <Route path="*" element={<Pages />} />
          </Routes>
        </motion.main>
      </Suspense>
      {!admin && <Footer />}
    </Model.Provider>
  )
}
class Boundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <div className="wrap">
        <h2>Something went wrong</h2>
        <a href="/">Return home</a>
      </div>
    ) : (
      this.props.children
    )
  }
}
const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 20000 } } })
createRoot(document.getElementById('root')!).render(
  <Boundary>
    <QueryClientProvider client={client}>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <Site />
          <Toaster richColors className="siteToasts" />
        </BrowserRouter>
      </MotionConfig>
    </QueryClientProvider>
  </Boundary>,
)
