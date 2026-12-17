import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import postgres from 'postgres'
import { resolve } from 'node:path'
import { listening, until } from './wait.mjs'
process.loadEnvFile()
const url = new URL(process.env.DATABASE_URL)
const opts = { max: 1, connect_timeout: 10, onnotice: () => {} }
async function ready(uri) {
  const sql = postgres(uri, opts)
  try {
    await sql`select 1`
    return true
  } catch {
    return false
  } finally {
    await sql.end({ timeout: 0 })
  }
}
/** Process ID in the lock file, when that process is still a running PostgreSQL server. */
function lockOwner(file) {
  if (!fs.existsSync(file)) return 0
  const pid = Number(fs.readFileSync(file, 'utf8').split('\n')[0])
  try {
    process.kill(pid, 0)
    if (process.platform !== 'win32') return pid
    const row = execFileSync('tasklist', ['/FI', 'PID eq ' + pid, '/NH'], { encoding: 'utf8' })
    return /postgres/i.test(row) ? pid : 0
  } catch {
    return 0
  }
}
if (!(await ready(url.href))) {
  if (url.hostname !== '127.0.0.1' || url.port !== '55461' || url.pathname !== '/aavara')
    throw Error('Local PostgreSQL unavailable')
  const bin = resolve('.cache/tools/node_modules/@embedded-postgres/windows-x64/native/bin')
  const data = resolve('.local/pgdata')
  fs.mkdirSync('.local', { recursive: true })
  const run = (name, ...args) =>
    execFileSync(resolve(bin, name + '.exe'), ['-D', data, ...args], {
      stdio: 'inherit',
      windowsHide: true,
    })
  if (!fs.existsSync(data + '/PG_VERSION')) {
    fs.writeFileSync('.local/pw', url.password)
    try {
      run(
        'initdb',
        '-U',
        'postgres',
        '--pwfile=.local/pw',
        '-A',
        'scram-sha-256',
        '-E',
        'UTF8',
        '--locale=C',
      )
    } finally {
      fs.unlinkSync('.local/pw')
    }
  }
  const base = new URL('/postgres', url).href
  // A busy machine can make a healthy database look dead. Starting a second server on the same
  // data directory stops both, so only start one when nothing holds the port or the lock file.
  const owner = lockOwner(data + '/postmaster.pid')
  if (owner || (await listening(55461))) console.log('PostgreSQL is already running. Waiting for it…')
  else {
    // Started through pg_ctl with one hidden console that every database process shares. A detached
    // postgres.exe has no console, so Windows opens a window for each of its processes, and closing
    // any of those windows crashes the database.
    execFileSync(
      resolve(bin, 'pg_ctl.exe'),
      ['start', '-W', '-D', data, '-l', resolve('.local/postgres.log'), '-o', '-h 127.0.0.1 -p 55461'],
      { windowsHide: true, stdio: 'ignore' },
    )
  }
  if (!(await until(() => ready(base), 180)))
    throw Error(
      'PostgreSQL did not answer within 3 minutes. See .local/postgres.log. ' +
        'If no postgres.exe is running for this project, delete .local/pgdata/postmaster.pid and retry.',
    )
  const sql = postgres(base, opts)
  if (!(await sql`select 1 from pg_database where datname='aavara'`).length)
    await sql`create database aavara`
  await sql.end()
}
console.log('PostgreSQL ready')
