import { z } from 'zod'
import type { Tx } from '../../../../../packages/database/index.ts'
import { guest, enquiry, nights, today } from '../../../../../packages/shared/index.ts'
import { allocate, log } from '../bookings/repository.ts'
import { fail } from '../bookings/service.ts'
const text = z.string().trim().min(1).max(900)
const id = z.string().regex(/^[a-z0-9-]{1,64}$/, 'Use lowercase letters, numbers and hyphens only.')
const price = z.int().positive().max(100000000)
const image = z.int().min(0).max(24)
const simple = z.object({ id, name: text, description: text, active: z.boolean() })
const item = simple.extend({ price, image })
const range = z.object({ id, arrival: z.iso.date(), departure: z.iso.date(), active: z.boolean() })
const schemas = {
  rooms: z.object({ id, category: id, active: z.boolean() }),
  categories: item.extend({
    kind: text,
    size: z.int().positive(),
    bed: text,
    capacity: z.int().min(1).max(24),
    amenities: z.array(text),
    images: z.array(image).min(1),
  }),
  rates: range.extend({ category: id, price }),
  blocks: range.extend({ unit: id }),
  reviews: simple,
  experiences: item.extend({ type: z.enum(['experience', 'addon']).default('experience') }),
  coupons: item.extend({
    price: z.int().min(1).max(90),
    minNights: z.int().min(1).max(60).default(1),
  }),
  settings: z.object({
    id: z.literal('hotel'),
    name: text,
    email: z.email(),
    price: z.int().min(0).max(50),
    active: z.literal(true),
  }),
  enquiries: enquiry.extend({ id, active: z.boolean() }),
  guests: guest.extend({ id: z.string() }),
}
export async function save(t: Tx, k: string, kind: keyof typeof schemas, raw: unknown) {
  const row = schemas[kind].parse(raw)
  const { id } = row
  if (
    'arrival' in row &&
    row.active &&
    (row.arrival >= row.departure || nights(row.arrival, row.departure) > 730)
  )
    fail('The end date must be after the start date, and at most two years later.')
  if ('unit' in row) {
    await t`delete from occupancy where tenant=${k} and block=${id}`
    if (row.active) await allocate(t, k, [row.unit], row, null, id)
  }
  if (kind === 'rates' && 'active' in row && row.active) {
    const rate = schemas.rates.parse(row)
    const overlaps =
      await t`select id from catalog where tenant=${k} and kind='rates' and id!=${id} and data->>'category'=${rate.category} and data->>'active'='true' and data->>'arrival'<${rate.departure} and data->>'departure'>${rate.arrival}`
    if (overlaps.length) fail('Another seasonal rate already covers some of these dates.')
  }
  if (kind === 'rooms' && 'category' in row) {
    if (
      (await t`select unit from occupancy where tenant=${k} and unit=${id} and night>=${today()}`).length
    )
      fail('This room has upcoming reservations or maintenance.')
    await t`insert into units(tenant,id,category,active) values(${k},${id},${row.category},${row.active}) on conflict(tenant,id) do update set category=excluded.category,active=excluded.active`
  } else if (kind === 'guests') {
    await t`update guests set data=${JSON.stringify(guest.parse(row))}::jsonb where tenant=${k} and id=${id}`
  } else
    await t`insert into catalog(tenant,kind,id,data) values(${k},${kind},${id},${JSON.stringify(row)}::jsonb) on conflict(tenant,kind,id) do update set data=excluded.data,updated=now()`
  await log(t, k, 'Saved ' + kind + ' ' + id)
}
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 48)
    .replace(/^-|-$/g, '') || 'item'
/** Adds a record without ever replacing one. Room numbers and offer codes are typed, other IDs are made here. */
export async function create(t: Tx, k: string, kind: keyof typeof schemas, raw: unknown) {
  if (['settings', 'guests', 'enquiries'].includes(kind)) fail('These records cannot be added here.')
  const data = z.record(z.string(), z.unknown()).parse(raw)
  const taken = async (id: string) =>
    kind === 'rooms'
      ? (await t`select id from units where tenant=${k} and id=${id}`).length > 0
      : (await t`select id from catalog where tenant=${k} and kind=${kind} and id=${id}`).length > 0
  let id = String(data.id ?? '')
    .trim()
    .toLowerCase()
  if (kind === 'rooms' || kind === 'coupons') {
    if (id && (await taken(id)))
      fail(
        kind === 'rooms'
          ? 'Room ' + id + ' already exists.'
          : 'The code ' + id.toUpperCase() + ' is already used.',
      )
  } else {
    const base = slug(String(data.name ?? [data.unit ?? data.category, data.arrival].join('-')))
    id = base
    for (let n = 2; await taken(id); n++) id = base + '-' + n
  }
  await save(t, k, kind, { ...data, id })
}
/** Everything the host desk shows, as JSON text. PostgreSQL builds it, so the API spends no time on each row. */
export async function dashboard(t: Tx, k: string, email: string) {
  const [row] = await t`
    select (coalesce((
      select jsonb_object_agg(kind,items) from (
        select kind,jsonb_agg(data order by updated desc) items from catalog where tenant=${k} group by kind) c
    ),'{}') || jsonb_build_object(
      'demo',${k !== 'main'}::boolean,
      'email',${email}::text,
      'bookings',(select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'status',b.status,'stay',b.stay,'quote',b.quote||jsonb_build_object('room',jsonb_build_object('name',b.quote->'room'->'name')),'units',b.units,'created',b.created,'guest',g.data) order by b.created desc),'[]')
        from bookings b join guests g on g.tenant=b.tenant and g.id=b.guest where b.tenant=${k}),
      'rooms',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'category',category,'active',active) order by id),'[]') from units where tenant=${k}),
      'guests',(select coalesce(jsonb_agg(data||jsonb_build_object('id',id)),'[]') from guests where tenant=${k}),
      'calendar',(select coalesce(jsonb_agg(jsonb_build_object('night',night,'unit',unit,'booking',booking,'block',block)),'[]') from occupancy where tenant=${k}),
      'logs',(select coalesce(jsonb_agg(to_jsonb(e)),'[]') from (select action,created from events where tenant=${k} order by created desc limit 200) e),
      'inbox',jsonb_build_object(
        'unread',(select count(*) from notifications where tenant=${k} and read_at is null),
        'items',(select coalesce(jsonb_agg(to_jsonb(n)),'[]') from (
          select id::text,source,reference,subject,created,read_at is null as unread from notifications
          where tenant=${k} order by notifications.id desc limit 100) n))
    ))::text as body`
  return row.body as string
}
