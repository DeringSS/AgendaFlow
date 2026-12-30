-- =====================================================================
-- AgendaFlow · 17 · Fase 1: cupos reales, features por plan,
--                   acumulación de días al renovar y gracia de 48 h
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Extender public.planes con tier, ciclo y features JSONB
-- ---------------------------------------------------------------------
alter table public.planes
  add column if not exists tier text
    check (tier in ('basico', 'profesional', 'pro')),
  add column if not exists ciclo text
    check (ciclo in ('mensual', 'anual')),
  add column if not exists features jsonb not null default '{}'::jsonb;

-- Backfill idempotente para los planes existentes
update public.planes
set tier = 'profesional',
    ciclo = case when duracion_dias >= 360 then 'anual' else 'mensual' end,
    features = jsonb_build_object(
      'portal_publico', true,
      'qr_descargable', true,
      'reprogramacion_token', true,
      'login_profesional', true,
      'recordatorios_email', true,
      'reportes_completos', true,
      'lista_espera', true,
      'resenas_verificadas', true,
      'adelantos_onvo', false,
      'multi_sucursal', false,
      'marca_blanca', false
    )
where codigo in ('mensual', 'anual')
  and (tier is null or ciclo is null or features = '{}'::jsonb);

-- ---------------------------------------------------------------------
-- 2) Helpers privados de cupo, features y periodo de gracia (48 h)
-- ---------------------------------------------------------------------
create or replace function private.negocio_max_profesionales(p_negocio uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when s.estado = 'trial' and s.plan_id is null then 7
    else p.max_profesionales
  end
  from public.suscripciones s
  left join public.planes p on p.id = s.plan_id
  where s.negocio_id = p_negocio;
$$;

create or replace function private.negocio_tiene_feature(p_negocio uuid, p_feature text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not private.negocio_operativo(p_negocio) then false
    when s.estado = 'trial' and s.plan_id is null then
      p_feature in (
        'portal_publico',
        'qr_descargable',
        'reprogramacion_token',
        'login_profesional',
        'recordatorios_email',
        'reportes_completos',
        'lista_espera',
        'resenas_verificadas'
      )
    else coalesce((p.features ->> p_feature)::boolean, false)
  end
  from public.suscripciones s
  left join public.planes p on p.id = s.plan_id
  where s.negocio_id = p_negocio;
$$;

-- Actualizar negocio_operativo para otorgar 48 h de gracia tras vencer un plan pago
create or replace function private.negocio_operativo(p_negocio uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.negocios n
    join public.suscripciones s on s.negocio_id = n.id
    where n.id = p_negocio
      and n.activo
      and (
        (s.estado = 'trial'  and s.fecha_fin > now())
        or (s.estado = 'activa' and s.fecha_fin + interval '48 hours' > now())
      )
  );
$$;

-- Actualizar cron para respetar las 48 h de gracia en suscripciones pagas
create or replace function private.marcar_suscripciones_vencidas()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.suscripciones
  set estado = 'vencida'
  where (estado = 'trial'  and fecha_fin <= now())
     or (estado = 'activa' and fecha_fin + interval '48 hours' <= now());

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function
  private.negocio_max_profesionales(uuid),
  private.negocio_tiene_feature(uuid, text),
  private.marcar_suscripciones_vencidas()
from public;

grant execute on function
  private.negocio_max_profesionales(uuid),
  private.negocio_tiene_feature(uuid, text)
to authenticated;

-- ---------------------------------------------------------------------
-- 3) Enforcement real del cupo max_profesionales en BD
-- ---------------------------------------------------------------------
create index if not exists profesionales_negocio_activos_idx
  on public.profesionales (negocio_id)
  where activo;

create or replace function private.validar_limite_profesionales()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limite  integer;
  v_activos integer;
begin
  -- Solo validar si el registro queda activo (y en UPDATE solo cuando pasa de inactivo a activo)
  if not new.activo then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.activo and new.negocio_id = old.negocio_id then
    return new;
  end if;

  -- Bloquear la fila de suscripciones para evitar carreras al insertar en paralelo
  perform 1
  from public.suscripciones
  where negocio_id = new.negocio_id
  for share;

  v_limite := private.negocio_max_profesionales(new.negocio_id);
  if v_limite is null then
    return new;
  end if;

  select count(*)::integer into v_activos
  from public.profesionales
  where negocio_id = new.negocio_id
    and activo
    and id is distinct from new.id;

  if v_activos >= v_limite then
    raise exception 'LIMITE_PROFESIONALES_ALCANZADO' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function private.validar_limite_profesionales() from public;

drop trigger if exists validar_limite_profesionales on public.profesionales;
create trigger validar_limite_profesionales
  before insert or update of activo, negocio_id on public.profesionales
  for each row execute function private.validar_limite_profesionales();

-- ---------------------------------------------------------------------
-- 4) Acumular días restantes al renovar anticipadamente (Webhook + SA)
-- ---------------------------------------------------------------------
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
  v_metodo    text;
  v_desde     timestamptz;
  v_hasta     timestamptz;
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

  v_metodo := case
    when lower(coalesce(p_event_type, '')) like '%sinpe%' then 'sinpe'
    when lower(coalesce(p_event_type, '')) like '%transferencia%'
      or lower(coalesce(p_event_type, '')) like '%bank_deposit%' then 'transferencia'
    else 'tarjeta'
  end;

  -- Acumular días restantes si el negocio aún está vigente (trial o activa)
  v_desde := case
    when v_sus.estado in ('trial', 'activa') and v_sus.fecha_fin > now()
      then v_sus.fecha_fin
    else coalesce(p_periodo_desde, now())
  end;
  v_hasta := greatest(
    coalesce(p_periodo_hasta, v_desde + make_interval(days => v_plan.duracion_dias)),
    v_desde + make_interval(days => v_plan.duracion_dias)
  );

  insert into public.pagos_suscripcion (
    suscripcion_id, plan_id, monto, moneda, metodo, referencia,
    periodo_desde, periodo_hasta,
    provider, provider_event_id, provider_payment_intent_id
  ) values (
    v_sus.id, v_plan.id, p_monto, upper(trim(p_moneda)), v_metodo,
    coalesce(p_payment_intent_id, p_event_id),
    v_desde, v_hasta,
    p_provider, p_event_id, p_payment_intent_id
  );

  update public.suscripciones
  set plan_id = v_plan.id,
      estado = 'activa',
      fecha_fin = v_hasta,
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
        'metodo', v_metodo,
        'monto', p_monto,
        'moneda', upper(trim(p_moneda)),
        'periodo_desde', v_desde,
        'periodo_hasta', v_hasta,
        'card_last4', left(p_card_last4, 4)
      )
    );

  return jsonb_build_object(
    'duplicate', false,
    'estado', 'activa',
    'metodo', v_metodo,
    'fecha_fin', v_hasta
  );
