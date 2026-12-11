begin;

insert into public.delivery_providers (code, platform, display_name, verified, capabilities)
values
  (
    'ecotrack-generic',
    'ecotrack',
    'Ecotrack-powered courier (documentation required)',
    false,
    '{"authenticate":false,"validateConnection":false,"createShipment":false,"cancelShipment":false,"generateLabel":false,"trackShipment":false,"getShipmentStatus":false,"listServices":false}'::jsonb
  ),
  (
    'hhd',
    'other',
    'HHD (documentation required)',
    false,
    '{}'::jsonb
  ),
  (
    'samex',
    'other',
    'SAMEX (documentation required)',
    false,
    '{}'::jsonb
  ),
  (
    'dhd',
    'other',
    'DHD (documentation required)',
    false,
    '{}'::jsonb
  ),
  (
    'custom',
    'other',
    'Other / custom carrier (adapter required)',
    false,
    '{}'::jsonb
  )
on conflict (code) do update
set display_name = excluded.display_name;

alter table public.merchant_delivery_integrations
  add column if not exists default_for_orders boolean not null default false,
  add column if not exists last_synced_at timestamptz;

create unique index if not exists delivery_integrations_one_default_per_store_idx
  on public.merchant_delivery_integrations (store_id)
  where default_for_orders;

alter table public.delivery_shipments
  add column if not exists service_code text,
  add column if not exists label_url text,
  add column if not exists label_format text
    check (label_format is null or label_format in ('pdf', 'png', 'zpl', 'other')),
  add column if not exists attempt_count integer not null default 0
    check (attempt_count >= 0),
  add column if not exists next_retry_at timestamptz,
  add column if not exists last_synced_at timestamptz;

create index if not exists delivery_shipments_retry_idx
  on public.delivery_shipments (next_retry_at)
  where status = 'failed' and next_retry_at is not null;

create or replace function public.set_default_delivery_integration(
  p_store_id uuid,
  p_integration_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.merchant_delivery_integrations i
    join public.delivery_providers p on p.code = i.provider_code
    where i.id = p_integration_id
      and i.store_id = p_store_id
      and i.enabled
      and i.connection_status = 'connected'
      and p.verified
  ) then
    return false;
  end if;

  update public.merchant_delivery_integrations
  set default_for_orders = false,
      updated_at = now()
  where store_id = p_store_id
    and default_for_orders;

  update public.merchant_delivery_integrations
  set default_for_orders = true,
      updated_at = now()
  where store_id = p_store_id
    and id = p_integration_id;
  return true;
end;
$$;

revoke all on function public.set_default_delivery_integration(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.set_default_delivery_integration(uuid, uuid)
  to service_role;

create or replace function public.set_merchant_delivery_integration_enabled(
  p_store_id uuid,
  p_integration_id uuid,
  p_enabled boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_integration_id uuid;
begin
  if p_enabled and not exists (
    select 1
    from public.merchant_delivery_integrations i
    join public.delivery_providers p on p.code = i.provider_code
    where i.id = p_integration_id
      and i.store_id = p_store_id
      and i.connection_status = 'connected'
      and p.verified
  ) then
    return false;
  end if;

  update public.merchant_delivery_integrations
  set enabled = p_enabled,
      default_for_orders = case when p_enabled then default_for_orders else false end,
      updated_at = now()
  where id = p_integration_id
    and store_id = p_store_id
  returning id into v_integration_id;

  return v_integration_id is not null;
end;
$$;

revoke all on function public.set_merchant_delivery_integration_enabled(uuid, uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.set_merchant_delivery_integration_enabled(uuid, uuid, boolean)
  to service_role;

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
      default_for_orders = false,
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

commit;
