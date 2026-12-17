create table if not exists users(email text primary key, password text not null);
create table if not exists sessions(hash text primary key, tenant text not null, email text references users, expires timestamptz not null);
create table if not exists limits(key text primary key, hits int not null, expires timestamptz not null);
create table if not exists estates(tenant text primary key,created timestamptz default now());
create table if not exists catalog(
 tenant text references estates on delete cascade, kind text, id text, data jsonb not null,
 updated timestamptz default now(),primary key(tenant,kind,id),
 check (jsonb_typeof(data)='object' and coalesce((data->>'price')::bigint,0)>=0));
create table if not exists units(tenant text references estates on delete cascade,id text,category text not null,kind text generated always as ('categories') stored,active boolean not null default true,primary key(tenant,id),foreign key(tenant,kind,category) references catalog);
create table if not exists guests(tenant text references estates on delete cascade,id text,data jsonb not null,primary key(tenant,id));
create table if not exists bookings(
 tenant text references estates on delete cascade,id text,guest text not null,token text unique,
 status text not null check(status in ('pending','confirmed','checked in','checked out','cancelled','expired','no-show','rejected')),
 stay jsonb not null,quote jsonb not null, units text[] not null, created timestamptz default now(),primary key(tenant,id),
 foreign key(tenant,guest) references guests,check((stay->>'arrival')::date<(stay->>'departure')::date));
create index if not exists bookings_status on bookings(tenant,status,created);
create table if not exists occupancy(tenant text,unit text,night date,booking text,block text,primary key(tenant,unit,night),
 foreign key(tenant,unit) references units,foreign key(tenant,booking) references bookings on delete cascade,check(num_nonnulls(booking,block)=1));
create index if not exists occupied_dates on occupancy(tenant,night);
create table if not exists events(tenant text references estates on delete cascade,action text not null,created timestamptz default now());
do $$ begin
 if exists(select 1 from pg_constraint where conname='occupancy_tenant_unit_fkey' and confdeltype!='c') then
 alter table occupancy drop constraint occupancy_tenant_unit_fkey;
 alter table occupancy add constraint occupancy_tenant_unit_fkey foreign key(tenant,unit) references units on delete cascade;
 end if;
end $$;
