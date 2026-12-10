begin;

create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$'),
  custom_domain text unique,
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.stores (name, slug)
values ('Velora', 'velora')
on conflict (slug) do nothing;

create or replace function public.default_store_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.stores where slug = 'velora' and status = 'active';
$$;

create table if not exists public.store_memberships (
  store_id uuid not null references public.stores(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (store_id, user_id)
);

insert into public.store_memberships (store_id, user_id, role)
select public.default_store_id(), id, 'owner'
from public.profiles
where role = 'admin'
on conflict (store_id, user_id) do nothing;

create or replace function public.is_store_member(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() or exists (
    select 1
    from public.store_memberships m
    where m.store_id = p_store_id
      and m.user_id = auth.uid()
  );
$$;

create or replace function public.can_manage_store(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() or exists (
    select 1
    from public.store_memberships m
    where m.store_id = p_store_id
      and m.user_id = auth.uid()
      and m.role in ('owner', 'admin')
  );
$$;

create or replace function public.admin_create_store(
  p_name text,
  p_slug text,
  p_owner_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_store_id uuid;
begin
  if not public.is_admin() then
    raise exception 'ADMIN_REQUIRED';
  end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 120
     or p_slug is null
     or p_slug !~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$'
     or p_owner_id is null then
    raise exception 'INVALID_STORE';
  end if;

  insert into public.stores (name, slug)
  values (trim(p_name), p_slug)
  returning id into v_store_id;

  insert into public.store_memberships (store_id, user_id, role)
  values (v_store_id, p_owner_id, 'owner');
  return v_store_id;
end;
$$;

revoke all on function public.admin_create_store(text, text, uuid) from public, anon;
grant execute on function public.admin_create_store(text, text, uuid) to authenticated;

alter table public.orders add column if not exists store_id uuid;
update public.orders
set store_id = public.default_store_id()
where store_id is null;
alter table public.orders alter column store_id set default public.default_store_id();
alter table public.orders alter column store_id set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.orders'::regclass
      and conname = 'orders_store_id_fkey'
  ) then
    alter table public.orders
      add constraint orders_store_id_fkey
      foreign key (store_id) references public.stores(id) on delete restrict;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.orders'::regclass
      and conname = 'orders_store_id_id_key'
  ) then
    alter table public.orders add constraint orders_store_id_id_key unique (store_id, id);
  end if;
end;
$$;

create index if not exists orders_store_created_idx
  on public.orders (store_id, created_at desc);

create table if not exists public.delivery_providers (
  code text primary key check (code ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
  platform text not null check (platform in ('ecotrack', 'other')),
  display_name text not null check (length(trim(display_name)) between 1 and 120),
  verified boolean not null default false,
  capabilities jsonb not null default '{}'::jsonb
    check (jsonb_typeof(capabilities) = 'object'),
  created_at timestamptz not null default now()
);

insert into public.delivery_providers (code, platform, display_name, verified)
values (
  'ecotrack-generic',
  'ecotrack',
  'Ecotrack-powered courier (API unverified)',
  false
)
on conflict (code) do nothing;

create table if not exists public.merchant_delivery_integrations (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  provider_code text not null references public.delivery_providers(code) on delete restrict,
  courier_code text not null check (length(trim(courier_code)) between 1 and 80),
  display_name text not null check (length(trim(display_name)) between 1 and 120),
  base_url text not null,
  enabled boolean not null default false,
  connection_status text not null default 'unverified'
    check (connection_status in ('unverified', 'connected', 'disconnected', 'error')),
  last_tested_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint delivery_integrations_store_id_id_key unique (store_id, id)
);

create index if not exists delivery_integrations_store_idx
  on public.merchant_delivery_integrations (store_id, created_at desc);

create table if not exists public.delivery_integration_secrets (
  integration_id uuid primary key
    references public.merchant_delivery_integrations(id) on delete cascade,
  encrypted_credentials bytea not null,
  nonce bytea not null check (octet_length(nonce) = 12),
  auth_tag bytea not null check (octet_length(auth_tag) = 16),
  key_version integer not null check (key_version > 0),
  updated_at timestamptz not null default now()
);

create or replace function public.save_merchant_delivery_integration(
  p_integration_id uuid,
  p_create boolean,
  p_store_id uuid,
  p_provider_code text,
  p_courier_code text,
  p_display_name text,
  p_base_url text,
  p_created_by uuid,
  p_encrypted_credentials_base64 text default null,
  p_nonce_base64 text default null,
  p_auth_tag_base64 text default null,
  p_key_version integer default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_integration_id uuid;
begin
  if p_create then
    insert into public.merchant_delivery_integrations (
      id,
      store_id,
      provider_code,
      courier_code,
      display_name,
      base_url,
      enabled,
      connection_status,
      created_by
    )
    values (
      coalesce(p_integration_id, gen_random_uuid()),
      p_store_id,
      p_provider_code,
      p_courier_code,
      p_display_name,
      p_base_url,
      false,
      'unverified',
      p_created_by
    )
    returning id into v_integration_id;
  else
    update public.merchant_delivery_integrations
    set provider_code = p_provider_code,
        courier_code = p_courier_code,
        display_name = p_display_name,
        base_url = p_base_url,
        enabled = false,
        connection_status = 'unverified',
        last_tested_at = null,
        updated_at = now()
    where id = p_integration_id
      and store_id = p_store_id
    returning id into v_integration_id;
    if v_integration_id is null then
      raise exception 'DELIVERY_INTEGRATION_NOT_FOUND';
    end if;
  end if;

  if p_encrypted_credentials_base64 is not null
     or p_nonce_base64 is not null
     or p_auth_tag_base64 is not null
     or p_key_version is not null then
    if p_encrypted_credentials_base64 is null
       or p_nonce_base64 is null
       or p_auth_tag_base64 is null
       or p_key_version is null then
      raise exception 'INCOMPLETE_ENCRYPTED_CREDENTIALS';
    end if;

    insert into public.delivery_integration_secrets (
      integration_id,
      encrypted_credentials,
      nonce,
      auth_tag,
      key_version,
      updated_at
    )
    values (
      v_integration_id,
      decode(p_encrypted_credentials_base64, 'base64'),
      decode(p_nonce_base64, 'base64'),
      decode(p_auth_tag_base64, 'base64'),
      p_key_version,
      now()
    )
    on conflict (integration_id) do update
      set encrypted_credentials = excluded.encrypted_credentials,
          nonce = excluded.nonce,
          auth_tag = excluded.auth_tag,
          key_version = excluded.key_version,
          updated_at = excluded.updated_at;
  end if;

  return v_integration_id;
end;
$$;

revoke all on function public.save_merchant_delivery_integration(
  uuid, boolean, uuid, text, text, text, text, uuid, text, text, text, integer
) from public, anon, authenticated;
grant execute on function public.save_merchant_delivery_integration(
  uuid, boolean, uuid, text, text, text, text, uuid, text, text, text, integer
) to service_role;

create or replace function public.disconnect_merchant_delivery_integration(
  p_store_id uuid,
  p_integration_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_integration_id uuid;
begin
  update public.merchant_delivery_integrations
  set enabled = false,
      connection_status = 'disconnected',
      updated_at = now()
  where store_id = p_store_id
    and id = p_integration_id
  returning id into v_integration_id;

  if v_integration_id is null then
    return false;
  end if;

  delete from public.delivery_integration_secrets
  where integration_id = v_integration_id;
  return true;
end;
$$;

revoke all on function public.disconnect_merchant_delivery_integration(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.disconnect_merchant_delivery_integration(uuid, uuid)
  to service_role;

create table if not exists public.delivery_shipments (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  order_id uuid not null,
  integration_id uuid not null,
  external_shipment_id text,
  tracking_number text,
  status text not null default 'pending'
    check (status in (
      'pending', 'created', 'awaiting_pickup', 'picked_up', 'in_transit',
      'out_for_delivery', 'delivered', 'returned', 'cancelled', 'failed', 'unknown'
    )),
  delivery_type text not null check (delivery_type in ('home', 'stopdesk')),
  idempotency_key uuid not null default gen_random_uuid() unique,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint delivery_shipments_store_id_id_key unique (store_id, id),
  constraint delivery_shipments_order_store_fkey
    foreign key (store_id, order_id)
    references public.orders(store_id, id) on delete cascade,
  constraint delivery_shipments_integration_store_fkey
    foreign key (store_id, integration_id)
    references public.merchant_delivery_integrations(store_id, id) on delete restrict
);

create unique index if not exists delivery_shipments_one_active_per_order_idx
  on public.delivery_shipments (store_id, order_id)
  where status not in ('failed', 'cancelled');
create unique index if not exists delivery_shipments_external_id_idx
  on public.delivery_shipments (integration_id, external_shipment_id)
  where external_shipment_id is not null;
create index if not exists delivery_shipments_store_status_idx
  on public.delivery_shipments (store_id, status, updated_at desc);

create table if not exists public.delivery_shipment_events (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  shipment_id uuid not null,
  status text not null
    check (status in (
      'pending', 'created', 'awaiting_pickup', 'picked_up', 'in_transit',
      'out_for_delivery', 'delivered', 'returned', 'cancelled', 'failed', 'unknown'
    )),
  occurred_at timestamptz not null default now(),
  detail text,
  constraint delivery_shipment_events_store_shipment_fkey
    foreign key (store_id, shipment_id)
    references public.delivery_shipments(store_id, id) on delete cascade
);

create index if not exists delivery_shipment_events_shipment_idx
  on public.delivery_shipment_events (shipment_id, occurred_at desc);

alter table public.stores enable row level security;
alter table public.store_memberships enable row level security;
alter table public.delivery_providers enable row level security;
alter table public.merchant_delivery_integrations enable row level security;
alter table public.delivery_integration_secrets enable row level security;
alter table public.delivery_shipments enable row level security;
alter table public.delivery_shipment_events enable row level security;

drop policy if exists "store members read stores" on public.stores;
create policy "store members read stores"
  on public.stores for select
  using (public.is_store_member(id));
drop policy if exists "platform admins manage stores" on public.stores;
create policy "platform admins manage stores"
  on public.stores for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "members read memberships" on public.store_memberships;
create policy "members read memberships"
  on public.store_memberships for select
  using (user_id = auth.uid() or public.can_manage_store(store_id));
drop policy if exists "platform admins manage memberships" on public.store_memberships;
create policy "platform admins manage memberships"
  on public.store_memberships for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "read verified delivery providers" on public.delivery_providers;
create policy "read verified delivery providers"
  on public.delivery_providers for select
  using (verified or public.is_admin());
drop policy if exists "platform admins manage delivery providers" on public.delivery_providers;
create policy "platform admins manage delivery providers"
  on public.delivery_providers for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "store members read delivery integrations" on public.merchant_delivery_integrations;
create policy "store members read delivery integrations"
  on public.merchant_delivery_integrations for select
  using (public.can_manage_store(store_id));

drop policy if exists "store members read delivery shipments" on public.delivery_shipments;
create policy "store members read delivery shipments"
  on public.delivery_shipments for select
  using (public.is_store_member(store_id));

drop policy if exists "store members read shipment events" on public.delivery_shipment_events;
create policy "store members read shipment events"
  on public.delivery_shipment_events for select
  using (public.is_store_member(store_id));

drop policy if exists "store members read store orders" on public.orders;
create policy "store members read store orders"
  on public.orders for select
  using (public.is_store_member(store_id));
drop policy if exists "store admins update store orders" on public.orders;
create policy "store admins update store orders"
  on public.orders for update
  using (public.can_manage_store(store_id))
  with check (public.can_manage_store(store_id));
drop policy if exists "store admins delete store orders" on public.orders;
create policy "store admins delete store orders"
  on public.orders for delete
  using (public.can_manage_store(store_id));

revoke all on public.delivery_integration_secrets from public, anon, authenticated;
grant select, insert, update, delete on public.delivery_integration_secrets to service_role;
grant select, insert, update, delete on public.merchant_delivery_integrations,
  public.delivery_shipments, public.delivery_shipment_events to service_role;
revoke insert, update, delete on public.merchant_delivery_integrations from public, anon, authenticated;
revoke insert, update, delete on public.delivery_shipments from public, anon, authenticated;
revoke insert, update, delete on public.delivery_shipment_events from public, anon, authenticated;
grant select on public.stores, public.store_memberships, public.delivery_providers,
  public.merchant_delivery_integrations, public.delivery_shipments,
  public.delivery_shipment_events to authenticated;

commit;
