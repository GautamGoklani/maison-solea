import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { spawn, execFileSync } from 'node:child_process'
import { createServer } from 'node:net'
import { listening, until } from './wait.mjs'
mkdirSync('.local', { recursive: true })
if (!existsSync('.env'))
  writeFileSync(
    '.env',
    readFileSync('.env.example', 'utf8')
      .replace('REPLACE', randomBytes(20).toString('hex'))
      .replace('replace-with-a-long-random-password', randomBytes(20).toString('hex')),
    { flag: 'wx' },
  )
process.loadEnvFile()
const url = process.env.ORIGIN
const backend = 'http://127.0.0.1:4176'
const lock = createServer()
lock.on('error', () => {
  console.error('Another startup is already in progress.')
  process.exit(1)
})
await new Promise((resolve) => lock.listen(4177, '127.0.0.1', resolve))
const children = []
async function ready(host) {
  try {
    const r = await fetch(host + '/api/health', { signal: AbortSignal.timeout(3000) })
    const result = await r.json()
    return result.hotel === 'maison-solea' && result.ready
  } catch {
    return false
  }
}
async function launch(host, args) {
  if (await ready(host)) return
  if (await listening(Number(new URL(host).port))) {
    console.log(host + ' is already in use. Waiting for it…')
    if (await until(() => ready(host), 60)) return
    throw Error('Another program is using ' + host + '. Close it and try again.')
  }
  const p = spawn(process.execPath, args, { windowsHide: true, stdio: 'inherit' })
  children.push(p)
  for (let i = 0; i < 120; i++) {
    if (p.exitCode !== null) throw Error('Startup failed for ' + host)
    if (await ready(host)) return
    await new Promise((r) => setTimeout(r, 500))
  }
  throw Error('Readiness timed out for ' + host)
}
function stop() {
  for (const p of children) p.kill()
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
try {
  if (!(await ready(backend))) {
    execFileSync(process.execPath, ['scripts/pg.mjs'], { stdio: 'inherit' })
    execFileSync(process.execPath, ['--import', 'tsx', 'scripts/database.ts', 'seed'], {
      stdio: 'inherit',
    })
    await launch(backend, ['--import', 'tsx', 'apps/api/src/server.ts'])
  }
  await launch(url, ['node_modules/vite/bin/vite.js'])
  console.log('Maison Solea ready at ' + url + ' · Dashboard ' + url + '/admin')
} catch (e) {
  stop()
  throw e
} finally {
  lock.close()
}
