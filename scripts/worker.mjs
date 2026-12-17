// Runs the API in Cloudflare's own runtime on this computer, with the local database.
// It takes the API's usual port, so `pnpm vite` serves a working site beside it.
import { spawn } from 'node:child_process'
process.loadEnvFile()
const port = process.argv[2] ?? '4176'
const child = spawn(
  process.execPath,
  ['node_modules/wrangler/bin/wrangler.js', 'dev', '--local', '--ip', '127.0.0.1', '--port', port, '--var', 'ORIGIN:' + process.env.ORIGIN],
  {
    stdio: ['ignore', 'inherit', 'inherit'],
    windowsHide: true,
    env: {
      ...process.env,
      CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: process.env.DATABASE_URL,
      // The Worker gets its database through Hyperdrive and needs nothing else from .env.
      CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'false',
      WRANGLER_SEND_METRICS: 'false',
      CI: '1',
    },
  },
)
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill())
child.on('exit', (code) => process.exit(code ?? 0))
