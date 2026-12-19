-- =====================================================================
-- AgendaFlow · 11 · RPCs del Super-Admin
-- =====================================================================
-- Todas validan private.es_super_admin() al inicio.

create or replace function private.exigir_super_admin()
returns void
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not private.es_super_admin() then
    raise exception 'NO_AUTORIZADO' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.exigir_super_admin() from public;
grant execute on function private.exigir_super_admin() to authenticated;

-- ---------------------------------------------------------------------
create or replace function public.sa_listar_negocios()
returns table (
  negocio_id      uuid,
  slug            text,
  nombre          text,
  activo          boolean,
  owner_email     text,
  plan_codigo     text,
  estado          public.estado_suscripcion,
  fecha_fin       timestamptz,
  total_citas     bigint,
  created_at      timestamptz
)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform private.exigir_super_admin();

  return query
    select n.id, n.slug, n.nombre, n.activo,
           u.email::text,
           p.codigo, s.estado, s.fecha_fin,
           (select count(*) from public.citas c where c.negocio_id = n.id),
           n.created_at
    from public.negocios n
    left join public.suscripciones s on s.negocio_id = n.id
    left join public.planes p        on p.id = s.plan_id
    left join public.miembros_negocio m on m.negocio_id = n.id and m.rol = 'owner'
    left join auth.users u           on u.id = m.user_id
    order by n.created_at desc;
end;
$$;

-- ---------------------------------------------------------------------
-- Registrar pago manual (SINPE/transferencia) y extender la vigencia.
-- Si aún está vigente, el nuevo periodo empieza al final del actual.
-- ---------------------------------------------------------------------
create or replace function public.sa_registrar_pago_y_renovar(
  p_negocio_id uuid,
  p_plan_id    uuid,
  p_monto      numeric,
  p_metodo     text,
  p_referencia text default null
)
returns jsonb
language plpgsql volatile security definer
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

  v_desde := case when v_sus.estado in ('trial', 'activa') and v_sus.fecha_fin > now()
                       and v_sus.plan_id is not null
                  then v_sus.fecha_fin else now() end;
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

-- ---------------------------------------------------------------------
create or replace function public.sa_cambiar_estado_suscripcion(
  p_negocio_id uuid,
  p_estado     public.estado_suscripcion,
  p_notas      text default null
)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  perform private.exigir_super_admin();

  update public.suscripciones
  set estado = p_estado,
      notas = coalesce(p_notas, notas)
  where negocio_id = p_negocio_id;

  if not found then
    raise exception 'SUSCRIPCION_NO_ENCONTRADA' using errcode = 'P0001';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
create or replace function public.sa_cambiar_activo_negocio(p_negocio_id uuid, p_activo boolean)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  perform private.exigir_super_admin();
  update public.negocios set activo = p_activo where id = p_negocio_id;
  if not found then
    raise exception 'NEGOCIO_NO_ENCONTRADO' using errcode = 'P0001';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
create or replace function public.sa_metricas()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform private.exigir_super_admin();

  return jsonb_build_object(
    'negocios_total',    (select count(*) from public.negocios),
    'negocios_trial',    (select count(*) from public.suscripciones where estado = 'trial'),
    'negocios_activos',  (select count(*) from public.suscripciones where estado = 'activa'),
    'negocios_vencidos', (select count(*) from public.suscripciones where estado = 'vencida'),
    'citas_total',       (select count(*) from public.citas),
    'citas_mes',         (select count(*) from public.citas where created_at >= date_trunc('month', now())),
    'ingresos_mes',      (select coalesce(sum(monto), 0) from public.pagos_suscripcion
                          where created_at >= date_trunc('month', now()))
  );
end;
$$;

revoke all on function
  public.sa_listar_negocios(),
  public.sa_registrar_pago_y_renovar(uuid, uuid, numeric, text, text),
  public.sa_cambiar_estado_suscripcion(uuid, public.estado_suscripcion, text),
  public.sa_cambiar_activo_negocio(uuid, boolean),
  public.sa_metricas()
from public;

grant execute on function
  public.sa_listar_negocios(),
  public.sa_registrar_pago_y_renovar(uuid, uuid, numeric, text, text),
  public.sa_cambiar_estado_suscripcion(uuid, public.estado_suscripcion, text),
  public.sa_cambiar_activo_negocio(uuid, boolean),
  public.sa_metricas()
to authenticated;
