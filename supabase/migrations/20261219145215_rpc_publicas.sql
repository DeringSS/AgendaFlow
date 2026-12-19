-- =====================================================================
-- AgendaFlow · 09 · Motor de disponibilidad + RPCs públicas (anon)
-- =====================================================================
-- El cliente final NUNCA lee tablas: solo estas funciones, que devuelven
-- exclusivamente datos públicos y validan el estado del negocio.
-- Errores de negocio se lanzan con códigos legibles (HORARIO_NO_DISPONIBLE,
-- NEGOCIO_NO_DISPONIBLE...) que el frontend traduce a mensajes amigables.

-- ---------------------------------------------------------------------
-- Motor interno: huecos libres (profesional, inicio) para una fecha
-- ---------------------------------------------------------------------
create or replace function private.calcular_slots(
  p_negocio     uuid,
  p_servicio    uuid,
  p_profesional uuid,   -- NULL = cualquier profesional que haga el servicio
  p_fecha       date    -- fecha LOCAL del negocio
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
      i.fin - make_interval(mins => s.duracion_min),   -- el servicio debe terminar dentro del intervalo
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

-- Resuelve slug -> negocio operativo (o NULL)
create or replace function private.negocio_publico_id(p_slug text)
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select n.id
  from public.negocios n
  where n.slug = lower(trim(p_slug))
    and private.negocio_operativo(n.id);
$$;

revoke all on function private.calcular_slots(uuid, uuid, uuid, date),
                       private.negocio_publico_id(text) from public;

-- ---------------------------------------------------------------------
-- obtener_portal(slug): identidad + catálogo público del negocio
-- ---------------------------------------------------------------------
create or replace function public.obtener_portal(p_slug text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_neg       public.negocios;
  v_operativo boolean;
begin
  select * into v_neg from public.negocios where slug = lower(trim(p_slug));
  if not found then
    return null; -- el frontend muestra 404
  end if;

  v_operativo := private.negocio_operativo(v_neg.id);

  return jsonb_build_object(
    'disponible', v_operativo,
    'negocio', jsonb_build_object(
      'id', v_neg.id,
      'slug', v_neg.slug,
      'nombre', v_neg.nombre,
      'descripcion', v_neg.descripcion,
      'logo_url', v_neg.logo_url,
      'portada_url', v_neg.portada_url,
      'whatsapp', v_neg.whatsapp,
      'direccion', v_neg.direccion,
      'google_maps_url', v_neg.google_maps_url,
      'instagram', v_neg.instagram,
      'color_primario', v_neg.color_primario,
      'moneda', v_neg.moneda,
      'zona_horaria', v_neg.zona_horaria,
      'ventana_reserva_dias', v_neg.ventana_reserva_dias
    ),
    'servicios', case when not v_operativo then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'nombre', s.nombre, 'descripcion', s.descripcion,
               'duracion_min', s.duracion_min, 'precio', s.precio
             ) order by s.orden, s.nombre)
      from public.servicios s
      where s.negocio_id = v_neg.id and s.activo
        and exists (
          select 1 from public.profesional_servicios ps
          join public.profesionales p on p.id = ps.profesional_id and p.activo
          where ps.servicio_id = s.id
        )
    ), '[]'::jsonb) end,
    'profesionales', case when not v_operativo then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'nombre', p.nombre, 'foto_url', p.foto_url, 'bio', p.bio,
               'servicio_ids', coalesce((
                 select jsonb_agg(ps.servicio_id)
                 from public.profesional_servicios ps
                 where ps.profesional_id = p.id
               ), '[]'::jsonb)
             ) order by p.orden, p.nombre)
      from public.profesionales p
      where p.negocio_id = v_neg.id and p.activo
    ), '[]'::jsonb) end
  );
end;
$$;

