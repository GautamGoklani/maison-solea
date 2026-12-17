import { withConnection } from '../../../packages/database/index.ts'
import app from './app.ts'
type Env = { HYPERDRIVE: { connectionString: string }; ASSETS: { fetch: typeof fetch } }
type Context = { waitUntil(task: Promise<unknown>): void }
const local = 'http://127.0.0.1:5176'
/** Cloudflare entry point. The website's files are served by Cloudflare without running this code. */
export default {
  async fetch(request: Request, env: Env, ctx: Context) {
    const { pathname, origin } = new URL(request.url)
    if (pathname.startsWith('/api/'))
      return withConnection(
        env.HYPERDRIVE.connectionString,
        (closed) => ctx.waitUntil(closed),
        () => app.fetch(request),
      )
    // The site map must name the address the site is really served from.
    const file = await env.ASSETS.fetch(request)
    return new Response((await file.text()).replaceAll(local, origin), file)
  },
}
