import { withConnection } from '../../../packages/database/index.ts'
import app from './app.ts'
type Env = { HYPERDRIVE: { connectionString: string } }
type Context = { waitUntil(task: Promise<unknown>): void }
/** Cloudflare entry point for the API. Vercel serves the website and forwards /api/* here. */
export default {
  async fetch(request: Request, env: Env, ctx: Context) {
    if (!new URL(request.url).pathname.startsWith('/api/')) return new Response('Not found', { status: 404 })
    return withConnection(
      env.HYPERDRIVE.connectionString,
      (closed) => ctx.waitUntil(closed),
      () => app.fetch(request),
    )
  },
}
