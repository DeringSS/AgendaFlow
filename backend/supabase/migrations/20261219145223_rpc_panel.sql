-- =====================================================================
-- AgendaFlow · 10 · RPCs del panel del negocio (authenticated)
-- =====================================================================

-- ---------------------------------------------------------------------
-- verificar_slug: disponibilidad en vivo durante el onboarding
-- ---------------------------------------------------------------------
create or replace function public.verificar_slug(p_slug text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_slug text := lower(trim(p_slug));
begin
  if (select auth.uid()) is null then
    raise exception 'NO_AUTENTICADO' using errcode = '42501';
  end if;

  if v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(v_slug) not between 3 and 50 then
    return jsonb_build_object('disponible', false, 'motivo', 'FORMATO_INVALIDO');
  end if;
  if v_slug in ('admin', 'api', 'app', 'auth', 'b', 'cita', 'demo', 'login',
                'onboarding', 'panel', 'registro', 'superadmin', 'soporte', 'www') then
    return jsonb_build_object('disponible', false, 'motivo', 'RESERVADO');
  end if;
  if exists (select 1 from public.negocios where slug = v_slug) then
    return jsonb_build_object('disponible', false, 'motivo', 'EN_USO');
  end if;
  return jsonb_build_object('disponible', true);
end;
$$;

-- ---------------------------------------------------------------------
-- registrar_negocio: onboarding ATÓMICO
-- negocio + miembro owner + suscripción trial 14 días + profesional inicial
-- ---------------------------------------------------------------------
create or replace function public.registrar_negocio(
  p_nombre             text,
  p_slug               text,
  p_whatsapp           text default null,
  p_nombre_profesional text default null
)
returns uuid
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_negocio uuid;
begin
  if v_uid is null then
    raise exception 'NO_AUTENTICADO' using errcode = '42501';
  end if;

  -- MVP: un negocio por dueño
  if exists (select 1 from public.miembros_negocio where user_id = v_uid and rol = 'owner') then
    raise exception 'YA_TIENE_NEGOCIO' using errcode = 'P0001';
  end if;

  begin
    insert into public.negocios (nombre, slug, whatsapp)
    values (trim(p_nombre), lower(trim(p_slug)), nullif(trim(p_whatsapp), ''))
    returning id into v_negocio;
  exception
    when unique_violation then
      raise exception 'SLUG_NO_DISPONIBLE' using errcode = 'P0001';
    when check_violation then
      raise exception 'DATOS_INVALIDOS' using errcode = 'P0001';
  end;

  insert into public.miembros_negocio (negocio_id, user_id, rol)
  values (v_negocio, v_uid, 'owner');

  insert into public.suscripciones (negocio_id, estado, fecha_inicio, fecha_fin)
  values (v_negocio, 'trial', now(), now() + interval '14 days');

  insert into public.profesionales (negocio_id, user_id, nombre)
  values (
    v_negocio, v_uid,
    coalesce(
      nullif(trim(p_nombre_profesional), ''),
      (select nullif(trim(nombre_completo), '') from public.perfiles where id = v_uid),
      'Profesional'
    )
  );

  return v_negocio;
end;
$$;

-- ---------------------------------------------------------------------
-- guardar_horario_semanal: reemplaza el horario de un profesional
-- SECURITY INVOKER -> las políticas RLS hacen la autorización.
-- p_intervalos: [{"dia_semana":1,"hora_inicio":"09:00","hora_fin":"12:00"}, ...]
-- ---------------------------------------------------------------------
create or replace function public.guardar_horario_semanal(p_profesional_id uuid, p_intervalos jsonb)
returns void
language plpgsql volatile security invoker
set search_path = ''
as $$
declare
  v_negocio uuid;
begin
  select negocio_id into v_negocio
  from public.profesionales
  where id = p_profesional_id and negocio_id in (select private.mis_negocios_gestionables());

  if v_negocio is null then
    raise exception 'NO_AUTORIZADO' using errcode = '42501';
  end if;

  delete from public.horarios_laborales where profesional_id = p_profesional_id;

  begin
    insert into public.horarios_laborales (negocio_id, profesional_id, dia_semana, hora_inicio, hora_fin)
    select v_negocio, p_profesional_id, i.dia_semana, i.hora_inicio, i.hora_fin
    from jsonb_to_recordset(coalesce(p_intervalos, '[]'::jsonb))
      as i(dia_semana smallint, hora_inicio time, hora_fin time);
  exception
    when exclusion_violation then
      raise exception 'INTERVALOS_SOLAPADOS' using errcode = 'P0001';
    when check_violation or not_null_violation then
      raise exception 'INTERVALO_INVALIDO' using errcode = 'P0001';
  end;
end;
$$;

-- ---------------------------------------------------------------------
-- crear_cita_manual: el negocio agenda a alguien que llamó o llegó.
-- No exige horario laboral (el barbero decide), pero SÍ respeta
-- bloqueos y la restricción anti-solapamiento.
-- ---------------------------------------------------------------------
create or replace function public.crear_cita_manual(
  p_negocio_id       uuid,
  p_servicio_id      uuid,
  p_profesional_id   uuid,
  p_inicio           timestamptz,
  p_cliente_nombre   text,
  p_cliente_whatsapp text,
  p_notas_internas   text default null
)
returns uuid
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_serv     public.servicios;
  v_cliente  uuid;
  v_cita     uuid;
  v_ocupado  timestamptz;
  v_whatsapp text := regexp_replace(coalesce(p_cliente_whatsapp, ''), '[\s\-\(\)]', '', 'g');
begin
  if p_negocio_id not in (select private.mis_negocios())
     or not private.negocio_operativo(p_negocio_id) then
    raise exception 'NO_AUTORIZADO' using errcode = '42501';
  end if;

  select * into v_serv from public.servicios where id = p_servicio_id and negocio_id = p_negocio_id;
  if not found then
    raise exception 'SERVICIO_NO_DISPONIBLE' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.profesionales
                 where id = p_profesional_id and negocio_id = p_negocio_id and activo) then
    raise exception 'PROFESIONAL_NO_DISPONIBLE' using errcode = 'P0001';
  end if;

  if v_whatsapp ~ '^[0-9]{8}$' then
    v_whatsapp := '+506' || v_whatsapp;
  end if;
  if v_whatsapp !~ '^\+[1-9][0-9]{7,14}$' or char_length(trim(coalesce(p_cliente_nombre, ''))) not between 2 and 80 then
    raise exception 'DATOS_INVALIDOS' using errcode = 'P0001';
  end if;

  v_ocupado := p_inicio + make_interval(mins => v_serv.duracion_min + v_serv.buffer_min);

  if exists (
    select 1 from public.bloqueos b
    where b.negocio_id = p_negocio_id
      and (b.profesional_id is null or b.profesional_id = p_profesional_id)
      and tstzrange(b.inicio_ts, b.fin_ts, '[)') && tstzrange(p_inicio, v_ocupado, '[)')
  ) then
    raise exception 'HORARIO_BLOQUEADO' using errcode = 'P0001';
  end if;

  insert into public.clientes (negocio_id, nombre, whatsapp)
  values (p_negocio_id, trim(p_cliente_nombre), v_whatsapp)
  on conflict (negocio_id, whatsapp) do update set nombre = excluded.nombre
  returning id into v_cliente;

  begin
    insert into public.citas (
      negocio_id, profesional_id, servicio_id, cliente_id,
      inicio_ts, fin_ts, ocupado_hasta,
      servicio_nombre_snapshot, duracion_congelada, buffer_congelado, precio_congelado,
      estado, origen, notas_internas
    ) values (
      p_negocio_id, p_profesional_id, v_serv.id, v_cliente,
      p_inicio, p_inicio + make_interval(mins => v_serv.duracion_min), v_ocupado,
      v_serv.nombre, v_serv.duracion_min, v_serv.buffer_min, v_serv.precio,
      'confirmada', 'panel', left(nullif(trim(p_notas_internas), ''), 500)
    )
    returning id into v_cita;
  exception when exclusion_violation then
    raise exception 'HORARIO_NO_DISPONIBLE' using errcode = 'P0001';
  end;

  return v_cita;
