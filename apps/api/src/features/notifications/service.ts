import type { Tx } from '../../../../../packages/database/index.ts'

export async function markRead(t: Tx, tenant: string, id: string, all: boolean) {
  await t`update notifications set read_at=now()
    where tenant=${tenant} and read_at is null
    and (id=${id}::bigint or (${all} and id<${id}::bigint))`
}
