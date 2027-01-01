-- Njira schema. The app talks to Postgres directly from the server (DATABASE_URL);
-- it does not use Supabase Auth or the public Data API. Row-level security is enabled
-- on every table with no policies, so the Data API (anon/authenticated keys) sees nothing.

create table users (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  created_at timestamptz not null default now()
);

create table otps (
  phone text primary key,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  created_at timestamptz not null default now()
);

create table carriers (
  user_id uuid primary key references users(id) on delete cascade,
  business_name text not null,
  contact_name text not null,
  home_base text not null default '',
  lanes text[] not null default '{}',
  vehicles jsonb not null default '[]',   -- [{registration, type, capacityKg}]
  documents jsonb not null default '[]',  -- [{kind, number, expiresOn}]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table trips (
  id uuid primary key default gen_random_uuid(),
  carrier_id uuid not null references carriers(user_id) on delete cascade,
  reference text not null,
  lane text not null,
  vehicle_registration text not null,
  driver_name text not null,
  departure_date text not null check (departure_date ~ '^\d{4}-\d{2}-\d{2}$'),
  status text not null default 'loading' check (status in ('loading','departed','at_border','cleared','arrived')),
  created_at timestamptz not null default now()
);
create index trips_carrier on trips (carrier_id, departure_date desc);

create table parcels (
  id uuid primary key default gen_random_uuid(),
  carrier_id uuid not null references carriers(user_id) on delete cascade,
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
  declared_cents bigint not null check (declared_cents >= 0),
  declared_currency text not null check (declared_currency in ('USD','ZAR','ZWG')),
  fee_cents bigint not null check (fee_cents >= 0),
  fee_currency text not null check (fee_currency in ('USD','ZAR','ZWG')),
  payment text not null check (payment in ('paid','collect')),
  status text not null default 'received'
    check (status in ('received','loaded','at_border','cleared','out_for_delivery','delivered')),
  events jsonb not null default '[]',     -- [{status, at, note?}]
  trip_id uuid references trips(id) on delete set null,
  delivery_pin text not null default '',
  pod jsonb,                              -- {receivedBy, at, pinVerified, photo, cashCollected}
  created_at timestamptz not null default now()
);
create index parcels_carrier on parcels (carrier_id, created_at desc);
create index parcels_trip on parcels (trip_id);

create table messages (
  id uuid primary key default gen_random_uuid(),
  carrier_id uuid not null references carriers(user_id) on delete cascade,
  parcel_id uuid not null references parcels(id) on delete cascade,
  to_phone text not null,
  kind text not null,
  body text not null,
  template jsonb,
  status text not null default 'queued' check (status in ('queued','sent','delivered','read','failed')),
  provider text,
  provider_message_id text,
  attempts int not null default 0,
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index messages_carrier on messages (carrier_id, created_at desc);
create index messages_queued on messages (created_at) where status = 'queued';
create unique index messages_provider_id on messages (provider_message_id) where provider_message_id is not null;

create table border_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references users(id) on delete cascade,
  post text not null,
  direction text not null check (direction in ('northbound','southbound')),
  wait_hours numeric(5,1) not null check (wait_hours between 0 and 120),
  queue_km numeric(5,1),
  note text not null default '',
  created_at timestamptz not null default now()
);
create index border_reports_recent on border_reports (post, created_at desc);

create table payments (
  id uuid primary key default gen_random_uuid(),
  carrier_id uuid not null references carriers(user_id) on delete cascade,
  parcel_id uuid not null references parcels(id) on delete cascade,
  cents bigint not null check (cents > 0),
  currency text not null check (currency in ('USD','ZAR','ZWG')),
  method text not null,
  reference text not null default '',
  settles_fee boolean not null default false,
  received_at timestamptz not null default now()
);
create index payments_carrier on payments (carrier_id, received_at desc);
create index payments_parcel on payments (parcel_id);

do $$
declare t text;
begin
  foreach t in array array['users','otps','carriers','trips','parcels','messages','border_reports','payments'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
