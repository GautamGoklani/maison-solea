import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { z } from 'zod'
import { seed } from '../packages/database/seeds/index.ts'
const file = process.argv.find((x) => x.startsWith('--env='))?.slice(6)
process.loadEnvFile(file)
const config = z
  .object({ DATABASE_URL: z.url(), ADMIN_EMAIL: z.email(), ADMIN_PASSWORD: z.string().min(16) })
  .parse(process.env)
console.log('Database: ' + new URL(config.DATABASE_URL).host)
const { sql, transaction } = await import('../packages/database/index.ts')
try {
  await sql.begin(async (t) => {
    await t`select pg_advisory_xact_lock(335612)`
    const dir = 'packages/database/migrations'
    await t.unsafe(
      'create table if not exists schema_migrations (name text primary key, applied timestamptz default now())',
    )
    for (const name of readdirSync(dir)
      .filter((n) => n.endsWith('.sql'))
      .sort()) {
      if ((await t`select name from schema_migrations where name=${name}`).length) continue
      await t.unsafe(readFileSync(dir + '/' + name, 'utf8'))
      await t`insert into schema_migrations(name) values(${name})`
    }
    // Adds the administrator, and renews a hash made before passwords moved into PostgreSQL.
    const digest = createHash('sha256').update(config.ADMIN_PASSWORD).digest('base64')
    await t`insert into users values(${config.ADMIN_EMAIL},crypt(${digest},gen_salt('bf',11))) on conflict(email) do update set password=excluded.password where users.password not like '$2%'`
  })
  if (process.argv.includes('seed')) await transaction('main', (t) => seed(t, 'main'))
  console.log(await sql`select count(*) as rooms from units where tenant='main'`)
} finally {
  await sql.end()
}