end;
$$;

revoke all on function
  public.billing_procesar_pago_webhook(text, text, text, uuid, uuid, numeric, char, timestamptz, timestamptz, text, text, text, text, text, text)
from public, anon, authenticated;

grant execute on function
  public.billing_procesar_pago_webhook(text, text, text, uuid, uuid, numeric, char, timestamptz, timestamptz, text, text, text, text, text, text)
to service_role;

create or replace function public.sa_registrar_pago_y_renovar(
  p_negocio_id uuid,
  p_plan_id    uuid,
  p_monto      numeric,
  p_metodo     text,
  p_referencia text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sus   public.suscripciones;
  v_plan  public.planes;
  v_desde timestamptz;
  v_hasta timestamptz;
begin
  perform private.exigir_super_admin();

  select * into v_sus from public.suscripciones where negocio_id = p_negocio_id for update;
  if not found then
    raise exception 'SUSCRIPCION_NO_ENCONTRADA' using errcode = 'P0001';
  end if;

  select * into v_plan from public.planes where id = p_plan_id;
  if not found then
    raise exception 'PLAN_NO_ENCONTRADO' using errcode = 'P0001';
  end if;

  -- Acumular días restantes también desde trial vigente
  v_desde := case
    when v_sus.estado in ('trial', 'activa') and v_sus.fecha_fin > now()
      then v_sus.fecha_fin
    else now()
  end;
  v_hasta := v_desde + make_interval(days => v_plan.duracion_dias);

  insert into public.pagos_suscripcion
    (suscripcion_id, plan_id, monto, metodo, referencia, periodo_desde, periodo_hasta, registrado_por)
  values
    (v_sus.id, v_plan.id, p_monto, p_metodo, p_referencia, v_desde, v_hasta, (select auth.uid()));

  update public.suscripciones
  set plan_id = v_plan.id,
      estado = 'activa',
      fecha_fin = v_hasta
  where id = v_sus.id;

  return jsonb_build_object('estado', 'activa', 'fecha_fin', v_hasta, 'plan', v_plan.codigo);
end;
$$;

revoke all on function public.sa_registrar_pago_y_renovar(uuid, uuid, numeric, text, text) from public;
grant execute on function public.sa_registrar_pago_y_renovar(uuid, uuid, numeric, text, text) to authenticated;
