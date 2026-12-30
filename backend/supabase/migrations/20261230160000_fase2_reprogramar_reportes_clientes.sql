-- =====================================================================
-- AgendaFlow · 18 · Fase 2: reprogramación por token, reportes del panel
--                   y estadísticas de clientes / retención
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Extender public.citas con control de reprogramaciones
-- ---------------------------------------------------------------------
alter table public.citas
  add column if not exists reprogramada_en timestamptz,
  add column if not exists reprogramaciones_count integer not null default 0
    check (reprogramaciones_count >= 0);

-- ---------------------------------------------------------------------
-- 2) Motor de disponibilidad con soporte opcional para ignorar una cita
--    (permite reprogramar solapando parcialmente el horario anterior)
-- ---------------------------------------------------------------------
drop function if exists private.calcular_slots(uuid, uuid, uuid, date);

create or replace function private.calcular_slots(
  p_negocio      uuid,
  p_servicio     uuid,
  p_profesional  uuid,
  p_fecha        date,
  p_ignorar_cita uuid default null
)
returns table (profesional_id uuid, inicio timestamptz)
language sql stable security definer
set search_path = ''
as $$
  with n as (
    select id, zona_horaria, intervalo_slots_min, anticipacion_min_horas, ventana_reserva_dias
    from public.negocios
    where id = p_negocio
  ),
  s as (
    select duracion_min, buffer_min
    from public.servicios
    where id = p_servicio and negocio_id = p_negocio and activo
  ),
  profs as (
    select p.id
    from public.profesionales p
    join public.profesional_servicios ps
      on ps.profesional_id = p.id and ps.servicio_id = p_servicio
    where p.negocio_id = p_negocio
      and p.activo
      and (p_profesional is null or p.id = p_profesional)
  ),
  intervalos as (
    select h.profesional_id,
           (p_fecha + h.hora_inicio) at time zone n.zona_horaria as ini,
           (p_fecha + h.hora_fin)    at time zone n.zona_horaria as fin
    from public.horarios_laborales h
    join profs on profs.id = h.profesional_id
    cross join n
    where h.negocio_id = p_negocio
      and h.dia_semana = extract(dow from p_fecha)::smallint
  ),
  candidatos as (
    select i.profesional_id,
           g.inicio,
           g.inicio + make_interval(mins => s.duracion_min + s.buffer_min) as ocupado
    from intervalos i
    cross join s
    cross join n
    cross join lateral generate_series(
      i.ini,
      i.fin - make_interval(mins => s.duracion_min),
      make_interval(mins => n.intervalo_slots_min)
    ) as g(inicio)
  )
  select c.profesional_id, c.inicio
  from candidatos c
  cross join n
  where c.inicio >= now() + make_interval(hours => n.anticipacion_min_horas)
    and p_fecha <= (now() at time zone n.zona_horaria)::date + n.ventana_reserva_dias
    and not exists (
      select 1 from public.citas ct
      where ct.negocio_id = p_negocio
        and ct.profesional_id = c.profesional_id
        and ct.estado in ('pendiente', 'confirmada')
        and (p_ignorar_cita is null or ct.id <> p_ignorar_cita)
        and tstzrange(ct.inicio_ts, ct.ocupado_hasta, '[)') && tstzrange(c.inicio, c.ocupado, '[)')
    )
    and not exists (
      select 1 from public.bloqueos b
      where b.negocio_id = p_negocio
        and (b.profesional_id is null or b.profesional_id = c.profesional_id)
        and tstzrange(b.inicio_ts, b.fin_ts, '[)') && tstzrange(c.inicio, c.ocupado, '[)')
    )
  order by c.inicio, c.profesional_id;
$$;

revoke all on function private.calcular_slots(uuid, uuid, uuid, date, uuid) from public;