end;
$$;

-- ---------------------------------------------------------------------
-- cambiar_estado_cita: máquina de estados validada
--   pendiente  -> confirmada | cancelada_negocio
--   confirmada -> completada | no_asistio | cancelada_negocio
--   (resto: estados finales)
-- ---------------------------------------------------------------------
create or replace function public.cambiar_estado_cita(
  p_cita_id uuid,
  p_estado  public.estado_cita,
  p_motivo  text default null
)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_cita public.citas;
begin
  select * into v_cita from public.citas where id = p_cita_id for update;

  if not found
     or v_cita.negocio_id not in (select private.mis_negocios())
     or not private.negocio_operativo(v_cita.negocio_id) then
    raise exception 'NO_AUTORIZADO' using errcode = '42501';
  end if;

  if not (
       (v_cita.estado = 'pendiente'  and p_estado in ('confirmada', 'cancelada_negocio'))
    or (v_cita.estado = 'confirmada' and p_estado in ('completada', 'no_asistio', 'cancelada_negocio'))
  ) then
    raise exception 'TRANSICION_INVALIDA' using errcode = 'P0001';
  end if;

  update public.citas
  set estado = p_estado,
      cancelada_en = case when p_estado = 'cancelada_negocio' then now() else cancelada_en end,
      motivo_cancelacion = case when p_estado = 'cancelada_negocio'
                                then left(nullif(trim(p_motivo), ''), 200)
                                else motivo_cancelacion end
  where id = p_cita_id;
