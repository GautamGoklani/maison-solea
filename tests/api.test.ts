import { it, expect, afterAll } from 'vitest'
import { today } from '../packages/shared/index.ts'
process.loadEnvFile()
const { app } = await import('../apps/api/src/app.ts')
const { sql } = await import('../packages/database/index.ts')
const post = (path: string, body: unknown, cookie = '', origin = process.env.ORIGIN!) =>
  app.request('/api/' + path, {
    method: 'POST',
    headers: { origin, cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
afterAll(() => sql.end())
it('rejects invalid credentials, CSRF and anonymous admin requests', async () => {
  expect((await post('login', { email: 'no@example.test', password: 'incorrect' })).status).toBe(401)
  expect((await post('demo', {}, '', 'https://other.example')).status).toBe(403)
  expect((await app.request('/api/admin')).status).toBe(401)
})
it('limits reset to demo sessions and revokes staff cookies', async () => {
  const res = await post('login', { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })
  expect(res.status).toBe(200)
  const header = res.headers.get('set-cookie')!
  expect(header).toContain('HttpOnly')
  const cookie = header.split(';')[0]
  const admin = () => app.request('/api/admin', { headers: { cookie } })
  expect((await admin()).status).toBe(200)
  expect((await post('admin/reset', {}, cookie)).status).toBe(403)
  await post('logout', {}, cookie)
  expect((await admin()).status).toBe(401)
})
it('returns daily inventory without exposing room numbers', async () => {
  const res = await post('calendar', { start: today(), category: 'garden-retreat-room' })
  expect(res.status).toBe(200)
  const days = await res.json()
  expect(Object.keys(days)).toHaveLength(31)
  expect(typeof days[today()]).toBe('number')
})
it('limits each visitor separately on Cloudflare', async () => {
  const body = JSON.stringify({ start: today(), category: 'garden-retreat-room' })
  const visit = (address: string) =>
    app.request('/api/calendar', {
      method: 'POST',
      headers: { origin: process.env.ORIGIN!, 'Content-Type': 'application/json', 'cf-connecting-ip': address },
      body,
    })
  const busy = crypto.randomUUID()
  expect((await visit(busy)).status).toBe(200)
  await sql`update limits set hits=180 where key like '/api/calendar %'`
  expect((await visit(busy)).status).toBe(429)
  expect((await visit(crypto.randomUUID())).status).toBe(200)
  await sql`delete from limits where key like '/api/calendar %'`
})
it('trusts the address Vercel forwards only with the proxy key', async () => {
  process.env.PROXY_KEY = 'test-proxy-key'
  const body = JSON.stringify({ start: today(), category: 'garden-retreat-room' })
  const visit = (address: string, key: string) =>
    app.request('/api/calendar', {
      method: 'POST',
      headers: {
        origin: process.env.ORIGIN!,
        'Content-Type': 'application/json',
        'cf-connecting-ip': 'shared-proxy',
        'x-forwarded-for': address,
        'x-proxy-key': key,
      },
      body,
    })
  try {
    expect((await visit('a', 'wrong')).status).toBe(200)
    await sql`update limits set hits=180 where key like '/api/calendar %'`
    // A made-up address without the key does not escape the limit. With the key, visitors are separate.
    expect((await visit('b', 'wrong')).status).toBe(429)
    expect((await visit('b', 'test-proxy-key')).status).toBe(200)
  } finally {
    delete process.env.PROXY_KEY
    await sql`delete from limits where key like '/api/calendar %'`
  }
})
