-- =====================================================================
-- AgendaFlow · 15 · Facturación segura (10 capas: PCI SAQ A, idempotencia,
--                   verificación cruzada, auditoría inmutable)
-- =====================================================================

-- 1) Extender planes con stripe_price_id opcional
alter table public.planes
  add column if not exists stripe_price_id text;

-- 2) Extender suscripciones: SOLO tokens opacos y metadatos seguros (0 datos de tarjeta)
alter table public.suscripciones
  add column if not exists provider text not null default 'manual'
    check (provider in ('manual', 'stripe', 'onvo')),
  add column if not exists provider_customer_id text,
  add column if not exists provider_subscription_id text,
  add column if not exists card_brand text,
  add column if not exists card_last4 char(4),
  add column if not exists cancel_at_period_end boolean not null default false;

create unique index if not exists suscripciones_provider_sub_uidx
  on public.suscripciones (provider, provider_subscription_id)
  where provider_subscription_id is not null;

create unique index if not exists suscripciones_provider_cus_uidx
  on public.suscripciones (provider, provider_customer_id)
  where provider_customer_id is not null;

-- 3) Extender pagos_suscripcion con trazabilidad de webhook e idempotencia
alter table public.pagos_suscripcion
  add column if not exists provider text not null default 'manual'
    check (provider in ('manual', 'stripe', 'onvo')),
  add column if not exists provider_event_id text,
  add column if not exists provider_payment_intent_id text,
  add column if not exists moneda char(3) not null default 'CRC';

create unique index if not exists pagos_provider_event_uidx
  on public.pagos_suscripcion (provider, provider_event_id)
  where provider_event_id is not null;

-- 4) Tabla interna de idempotencia de webhooks (schema private, no expuesto)
create table if not exists private.webhook_events (
  id           uuid primary key default gen_random_uuid(),
  provider     text not null,
  event_id     text not null,
  event_type   text not null,
  negocio_id   uuid,
  processed_at timestamptz not null default now(),
  unique (provider, event_id)
);
revoke all on table private.webhook_events from public, anon, authenticated;

-- 5) Bitácora de auditoría INMUTABLE (append-only)
create table if not exists public.billing_audit_log (
  id         uuid primary key default gen_random_uuid(),
  negocio_id uuid references public.negocios (id) on delete set null,
  actor_id   uuid references auth.users (id) on delete set null,
  provider   text not null,
  action     text not null,
  event_id   text,
  ip_address text,
  metadata   jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists billing_audit_negocio_idx on public.billing_audit_log (negocio_id, created_at desc);
create index if not exists billing_audit_created_idx on public.billing_audit_log (created_at desc);
create index if not exists billing_audit_actor_idx   on public.billing_audit_log (actor_id);

alter table public.billing_audit_log enable row level security;
revoke all on table public.billing_audit_log from anon, authenticated;
grant select on public.billing_audit_log to authenticated;

drop policy if exists billing_audit_select on public.billing_audit_log;
create policy billing_audit_select on public.billing_audit_log
  for select to authenticated
  using (
    (select private.es_super_admin())
    or negocio_id in (select private.mis_negocios_admin())
  );

create or replace function private.bloquear_mutacion_auditoria()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'AUDIT_LOG_INMUTABLE' using errcode = '42501';
end;
$$;
revoke all on function private.bloquear_mutacion_auditoria() from public;

drop trigger if exists trg_billing_audit_inmutable on public.billing_audit_log;
create trigger trg_billing_audit_inmutable
  before update or delete on public.billing_audit_log
  for each row execute function private.bloquear_mutacion_auditoria();

-- 6) RPCs atómicas EXCLUSIVAS para service_role (backend NestJS)

