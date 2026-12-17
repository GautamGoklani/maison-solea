-- Connection poolers such as Cloudflare Hyperdrive do not support advisory locks, so a workspace is
-- locked through its own row. Transactions for the same hotel still run one at a time.
create or replace function enter_estate(k text) returns void language plpgsql as $$
begin
  perform 1 from estates where tenant=k for no key update;
  with released as (
    update bookings set status='expired'
    where tenant=k and status='pending' and created<now()-interval '15 minutes' returning id
  )
  delete from occupancy where tenant=k and booking in (select id from released);
end $$;
