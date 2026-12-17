-- One call instead of three for work that starts every transaction. Each statement in a plpgsql function
-- sees the latest committed data, so holds are checked only after the lock is held.
create or replace function enter_estate(k text) returns void language plpgsql as $$
begin
  perform pg_advisory_xact_lock(hashtext(k));
  with released as (
    update bookings set status='expired'
    where tenant=k and status='pending' and created<now()-interval '15 minutes' returning id
  )
  delete from occupancy where tenant=k and booking in (select id from released);
end $$;
