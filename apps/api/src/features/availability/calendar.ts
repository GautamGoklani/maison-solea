import type { Tx } from '../../../../../packages/database/index.ts'
import { z } from 'zod'
export const calendarInput = z.object({ category: z.string().min(1).max(64), start: z.iso.date() })
export async function calendar(t: Tx, k: string, { category, start }: z.infer<typeof calendarInput>) {
  const rows = await t`
 with days as (select ${start}::date+i as night from generate_series(0,30)i)
 select d.night::text as date,count(u.id) filter(where o.unit is null)::integer as available
 from days d left join units u on u.tenant=${k} and u.category=${category} and u.active
 left join occupancy o on o.tenant=u.tenant and o.unit=u.id and o.night=d.night
 group by d.night order by d.night`
  return Object.fromEntries(rows.map((row) => [row.date, row.available]))
}
