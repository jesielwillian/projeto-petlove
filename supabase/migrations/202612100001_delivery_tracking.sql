-- Rastreamento GPS seguro do entregador (acesso somente pelo backend com chave secreta).
create table if not exists public.driver_sessions (
  token_hash text primary key,
  driver_email text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table if not exists public.delivery_locations (
  order_id uuid primary key references public.orders(id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy double precision not null default 999 check (accuracy >= 0),
  active boolean not null default true,
  driver_email text not null,
  updated_at timestamptz not null default now()
);
alter table public.driver_sessions enable row level security;
alter table public.delivery_locations enable row level security;
