create table accounts (
  tenant text not null references estates on delete cascade,
  id text not null,
  email text not null,
  name text not null,
  password text not null,
  created timestamptz not null default now(),
  primary key (tenant,id),
  unique (tenant,email)
);
create table account_sessions (
  hash text primary key,
  tenant text not null,
  account text not null,
  expires timestamptz not null,
  foreign key (tenant,account) references accounts on delete cascade
);
alter table bookings add column account text;
alter table bookings add constraint bookings_account_fkey foreign key (tenant,account) references accounts;
create index bookings_account on bookings(tenant,account) where account is not null;

-- A booking can have several private links, so a recovered link never breaks the original one.
create table booking_links (
  hash text primary key,
  tenant text not null,
  booking text not null,
  created timestamptz not null default now(),
  foreign key (tenant,booking) references bookings on delete cascade
);
create index booking_links_booking on booking_links(tenant,booking);
insert into booking_links(hash,tenant,booking,created)
select token,tenant,id,created from bookings where token is not null;

update catalog set data=data || jsonb_build_object('type',
  case when id in ('extra-8','extra-9','extra-10','extra-11') then 'addon' else 'experience' end)
where kind='experiences' and not data ? 'type';
update catalog set data=data || jsonb_build_object('minNights', case when id='slow15' then 3 else 1 end)
where kind='coupons' and not data ? 'minNights';
update catalog set data=data || '{"description":"Stay three nights or longer and save 15% on your room."}'
where kind='coupons' and id='slow15'
  and data->>'description'='A seasonal invitation to linger. Available across all six room categories.';
update catalog set data=data || '{"description":"A morning tray for two on your first morning."}'
where kind='experiences' and data->>'description'='A morning tray for two on your first day.';
update catalog set data=(data - 'description') || jsonb_build_object('email',
  case when data->>'description' like '%_@_%._%' then data->>'description' else 'hello@aavara.example' end)
where kind='settings' and not data ? 'email';