end;
$$;

-- ---------------------------------------------------------------------
-- resumen_panel: métricas del día (SECURITY INVOKER: respeta RLS)
-- ---------------------------------------------------------------------
create or replace function public.resumen_panel(p_negocio_id uuid, p_fecha date)
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
  with n as (select zona_horaria from public.negocios where id = p_negocio_id),
  dia as (
    select c.*
    from public.citas c cross join n
    where c.negocio_id = p_negocio_id
      and (c.inicio_ts at time zone n.zona_horaria)::date = p_fecha
  )
  select jsonb_build_object(
    'total',            count(*),
    'pendientes',       count(*) filter (where estado = 'pendiente'),
    'confirmadas',      count(*) filter (where estado = 'confirmada'),
    'completadas',      count(*) filter (where estado = 'completada'),
    'canceladas',       count(*) filter (where estado in ('cancelada_cliente', 'cancelada_negocio')),
    'no_asistio',       count(*) filter (where estado = 'no_asistio'),
    'ingreso_estimado', coalesce(sum(precio_congelado) filter (where estado in ('pendiente', 'confirmada', 'completada')), 0),
    'ingreso_real',     coalesce(sum(precio_congelado) filter (where estado = 'completada'), 0)
  )
  from dia;
$$;

revoke all on function
  public.verificar_slug(text),
  public.registrar_negocio(text, text, text, text),
  public.guardar_horario_semanal(uuid, jsonb),
  public.crear_cita_manual(uuid, uuid, uuid, timestamptz, text, text, text),
  public.cambiar_estado_cita(uuid, public.estado_cita, text),
  public.resumen_panel(uuid, date)
from public;

grant execute on function
  public.verificar_slug(text),
  public.registrar_negocio(text, text, text, text),
  public.guardar_horario_semanal(uuid, jsonb),
  public.crear_cita_manual(uuid, uuid, uuid, timestamptz, text, text, text),
  public.cambiar_estado_cita(uuid, public.estado_cita, text),
  public.resumen_panel(uuid, date)
to authenticated;
