-- Target Postgres schema for when the JSON mock store (lib/store.ts) moves to Supabase.
-- Sign-in will use Supabase Auth phone OTP, so users live in auth.users.

create table carriers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  business_name text not null,
  contact_name text not null,
  home_base text not null default '',
  lanes text[] not null default '{}',
  vehicles jsonb not null default '[]',   -- [{registration, type, capacityKg}]
  documents jsonb not null default '[]',  -- [{kind, number, expiresOn}]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create type parcel_status as enum ('received','loaded','at_border','cleared','out_for_delivery','delivered');

create table parcels (
  id uuid primary key default gen_random_uuid(),
  carrier_id uuid not null references carriers(user_id),
  tracking_code text not null unique,
  sender_name text not null,
  sender_phone text not null,
  recipient_name text not null,
  recipient_phone text not null,
  recipient_city text not null,
  recipient_address text not null default '',
  description text not null,
  pieces int not null check (pieces between 1 and 500),
  weight_kg numeric(8,1),
  declared_value_cents bigint not null check (declared_value_cents >= 0),
  declared_currency text not null check (declared_currency in ('USD','ZAR','ZWG')),
  fee_cents bigint not null check (fee_cents >= 0),
  fee_currency text not null check (fee_currency in ('USD','ZAR','ZWG')),
  payment text not null check (payment in ('paid','collect')),
  status parcel_status not null default 'received',
  created_at timestamptz not null default now()
);
create index on parcels (carrier_id, created_at desc);

create table parcel_events (
  id bigint generated always as identity primary key,
  parcel_id uuid not null references parcels(id) on delete cascade,
  status parcel_status not null,
  note text,
  at timestamptz not null default now()
);

alter table carriers enable row level security;
alter table parcels enable row level security;
alter table parcel_events enable row level security;
create policy "own profile" on carriers for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own parcels" on parcels for all using (carrier_id = auth.uid()) with check (carrier_id = auth.uid());
create policy "own parcel events" on parcel_events for all
  using (exists (select 1 from parcels p where p.id = parcel_id and p.carrier_id = auth.uid()));
-- Public tracking goes through a server route using the service role and returns only safe fields.
