import type { Tx } from '../../../../../packages/database/index.ts'
import type { Stay, Reservation } from '../../../../../packages/shared/index.ts'
export async function inventory(t: Tx, k: string, s: Stay, except = '') {
  return t<
    { id: string; category: string }[]
  >`select id,category from units u where tenant=${k} and active and not exists(select 1 from occupancy o where o.tenant=u.tenant and o.unit=u.id and night>=${s.arrival} and night<${s.departure} and o.booking is distinct from ${except}) order by id`
}
export async function allocate(
  t: Tx,
  k: string,
  units: string[],
  s: Pick<Stay, 'arrival' | 'departure'>,
  booking: string | null,
  block: string | null,
) {
  for (const id of units)
    await t`insert into occupancy select ${k},${id},${s.arrival}::date+i,${booking},${block} from generate_series(0,${s.departure}::date-${s.arrival}::date-1)i`
}
export async function list(t: Tx, k: string, id: string | null = null) {
  return t<
    Reservation[]
  >`select b.id,b.status,b.stay,b.quote,b.units,b.created,g.data guest from bookings b join guests g on g.tenant=b.tenant and g.id=b.guest where b.tenant=${k} and (${id}::text is null or b.id=${id}) order by b.created desc`
}
export async function log(t: Tx, k: string, action: string) {
  await t`insert into events(tenant,action) values(${k},${action})`
}
