import { AsyncLocalStorage } from 'node:async_hooks'
import postgres from 'postgres'
const textArray = 1009
function connect(url: string, options: { max: number; prepare: boolean }) {
  return postgres(url, {
    ...options,
    onnotice: () => {},
    // Text arrays are the only arrays used. Describing them below saves a catalogue query on every connection.
    fetch_types: false,
    types: {
      // Queries pass JSON as text already, so it must not be encoded a second time.
      json: {
        to: 114,
        from: [114, 3802],
        serialize: (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value)),
        parse: (value: string) => JSON.parse(value),
      },
      texts: {
        to: textArray,
        from: [textArray],
        serialize: (values: string[]) =>
          '{' + values.map((x) => '"' + x.replace(/[\\"]/g, '\\$&') + '"').join(',') + '}',
        parse: (value: string) =>
          [...value.slice(1, -1).matchAll(/"((?:[^"\\]|\\.)*)"|([^,]+)/g)].map(
            ([, quoted, plain]) => quoted?.replace(/\\(.)/g, '$1') ?? plain,
          ),
      },
    },
  }) as unknown as postgres.Sql
}
// Node keeps one pool. A Worker cannot share a connection between requests, so each request runs
// inside its own (see withConnection) and `sql` always refers to the current one.
const scope = new AsyncLocalStorage<postgres.Sql>()
let pool: postgres.Sql | undefined
function client() {
  const current = scope.getStore() ?? pool
  if (current) return current
  if (!process.env.DATABASE_URL) throw Error('DATABASE_URL is not set')
  return (pool = connect(process.env.DATABASE_URL, { max: 8, prepare: false }))
}
export const sql = new Proxy(function () {} as unknown as postgres.Sql, {
  apply: (_, __, args) => Reflect.apply(client() as never, undefined, args),
  get(_, key) {
    const current = client() as never as Record<PropertyKey, unknown>,
      value = current[key]
    return typeof value === 'function' ? value.bind(current) : value
  },
})
/** Runs `fn` with its own connection. `done` closes it after the response is ready. */
export async function withConnection<T>(url: string, done: (closed: Promise<void>) => void, fn: () => T) {
  const own = connect(url, { max: 1, prepare: true })
  try {
    return await scope.run(own, fn)
  } finally {
    done(own.end({ timeout: 5 }))
  }
}
export type Tx = postgres.TransactionSql
export async function transaction<T>(tenant: string, fn: (tx: Tx) => Promise<T>) {
  return sql.begin(async (tx) => {
    // Locks the workspace and releases expired holds.
    await tx`select enter_estate(${tenant})`
    return fn(tx)
  }) as Promise<T>
}