create or replace function public.billing_registrar_auditoria(
  p_negocio_id uuid,
  p_actor_id   uuid,
  p_provider   text,
  p_action     text,
  p_event_id   text default null,
  p_ip         text default null,
  p_metadata   jsonb default '{}'::jsonb
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  insert into public.billing_audit_log
    (negocio_id, actor_id, provider, action, event_id, ip_address, metadata)
  values
    (p_negocio_id, p_actor_id, p_provider, p_action, p_event_id, p_ip, coalesce(p_metadata, '{}'::jsonb));
end;
$$;

create or replace function public.billing_procesar_pago_webhook(
  p_provider          text,
  p_event_id          text,
  p_event_type        text,
  p_negocio_id        uuid,
  p_plan_id           uuid,
  p_monto             numeric,
  p_moneda            char(3),
  p_periodo_desde     timestamptz,
  p_periodo_hasta     timestamptz,
  p_customer_id       text,
  p_subscription_id   text,
  p_payment_intent_id text,
  p_card_brand        text default null,
  p_card_last4        text default null,
  p_ip                text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event_row uuid;
  v_sus       public.suscripciones;
  v_plan      public.planes;
begin
  -- Capa 3 & 8: idempotencia atómica
  insert into private.webhook_events (provider, event_id, event_type, negocio_id)
  values (p_provider, p_event_id, p_event_type, p_negocio_id)
  on conflict (provider, event_id) do nothing
  returning id into v_event_row;

  if v_event_row is null then
    return jsonb_build_object('duplicate', true);
  end if;

  -- Capa 8: bloqueo pesimista FOR UPDATE
  select * into v_sus
  from public.suscripciones
  where negocio_id = p_negocio_id
  for update;

  if not found then
    raise exception 'SUSCRIPCION_NO_ENCONTRADA' using errcode = 'P0001';
  end if;

  -- Capa 7: verificación cruzada de monto y moneda contra public.planes
  select * into v_plan
  from public.planes
  where id = p_plan_id;

  if not found then
    raise exception 'PLAN_NO_ENCONTRADO' using errcode = 'P0001';
  end if;

  if abs(p_monto - v_plan.precio) > 0.01 or upper(trim(p_moneda)) <> upper(trim(v_plan.moneda)) then
    insert into public.billing_audit_log
      (negocio_id, provider, action, event_id, ip_address, metadata)
    values
      (
        p_negocio_id, p_provider, 'payment_amount_mismatch', p_event_id, p_ip,
        jsonb_build_object(
          'expected_amount', v_plan.precio,
          'received_amount', p_monto,
          'expected_currency', trim(v_plan.moneda),
          'received_currency', trim(p_moneda)
        )
      );
    raise exception 'MONTO_NO_COINCIDE' using errcode = 'P0001';
  end if;

  insert into public.pagos_suscripcion (
    suscripcion_id, plan_id, monto, moneda, metodo, referencia,
    periodo_desde, periodo_hasta,
    provider, provider_event_id, provider_payment_intent_id
  ) values (
    v_sus.id, v_plan.id, p_monto, upper(trim(p_moneda)), 'tarjeta',
    coalesce(p_payment_intent_id, p_event_id),
    p_periodo_desde, p_periodo_hasta,
    p_provider, p_event_id, p_payment_intent_id
  );

  update public.suscripciones
  set plan_id = v_plan.id,
      estado = 'activa',
      fecha_fin = p_periodo_hasta,
      provider = p_provider,
      provider_customer_id = coalesce(p_customer_id, provider_customer_id),
      provider_subscription_id = coalesce(p_subscription_id, provider_subscription_id),
      card_brand = coalesce(p_card_brand, card_brand),
      card_last4 = coalesce(left(p_card_last4, 4), card_last4),
      cancel_at_period_end = false
  where id = v_sus.id;

  insert into public.billing_audit_log
    (negocio_id, provider, action, event_id, ip_address, metadata)
  values
    (
      p_negocio_id, p_provider, 'payment_succeeded', p_event_id, p_ip,
      jsonb_build_object(
        'event_type', p_event_type,
        'plan', v_plan.codigo,
        'monto', p_monto,
        'moneda', upper(trim(p_moneda)),
        'periodo_hasta', p_periodo_hasta,
        'card_last4', left(p_card_last4, 4)
      )
    );

  return jsonb_build_object(
    'duplicate', false,
    'estado', 'activa',
    'fecha_fin', p_periodo_hasta
  );
end;
$$;

create or replace function public.billing_procesar_estado_webhook(
  p_provider             text,
  p_event_id             text,
  p_event_type           text,
  p_subscription_id      text,
  p_customer_id          text,
  p_nuevo_estado         public.estado_suscripcion default null,
  p_cancel_at_period_end boolean default null,
  p_motivo               text default null,
  p_ip                   text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event_row uuid;
  v_sus       public.suscripciones;
begin
  insert into private.webhook_events (provider, event_id, event_type)
  values (p_provider, p_event_id, p_event_type)
  on conflict (provider, event_id) do nothing
  returning id into v_event_row;

  if v_event_row is null then
    return jsonb_build_object('duplicate', true);
  end if;

  select * into v_sus
  from public.suscripciones
  where provider = p_provider
    and (
      (p_subscription_id is not null and provider_subscription_id = p_subscription_id)
      or (p_customer_id is not null and provider_customer_id = p_customer_id)
    )
  order by (provider_subscription_id = p_subscription_id) desc nulls last
  limit 1
  for update;

  if not found then
    insert into public.billing_audit_log
      (negocio_id, provider, action, event_id, ip_address, metadata)
    values
      (
        null, p_provider, 'webhook_unmatched_subscription', p_event_id, p_ip,
        jsonb_build_object('event_type', p_event_type, 'motivo', p_motivo)
      );
    return jsonb_build_object('duplicate', false, 'updated', false);
  end if;

  update private.webhook_events set negocio_id = v_sus.negocio_id where id = v_event_row;

  update public.suscripciones
  set estado = coalesce(p_nuevo_estado, estado),
      cancel_at_period_end = coalesce(p_cancel_at_period_end, cancel_at_period_end),
      notas = coalesce(left(p_motivo, 300), notas)
  where id = v_sus.id;

  insert into public.billing_audit_log
    (negocio_id, provider, action, event_id, ip_address, metadata)
  values
    (
      v_sus.negocio_id, p_provider, p_event_type, p_event_id, p_ip,
      jsonb_build_object(
        'nuevo_estado', p_nuevo_estado,
        'cancel_at_period_end', p_cancel_at_period_end,
        'motivo', p_motivo
      )
    );

  return jsonb_build_object(
    'duplicate', false,
    'updated', true,
    'negocio_id', v_sus.negocio_id
  );
end;
$$;

revoke all on function
  public.billing_registrar_auditoria(uuid, uuid, text, text, text, text, jsonb),
  public.billing_procesar_pago_webhook(text, text, text, uuid, uuid, numeric, char, timestamptz, timestamptz, text, text, text, text, text, text),
  public.billing_procesar_estado_webhook(text, text, text, text, text, public.estado_suscripcion, boolean, text, text)
from public, anon, authenticated;

grant execute on function
  public.billing_registrar_auditoria(uuid, uuid, text, text, text, text, jsonb),
  public.billing_procesar_pago_webhook(text, text, text, uuid, uuid, numeric, char, timestamptz, timestamptz, text, text, text, text, text, text),
  public.billing_procesar_estado_webhook(text, text, text, text, text, public.estado_suscripcion, boolean, text, text)
to service_role;