-- ---------------------------------------------------------------------
-- 3) obtener_cita_por_token enriquecida para reprogramar y repetir cita
-- ---------------------------------------------------------------------
create or replace function public.obtener_cita_por_token(p_token text)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'estado', c.estado,
    'inicio', c.inicio_ts,
    'fin', c.fin_ts,
    'servicio_id', c.servicio_id,
    'servicio', c.servicio_nombre_snapshot,
    'duracion_min', c.duracion_congelada,
    'precio', c.precio_congelado,
    'cliente_nombre', cl.nombre,
    'profesional_id', c.profesional_id,
    'profesional', p.nombre,
    'reprogramaciones_count', c.reprogramaciones_count,
    'puede_cancelar',
      c.estado in ('pendiente', 'confirmada')
      and c.inicio_ts - make_interval(hours => n.cancelacion_limite_horas) > now(),
    'puede_reprogramar',
      c.estado in ('pendiente', 'confirmada')
      and c.reprogramaciones_count < 3
      and c.inicio_ts - make_interval(hours => n.cancelacion_limite_horas) > now(),
    'negocio', jsonb_build_object(
      'slug', n.slug, 'nombre', n.nombre, 'logo_url', n.logo_url,
      'whatsapp', n.whatsapp, 'direccion', n.direccion,
      'google_maps_url', n.google_maps_url, 'color_primario', n.color_primario,
      'moneda', n.moneda, 'zona_horaria', n.zona_horaria,
      'cancelacion_limite_horas', n.cancelacion_limite_horas,
      'ventana_reserva_dias', n.ventana_reserva_dias
    )
  )
  from public.citas c
  join public.negocios n      on n.id = c.negocio_id
  join public.clientes cl     on cl.id = c.cliente_id
  join public.profesionales p on p.id = c.profesional_id
  where c.token_acceso = p_token;
$$;

-- ---------------------------------------------------------------------
-- 4) reprogramar_cita_por_token: cliente mueve su cita sin perder token
-- ---------------------------------------------------------------------
create or replace function public.reprogramar_cita_por_token(
  p_token                text,
  p_nuevo_inicio         timestamptz,
  p_nuevo_profesional_id uuid default null
)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_cita          public.citas;
  v_neg           public.negocios;
  v_profesional   uuid;
  v_target_prof   uuid;
  v_fin           timestamptz;
  v_ocupado       timestamptz;
begin
  select * into v_cita
  from public.citas
  where token_acceso = p_token
  for update;

  if not found then
    raise exception 'CITA_NO_ENCONTRADA' using errcode = 'P0001';
  end if;

  if not private.negocio_operativo(v_cita.negocio_id) then
    raise exception 'NEGOCIO_NO_DISPONIBLE' using errcode = 'P0001';
  end if;

  select * into v_neg
  from public.negocios
  where id = v_cita.negocio_id;

  if v_cita.estado not in ('pendiente', 'confirmada') then
    raise exception 'CITA_NO_REPROGRAMABLE' using errcode = 'P0001';
  end if;

  if v_cita.reprogramaciones_count >= 3 then
    raise exception 'LIMITE_REPROGRAMACIONES_ALCANZADO' using errcode = 'P0001';
  end if;

  if v_cita.inicio_ts - make_interval(hours => v_neg.cancelacion_limite_horas) <= now() then
    raise exception 'FUERA_DE_PLAZO_REPROGRAMACION' using errcode = 'P0001';
  end if;

  v_target_prof := coalesce(p_nuevo_profesional_id, v_cita.profesional_id);

  -- Revalidar hueco ignorando la misma cita para permitir ajustes parciales
  select s.profesional_id into v_profesional
  from private.calcular_slots(
         v_cita.negocio_id,
         v_cita.servicio_id,
         v_target_prof,
         (p_nuevo_inicio at time zone v_neg.zona_horaria)::date,
         v_cita.id
       ) s
  where s.inicio = p_nuevo_inicio
  limit 1;

  if v_profesional is null then
    raise exception 'HORARIO_NO_DISPONIBLE' using errcode = 'P0001';
  end if;

  v_fin := p_nuevo_inicio + make_interval(mins => v_cita.duracion_congelada);
  v_ocupado := p_nuevo_inicio + make_interval(mins => v_cita.duracion_congelada + v_cita.buffer_congelado);

  begin
    update public.citas
    set profesional_id = v_profesional,
        inicio_ts = p_nuevo_inicio,
        fin_ts = v_fin,
        ocupado_hasta = v_ocupado,
        reprogramada_en = now(),
        reprogramaciones_count = reprogramaciones_count + 1
    where id = v_cita.id;
  exception when exclusion_violation then
    raise exception 'HORARIO_NO_DISPONIBLE' using errcode = 'P0001';
  end;

  insert into public.historial_citas (cita_id, negocio_id, estado_anterior, estado_nuevo, cambiado_por)
  values (v_cita.id, v_cita.negocio_id, v_cita.estado, v_cita.estado, null);

  return public.obtener_cita_por_token(p_token);
