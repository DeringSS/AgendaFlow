-- =====================================================================
-- AgendaFlow · 16 · Billing dinámico: registra el método real
--                   ('tarjeta' | 'sinpe' | 'transferencia') en
--                   pagos_suscripcion y en billing_audit_log
-- =====================================================================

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

  insert into public.pagos_suscripcion (
    suscripcion_id, plan_id, monto, moneda, metodo, referencia,
    periodo_desde, periodo_hasta,
    provider, provider_event_id, provider_payment_intent_id
  ) values (
    v_sus.id, v_plan.id, p_monto, upper(trim(p_moneda)), v_metodo,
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
        'metodo', v_metodo,
        'monto', p_monto,
        'moneda', upper(trim(p_moneda)),
        'periodo_hasta', p_periodo_hasta,
        'card_last4', left(p_card_last4, 4)
      )
    );

  return jsonb_build_object(
    'duplicate', false,
    'estado', 'activa',
    'metodo', v_metodo,
    'fecha_fin', p_periodo_hasta
  );
end;
$$;

revoke all on function
  public.billing_procesar_pago_webhook(text, text, text, uuid, uuid, numeric, char, timestamptz, timestamptz, text, text, text, text, text, text)
from public, anon, authenticated;

grant execute on function
  public.billing_procesar_pago_webhook(text, text, text, uuid, uuid, numeric, char, timestamptz, timestamptz, text, text, text, text, text, text)
to service_role;