-- ---------------------------------------------------------------------
-- obtener_horas_disponibles: solo horas de inicio, nunca datos de citas
-- ---------------------------------------------------------------------
create or replace function public.obtener_horas_disponibles(
  p_slug           text,
  p_servicio_id    uuid,
  p_fecha          date,
  p_profesional_id uuid default null
)
returns table (inicio timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_negocio uuid := private.negocio_publico_id(p_slug);
begin
  if v_negocio is null then
    return;
  end if;

  return query
    select distinct s.inicio
    from private.calcular_slots(v_negocio, p_servicio_id, p_profesional_id, p_fecha) s
    order by s.inicio;
end;
$$;

-- ---------------------------------------------------------------------
-- obtener_dias_disponibles: días con al menos un hueco (para el calendario)
-- ---------------------------------------------------------------------
create or replace function public.obtener_dias_disponibles(
  p_slug           text,
  p_servicio_id    uuid,
  p_desde          date,
  p_hasta          date,
  p_profesional_id uuid default null
)
returns table (fecha date)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_negocio uuid := private.negocio_publico_id(p_slug);
begin
  if v_negocio is null or p_hasta < p_desde or p_hasta - p_desde > 62 then
    return;
  end if;

  return query
    select d::date
    from generate_series(p_desde, p_hasta, interval '1 day') as d
    where exists (
      select 1 from private.calcular_slots(v_negocio, p_servicio_id, p_profesional_id, d::date)
    )
    order by 1;
end;
$$;

-- ---------------------------------------------------------------------
-- crear_cita_publica: transacción segura, congela precio y duración
-- ---------------------------------------------------------------------
create or replace function public.crear_cita_publica(
  p_slug           text,
  p_servicio_id    uuid,
  p_inicio         timestamptz,
  p_nombre         text,
  p_whatsapp       text,
  p_profesional_id uuid default null,
  p_notas          text default null
)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_neg         public.negocios;
  v_serv        public.servicios;
  v_profesional uuid;
  v_cliente     uuid;
  v_cita        public.citas;
  v_nombre      text := trim(p_nombre);
  v_whatsapp    text := regexp_replace(coalesce(p_whatsapp, ''), '[\s\-\(\)]', '', 'g');
begin
  select * into v_neg from public.negocios where id = private.negocio_publico_id(p_slug);
  if not found then
    raise exception 'NEGOCIO_NO_DISPONIBLE' using errcode = 'P0001';
  end if;

  -- Validación de datos del cliente
  if v_whatsapp ~ '^[0-9]{8}$' then
    v_whatsapp := '+506' || v_whatsapp; -- número local de Costa Rica
  end if;
  if char_length(coalesce(v_nombre, '')) not between 2 and 80
     or v_whatsapp !~ '^\+[1-9][0-9]{7,14}$'
     or char_length(coalesce(p_notas, '')) > 300 then
    raise exception 'DATOS_INVALIDOS' using errcode = 'P0001';
  end if;

  select * into v_serv from public.servicios
  where id = p_servicio_id and negocio_id = v_neg.id and activo;
  if not found then
    raise exception 'SERVICIO_NO_DISPONIBLE' using errcode = 'P0001';
  end if;

  -- Anti-spam: máximo 3 citas futuras activas por WhatsApp en el negocio
  if (
    select count(*) from public.citas c
    join public.clientes cl on cl.id = c.cliente_id
    where c.negocio_id = v_neg.id and cl.whatsapp = v_whatsapp
      and c.estado in ('pendiente', 'confirmada') and c.inicio_ts > now()
  ) >= 3 then
    raise exception 'LIMITE_CITAS_ALCANZADO' using errcode = 'P0001';
  end if;

  -- Revalidar el hueco y elegir profesional (si es "cualquiera", el de menos carga ese día)
  select s.profesional_id into v_profesional
  from private.calcular_slots(
         v_neg.id, v_serv.id, p_profesional_id,
         (p_inicio at time zone v_neg.zona_horaria)::date
       ) s
  where s.inicio = p_inicio
  order by (
    select count(*) from public.citas c
    where c.profesional_id = s.profesional_id
      and c.estado in ('pendiente', 'confirmada')
      and (c.inicio_ts at time zone v_neg.zona_horaria)::date = (p_inicio at time zone v_neg.zona_horaria)::date
  ), s.profesional_id
  limit 1;

  if v_profesional is null then
    raise exception 'HORARIO_NO_DISPONIBLE' using errcode = 'P0001';
  end if;

  insert into public.clientes (negocio_id, nombre, whatsapp)
  values (v_neg.id, v_nombre, v_whatsapp)
  on conflict (negocio_id, whatsapp) do update set nombre = excluded.nombre
  returning id into v_cliente;

  begin
    insert into public.citas (
      negocio_id, profesional_id, servicio_id, cliente_id,
      inicio_ts, fin_ts, ocupado_hasta,
      servicio_nombre_snapshot, duracion_congelada, buffer_congelado, precio_congelado,
      estado, origen, notas_cliente
    ) values (
      v_neg.id, v_profesional, v_serv.id, v_cliente,
      p_inicio,
      p_inicio + make_interval(mins => v_serv.duracion_min),
      p_inicio + make_interval(mins => v_serv.duracion_min + v_serv.buffer_min),
      v_serv.nombre, v_serv.duracion_min, v_serv.buffer_min, v_serv.precio,
      case when v_neg.confirmacion_automatica then 'confirmada'::public.estado_cita
           else 'pendiente'::public.estado_cita end,
      'portal_publico', nullif(trim(p_notas), '')
    )
    returning * into v_cita;
  exception when exclusion_violation then
    -- Otro cliente tomó el hueco en el mismo instante
    raise exception 'HORARIO_NO_DISPONIBLE' using errcode = 'P0001';
  end;

  return jsonb_build_object(
    'token', v_cita.token_acceso,
    'estado', v_cita.estado,
    'inicio', v_cita.inicio_ts,
    'fin', v_cita.fin_ts,
    'servicio', v_cita.servicio_nombre_snapshot,
    'precio', v_cita.precio_congelado,
    'profesional', (select nombre from public.profesionales where id = v_profesional)
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Gestión de la cita por token (cliente sin cuenta)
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
    'servicio', c.servicio_nombre_snapshot,
    'duracion_min', c.duracion_congelada,
    'precio', c.precio_congelado,
    'cliente_nombre', cl.nombre,
    'profesional', p.nombre,
    'puede_cancelar',
      c.estado in ('pendiente', 'confirmada')
      and c.inicio_ts - make_interval(hours => n.cancelacion_limite_horas) > now(),
    'negocio', jsonb_build_object(
      'slug', n.slug, 'nombre', n.nombre, 'logo_url', n.logo_url,
      'whatsapp', n.whatsapp, 'direccion', n.direccion,
      'google_maps_url', n.google_maps_url, 'color_primario', n.color_primario,
      'moneda', n.moneda, 'zona_horaria', n.zona_horaria,
      'cancelacion_limite_horas', n.cancelacion_limite_horas
    )
  )
  from public.citas c
  join public.negocios n      on n.id = c.negocio_id
  join public.clientes cl     on cl.id = c.cliente_id
  join public.profesionales p on p.id = c.profesional_id
  where c.token_acceso = p_token;
$$;

create or replace function public.cancelar_cita_por_token(p_token text, p_motivo text default null)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_cita   public.citas;
  v_limite integer;
begin
  select * into v_cita
  from public.citas
  where token_acceso = p_token
  for update;

  if not found then
    raise exception 'CITA_NO_ENCONTRADA' using errcode = 'P0001';
  end if;

  select cancelacion_limite_horas into v_limite from public.negocios where id = v_cita.negocio_id;

  if v_cita.estado not in ('pendiente', 'confirmada') then
    raise exception 'CITA_NO_CANCELABLE' using errcode = 'P0001';
  end if;
  if v_cita.inicio_ts - make_interval(hours => v_limite) <= now() then
    raise exception 'FUERA_DE_PLAZO_CANCELACION' using errcode = 'P0001';
  end if;

  update public.citas
  set estado = 'cancelada_cliente',
      cancelada_en = now(),
      motivo_cancelacion = left(nullif(trim(p_motivo), ''), 200)
  where id = v_cita.id;

  return public.obtener_cita_por_token(p_token);
end;
$$;

-- ---------------------------------------------------------------------
-- Permisos: estas son las ÚNICAS puertas de entrada del público
-- ---------------------------------------------------------------------
revoke all on function
  public.obtener_portal(text),
  public.obtener_horas_disponibles(text, uuid, date, uuid),
  public.obtener_dias_disponibles(text, uuid, date, date, uuid),
  public.crear_cita_publica(text, uuid, timestamptz, text, text, uuid, text),
  public.obtener_cita_por_token(text),
  public.cancelar_cita_por_token(text, text)
from public;

grant execute on function
  public.obtener_portal(text),
  public.obtener_horas_disponibles(text, uuid, date, uuid),
  public.obtener_dias_disponibles(text, uuid, date, date, uuid),
  public.crear_cita_publica(text, uuid, timestamptz, text, text, uuid, text),
  public.obtener_cita_por_token(text),
  public.cancelar_cita_por_token(text, text)
to anon, authenticated;