end;
$$;

revoke all on function
  public.reprogramar_cita_por_token(text, timestamptz, uuid)
from public;

grant execute on function
  public.reprogramar_cita_por_token(text, timestamptz, uuid)
to anon, authenticated;

-- ---------------------------------------------------------------------
-- 5) reporte_panel: métricas por rango (SECURITY INVOKER, respeta RLS)
-- ---------------------------------------------------------------------
create or replace function public.reporte_panel(
  p_negocio_id uuid,
  p_desde      date,
  p_hasta      date
)
returns jsonb
language plpgsql stable security invoker
set search_path = ''
as $$
declare
  v_tz text;
  v_resumen jsonb;
  v_por_prof jsonb;
  v_por_serv jsonb;
  v_por_dia jsonb;
begin
  if p_desde is null or p_hasta is null or p_hasta < p_desde or (p_hasta - p_desde) > 366 then
    raise exception 'DATOS_INVALIDOS' using errcode = 'P0001';
  end if;

  select zona_horaria into v_tz
  from public.negocios
  where id = p_negocio_id;

  if v_tz is null then
    return jsonb_build_object(
      'resumen', jsonb_build_object(
        'total', 0, 'pendientes', 0, 'confirmadas', 0, 'completadas', 0,
        'canceladas', 0, 'no_asistio', 0, 'tasa_no_asistio', 0,
        'ingreso_estimado', 0, 'ingreso_real', 0, 'ticket_promedio', 0
      ),
      'por_profesional', '[]'::jsonb,
      'por_servicio', '[]'::jsonb,
      'por_dia', '[]'::jsonb
    );
  end if;

  with rango as (
    select c.*,
           (c.inicio_ts at time zone v_tz)::date as fecha_local
    from public.citas c
    where c.negocio_id = p_negocio_id
      and (c.inicio_ts at time zone v_tz)::date between p_desde and p_hasta
  )
  select jsonb_build_object(
    'total',            count(*),
    'pendientes',       count(*) filter (where estado = 'pendiente'),
    'confirmadas',      count(*) filter (where estado = 'confirmada'),
    'completadas',      count(*) filter (where estado = 'completada'),
    'canceladas',       count(*) filter (where estado in ('cancelada_cliente', 'cancelada_negocio')),
    'no_asistio',       count(*) filter (where estado = 'no_asistio'),
    'tasa_no_asistio',  case
                          when count(*) filter (where estado in ('completada', 'no_asistio')) > 0
                          then round(
                            (count(*) filter (where estado = 'no_asistio')::numeric * 100) /
                            count(*) filter (where estado in ('completada', 'no_asistio')),
                            1
                          )
                          else 0
                        end,
    'ingreso_estimado', coalesce(sum(precio_congelado) filter (where estado in ('pendiente', 'confirmada', 'completada')), 0),
    'ingreso_real',     coalesce(sum(precio_congelado) filter (where estado = 'completada'), 0),
    'ticket_promedio',  case
                          when count(*) filter (where estado = 'completada') > 0
                          then round(
                            sum(precio_congelado) filter (where estado = 'completada') /
                            count(*) filter (where estado = 'completada'),
                            2
                          )
                          else 0
                        end
  ) into v_resumen
  from rango;

  with rango as (
    select c.*
    from public.citas c
    where c.negocio_id = p_negocio_id
      and (c.inicio_ts at time zone v_tz)::date between p_desde and p_hasta
  )
  select coalesce(jsonb_agg(row_json order by ingreso_real desc, total_citas desc), '[]'::jsonb)
  into v_por_prof
  from (
    select
      coalesce(sum(r.precio_congelado) filter (where r.estado = 'completada'), 0) as ingreso_real,
      count(*) as total_citas,
      jsonb_build_object(
        'profesional_id', p.id,
        'nombre', p.nombre,
        'total_citas', count(*),
        'completadas', count(*) filter (where r.estado = 'completada'),
        'no_asistio', count(*) filter (where r.estado = 'no_asistio'),
        'ingreso_real', coalesce(sum(r.precio_congelado) filter (where r.estado = 'completada'), 0)
      ) as row_json
    from rango r
    join public.profesionales p on p.id = r.profesional_id
    group by p.id, p.nombre
  ) sub;

  with rango as (
    select c.*
    from public.citas c
    where c.negocio_id = p_negocio_id
      and (c.inicio_ts at time zone v_tz)::date between p_desde and p_hasta
  )
  select coalesce(jsonb_agg(row_json order by ingreso_real desc, total_citas desc), '[]'::jsonb)
  into v_por_serv
  from (
    select
      coalesce(sum(r.precio_congelado) filter (where r.estado = 'completada'), 0) as ingreso_real,
      count(*) as total_citas,
      jsonb_build_object(
        'servicio_nombre', r.servicio_nombre_snapshot,
        'total_citas', count(*),
        'completadas', count(*) filter (where r.estado = 'completada'),
        'ingreso_real', coalesce(sum(r.precio_congelado) filter (where r.estado = 'completada'), 0)
      ) as row_json
    from rango r
    group by r.servicio_nombre_snapshot
  ) sub;

  with rango as (
    select c.*,
           (c.inicio_ts at time zone v_tz)::date as fecha_local
    from public.citas c
    where c.negocio_id = p_negocio_id
      and (c.inicio_ts at time zone v_tz)::date between p_desde and p_hasta
  )
  select coalesce(jsonb_agg(row_json order by fecha_local asc), '[]'::jsonb)
  into v_por_dia
  from (
    select
      fecha_local,
      jsonb_build_object(
        'fecha', fecha_local,
        'total_citas', count(*),
        'completadas', count(*) filter (where estado = 'completada'),
        'ingreso_real', coalesce(sum(precio_congelado) filter (where estado = 'completada'), 0)
      ) as row_json
    from rango
    group by fecha_local
  ) sub;

  return jsonb_build_object(
    'resumen', v_resumen,
    'por_profesional', v_por_prof,
    'por_servicio', v_por_serv,
    'por_dia', v_por_dia
  );
