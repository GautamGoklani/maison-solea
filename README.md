# Maison Solea

A fictional lakefront hotel in Udaipur, built in the maison-solea repository. This portfolio application simulates the stay from room discovery through cancellation and hotel operations. All prices are illustrative. Use fictional contact details. No payment or outbound email is sent.

## Windows quick start

From the project root in PowerShell, run `.\start-local.cmd`. Keep the console open. On a clean checkout, the first run requires npm and network access to install project-local Node 24, pnpm 11, PostgreSQL binaries and dependencies. Existing installations are reused. Local tools live under .cache and data under .local. These directories and .env are ignored by Git.

- [Guest site](http://127.0.0.1:5176/)
- [Host desk](http://127.0.0.1:5176/admin)
- [Health check](http://127.0.0.1:5176/api/health)

Use the exact loopback host shown above. Mutations require the configured origin. Startup checks both services and seeds only when the main estate is absent. A short-lived port lock prevents simultaneous launches. If PostgreSQL is already running or still starting, the launcher waits for it and never starts a second copy. Ctrl+C stops newly launched web and API children. PostgreSQL is persistent. For a clean database shutdown on Windows run `.\.cache\tools\node_modules\@embedded-postgres\windows-x64\native\bin\pg_ctl.exe -D .local\pgdata -m fast stop` from the root.

### Manual setup

Use Node 24 and pnpm 11.25.0. Run `pnpm install --frozen-lockfile`. For an existing dedicated PostgreSQL database, copy .env.example to .env and replace the example values. Alternatively, set POSTGRES_PASSWORD in .env to the local database password and run `docker compose up -d db`. Use a fresh database for this project. For non-Windows development, bring up PostgreSQL before running the launcher scripts.

| Variable | Purpose |
| --- | --- |
| DATABASE_URL | PostgreSQL connection string. Default local port 55461 and database aavara |
| ORIGIN | Browser origin http://127.0.0.1:5176 with no trailing slash |
| ADMIN_EMAIL | Initial staff identity |
| ADMIN_PASSWORD | Initial staff password, at least 16 characters |
| POSTGRES_PASSWORD | Docker only. Must match DATABASE_URL |

The Windows launcher generates credentials on first run. Use the ignored .env for the initial staff login. Re-running migrations does not change existing passwords.

| Command | Result |
| --- | --- |
| pnpm dev or pnpm local | Check database, migrate, seed and serve API and Vite |
| pnpm db:migrate | Apply idempotent SQL and provision the first administrator |
| pnpm db:seed | Migrate and initialise missing sample inventory |
| pnpm check | Strict TypeScript checks |
| pnpm build | Type-check, build the frontend and emit API JavaScript |
| pnpm test | Vitest pricing and PostgreSQL integration tests |
| pnpm worker | Run the API in Cloudflare's runtime with the local database |
| pnpm db:production | Migrate and seed the database in .env.production |
| pnpm run deploy | Publish the API to Cloudflare |
| pnpm cpu | Processor time used by each kind of API request |
| pnpm e2e | Playwright tests against the running site using installed Chrome |

If pnpm is not in PATH on Windows after bootstrap, use `.\.cache\tools\node_modules\node-win-x64\bin\node.exe .cache/tools/node_modules/pnpm/bin/pnpm.cjs check` or put the local Node bin and .cache/tools/node_modules/.bin directories on your shell PATH.

## Try the portfolio demo

Choose **Explore the demo host desk** in the footer, or **Explore the demo** on the sign-in page. A server-generated session gets its own sample inventory, guests and reservations. A bar across the guest site shows that you are in a demo and lets you leave it. Open Room categories to change a rate, then New booking to book for a guest inside the desk. Reset demo restores that visitor’s sample records. Sign out to return to the main site. The management URL is private to the booking and its workspace. A demo link requires the original demo session. A main-site link works without signing in, also from inside a demo.

Use LAKE10 for any stay or SLOW15 for three nights or more. Hosts can edit the minimum nights. Each stay uses one category and can allocate up to eight physical units. Each unit needs at least one adult. The final screen issues a private URL, text confirmation and calendar file. Save the URL because no mail provider is connected. A lost booking can be opened again with its reference and email, from an optional guest account, or with a new link created by a host.

## Architecture

```mermaid
flowchart TD
  A[React guest site] --> C[Vite proxy]
  B[Host desk] --> C
  C --> D[Hono API]
  D --> E[Auth and validation]
  E --> F[Stay and pricing services]
  F --> G[PostgreSQL]
  E --> H[Catalogue and dashboard]
  H --> G
```

- apps/web contains React Router screens, Motion transitions, Tailwind and custom CSS, Sonner notifications, TanStack Query, React Hook Form and Lucide icons. Local WebP imagery and the palace arch and rising sun logo (mark.svg, favicon.svg) live in public.
- apps/api contains the Hono entry point, session handling, catalogue access and booking, dashboard and pricing modules.
- packages/shared defines Zod input schemas, date arithmetic and response types.
- packages/database contains the PostgreSQL client, SQL migrations and fictional seed data.
- scripts manages local startup and database provisioning. tests and e2e contain Vitest and Playwright coverage.

### Inventory and pricing

Estates scope every operational record. Guest accounts are optional. Accounts, their sessions and private booking links have their own tables, and passwords are stored as salted bcrypt hashes made by PostgreSQL. Physical units reference room types in the catalogue. The catalogue uses JSONB for category-specific fields, galleries, amenities, services, coupons, reviews and settings. Guests, bookings, units, room-nights, sessions, users and events have separate tables. Reservation snapshots keep the quoted room and line items even when the catalogue changes.

All stay dates are hotel-local calendar dates. Availability uses an inclusive arrival and exclusive departure. A PostgreSQL transaction locks the estate's row, expires pending holds, checks capacity and occupancy, reprices and inserts the allocation. A primary key on estate, unit and night prevents conflicting reservations and blocks. A failed edit rolls back the previous allocation. Pending holds expire after 15 minutes on the next transactional access. Guest bookings confirm directly unless the guest selects a 15-minute hold for host approval. Guests can change dates or cancel online until 2 pm hotel time on the arrival date. A confirmed stay whose arrival date has passed is flagged as overdue, and a host records it as completed or as a no-show. Staff can confirm or reject pending reservations, check in or cancel confirmed stays, mark no-shows and check out in-house guests.

Prices use integer paise, with every line rounded to a whole rupee. Seasonal rates replace the base for matching dates. Friday and Saturday carry a 10% premium. One promotional percentage applies to lodging. Guests above two per room cost ₹1,500 per night. Extras apply once per stay. The hotel tax percentage is illustrative. Admin price inputs use rupees. ADR and RevPAR use room revenue across the booked period.

### API

Use JSON with the configured Origin on every POST. Session cookies are HttpOnly and SameSite Strict. The local site proxies /api to port 4176.

| Route | Input or result |
| --- | --- |
| GET /api/health | Database readiness |
| GET /api/catalog | Active rooms, experiences, reviews, offers and settings |
| POST /api/calendar | Category ID and start date. Returns 31 daily room counts |
| POST /api/availability | Stay dates, adults, children, quantity, extras and coupon. Returns itemised quotes, and offerError when the code does not apply |
| POST /api/bookings | stay with category, guest, optional hold, accepted true and expected total in paise. Returns id and token |
| POST /api/manage | token and optional cancel flag |
| POST /api/manage/dates | token, arrival and departure. Returns a new quote, or saves the dates when expected is included |
| POST /api/lookup | reference and email. Returns a private token |
| GET /api/account | Signed-in guest and their bookings, or null |
| POST /api/account/register, /login or /logout | Guest account details |
| POST /api/account/claim | token. Adds a booking to the signed-in account |
| POST /api/account/open | id. Returns a token for a booking in the account |
| POST /api/enquiries | name, email, phone and message |
| POST /api/login | Staff email and password |
| POST /api/demo or /api/logout | Empty JSON object |
| GET /api/admin | Authenticated inventory, calendar, bookings, guests and logs |
| POST /api/admin/save | kind and data for a validated resource. Set adding to create a record without replacing one |
| POST /api/admin/bookings | stay, guest and expected total. Creates a confirmed booking |
| POST /api/admin/link | id. Returns a new private token for the guest |
| POST /api/admin/booking | id plus status or revised arrival, departure and optional unit IDs |
| POST /api/admin/read | Authenticated notice ID and optional all flag to mark notices through that ID as read |
| POST /api/admin/reset | Demo sessions only |

### Deployment

| Part | Host | Settings |
| --- | --- | --- |
| Website | Vercel, https://maison-solea.gautamgoklani.com | `vercel.json` |
| API | Cloudflare Worker `maison-solea-api` | `wrangler.jsonc`, entry point `apps/api/src/worker.ts` |
| PostgreSQL | Neon, reached through Hyperdrive | `packages/database/migrations` |

Vercel is connected to the GitHub repository and publishes the website on every push to main. It forwards `/api/*` to the Worker, so the browser sees one address and session cookies stay first-party. Publish API changes with `pnpm run deploy`.

Try the API on this computer first with `pnpm worker`, which runs it in Cloudflare's own runtime on port 4176 with the local database. Run `pnpm vite` beside it for the website.

To set it up again from nothing:

1. Create an empty PostgreSQL 15 or newer database. Copy its **direct** connection string, not a pooled one, because Hyperdrive does the pooling.
2. Create `.env.production` with `DATABASE_URL`, `ADMIN_EMAIL`, a new `ADMIN_PASSWORD` of at least 16 characters and a long random `PROXY_KEY`. Git ignores this file.
3. Run `pnpm db:production`. It creates the tables, the administrator and the sample hotel, and prints the database host it used. Run it again after adding a migration.
4. Run `pnpm wrangler login`, then `pnpm wrangler hyperdrive create maison-solea --caching-disabled --connection-string="<connection string>"`. Caching must stay off, or guests could see rooms that are already taken. Put the printed id in `wrangler.jsonc`.
5. Run `pnpm run deploy --var PROXY_KEY:<key>`. Later deployments keep the value.
6. Import the repository in Vercel, add the same `PROXY_KEY` as a Config environment variable, and add the domain. If the domain or Worker address changes, update `ORIGIN` in `wrangler.jsonc`, `vercel.json` and `sitemap.xml`.

`PROXY_KEY` proves that a request came through Vercel, so the API can trust the visitor address Vercel supplies. It is kept out of Git because the repository is public.

After deploying, open `/api/health` and make a test booking in a demo. Check CPU time in the Cloudflare dashboard under the Worker's metrics. An open host desk asks for updates every 30 seconds, which keeps a database that sleeps when idle awake.

Guests are sent no emails, so a mail provider is needed for real bookings. Add Turnstile to the enquiry and account forms, and review accessibility, image rights and the sample policies before accepting real data. The verification workflow runs builds, Vitest and Chrome checks against a disposable PostgreSQL service and does not deploy.

Rate limits count each visitor by the address Vercel forwards, or the one Cloudflare supplies for direct requests, and are shared by endpoint when both are absent.

Workers Free allows 10 ms of CPU per request, not counting time spent waiting for the database. Slow work therefore belongs in PostgreSQL: it hashes passwords and builds the catalogue and host desk responses, and a new demo is written in a few bulk inserts. Run `pnpm cpu` after changing the API. Its figures include local socket handling, so they are a guide rather than a Cloudflare measurement.

 Review accessibility, asset rights and privacy policies before accepting real data. The verification workflow runs builds, Vitest and Chrome checks against a disposable PostgreSQL service. It has no publish or deployment step. Keep .env, demo data, local binaries and test traces out of version control.

Future work includes hosted email delivery, mixed-category itineraries, a media upload pipeline, granular staff roles, calendar sync and larger-scale reporting.



### Staff inbox

The host desk refreshes every 30 seconds while open. Its Inbox displays the latest 100 notifications for the active estate. Open a stay to review or change its status, or review guest messages under Enquiries. Read state is shared by hosts in that estate. Mark all read covers notices through the newest ID on screen, leaving subsequent arrivals unread.

PostgreSQL triggers write notices in the same transaction as new bookings, approval requests, status transitions, reassignment and guest enquiries. Rollbacks remove the corresponding notices. No external messages are sent. Existing bookings predating the migration remain in Reservations without retroactive notices. New demo estates receive sample notices when seeded.

Migrations in packages/database/migrations run in filename order under a transaction lock. Each applied filename is recorded in schema_migrations. Add a new numbered file to change an existing database.
