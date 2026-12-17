create table if not exists notifications (
  tenant text not null references estates on delete cascade,
  id bigint generated always as identity,
  source text not null check (source in ('booking', 'enquiry')),
  reference text not null,
  subject text not null,
  created timestamptz not null default now(),
  read_at timestamptz,
  primary key (tenant,id)
);
create index if not exists notifications_recent on notifications(tenant,id desc);
create index if not exists notifications_unread on notifications(tenant,id) where read_at is null;

-- Keep staff notifications atomic with guest actions, including automatic hold expiry.
create or replace function notify_staff() returns trigger language plpgsql as $$
declare
  message text;
begin
  if tg_table_name='catalog' then
    if new.kind='enquiries' then
      insert into notifications(tenant,source,reference,subject)
      values(new.tenant,'enquiry',new.id,'New guest enquiry');
    end if;
    return new;
  end if;
  if tg_op='INSERT' then
    message := case when new.status='pending' then 'Approval requested' else 'New reservation' end;
  elsif old.status is distinct from new.status then
    message := 'Reservation ' || new.status;
  elsif old.stay is distinct from new.stay or old.units is distinct from new.units then
    message := 'Reservation updated';
  else
    return new;
  end if;
  insert into notifications(tenant,source,reference,subject)
  values(new.tenant,'booking',new.id,message);
  return new;
end $$;

create or replace trigger booking_notification after insert or update on bookings
for each row execute function notify_staff();
create or replace trigger enquiry_notification after insert on catalog
for each row execute function notify_staff();