end;
$$;

-- ---------------------------------------------------------------------
-- 6) listar_clientes_panel: clientes + historial de visitas y retención
-- ---------------------------------------------------------------------
create or replace function public.listar_clientes_panel(p_negocio_id uuid)
returns table (
  id                uuid,
  negocio_id        uuid,
  nombre            text,
  whatsapp          text,
  email             text,
  notas             text,
  created_at        timestamptz,
  total_citas       bigint,
  citas_completadas bigint,
  ultima_cita_ts    timestamptz,
  ultimo_servicio   text,
  dias_sin_visita   integer
)
language sql stable security invoker
set search_path = ''
as $$
  select
    cl.id,
    cl.negocio_id,
    cl.nombre,
    cl.whatsapp,
    cl.email,
    cl.notas,
    cl.created_at,
    coalesce(stats.total_citas, 0) as total_citas,
    coalesce(stats.citas_completadas, 0) as citas_completadas,
    stats.ultima_cita_ts,
    stats.ultimo_servicio,
    case
      when stats.ultima_visita_ts is not null and stats.ultima_visita_ts <= now()
        then floor(extract(epoch from (now() - stats.ultima_visita_ts)) / 86400)::integer
      else null
    end as dias_sin_visita
  from public.clientes cl
  left join lateral (
    select
      count(*)::bigint as total_citas,
      count(*) filter (where c.estado = 'completada')::bigint as citas_completadas,
      max(c.inicio_ts) as ultima_cita_ts,
      max(c.inicio_ts) filter (where c.estado in ('completada', 'confirmada', 'pendiente')) as ultima_visita_ts,
      (
        select c2.servicio_nombre_snapshot
        from public.citas c2
        where c2.cliente_id = cl.id and c2.negocio_id = cl.negocio_id
        order by c2.inicio_ts desc
        limit 1
      ) as ultimo_servicio
    from public.citas c
    where c.cliente_id = cl.id and c.negocio_id = cl.negocio_id
  ) stats on true
  where cl.negocio_id = p_negocio_id
  order by cl.nombre asc;
$$;

revoke all on function
  public.reporte_panel(uuid, date, date),
  public.listar_clientes_panel(uuid)
from public;

grant execute on function
  public.reporte_panel(uuid, date, date),
  public.listar_clientes_panel(uuid)
to authenticated;
