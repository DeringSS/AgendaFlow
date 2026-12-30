-- =====================================================================
-- AgendaFlow · 22 · Fase 5: matriz comercial de 3 planes (3 / 7 / 15),
--                   feature gating en BD y downgrade seguro
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Matriz final de 3 planes (6 registros: mensual / anual)
-- ---------------------------------------------------------------------
insert into public.planes (
  codigo, nombre, precio, moneda, duracion_dias, max_profesionales, activo, tier, ciclo, features
) values
  (
    'basico_mensual',
    'Básico Mensual',
    7900,
    'CRC',
    30,
    3,
    true,
    'basico',
    'mensual',
    jsonb_build_object(
      'portal_publico', true,
      'qr_descargable', true,
      'reprogramacion_token', true,
      'login_profesional', false,
      'recordatorios_email', false,
      'reportes_completos', false,
      'lista_espera', false,
      'resenas_verificadas', false,
      'adelantos_onvo', false,
      'multi_sucursal', false,
      'marca_blanca', false,
      'recordatorios_whatsapp_api', false
    )
  ),
  (
    'basico_anual',
    'Básico Anual',
    79000,
    'CRC',
    365,
    3,
    true,
    'basico',
    'anual',
    jsonb_build_object(
      'portal_publico', true,
      'qr_descargable', true,
      'reprogramacion_token', true,
      'login_profesional', false,
      'recordatorios_email', false,
      'reportes_completos', false,
      'lista_espera', false,
      'resenas_verificadas', false,
      'adelantos_onvo', false,
      'multi_sucursal', false,
      'marca_blanca', false,
      'recordatorios_whatsapp_api', false
    )
  ),
  (
    'profesional_mensual',
    'Profesional Mensual',
    14900,
    'CRC',
    30,
    7,
    true,
    'profesional',
    'mensual',
    jsonb_build_object(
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
      'marca_blanca', false,
      'recordatorios_whatsapp_api', false
    )
  ),
  (
    'profesional_anual',
    'Profesional Anual',
    149000,
    'CRC',
    365,
    7,
    true,
    'profesional',
    'anual',
    jsonb_build_object(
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
      'marca_blanca', false,
      'recordatorios_whatsapp_api', false
    )
  ),
  (
    'pro_mensual',
    'Estudio Pro Mensual',
    24900,
    'CRC',
    30,
    15,
    true,
    'pro',
    'mensual',
    jsonb_build_object(
      'portal_publico', true,
      'qr_descargable', true,
      'reprogramacion_token', true,
      'login_profesional', true,
      'recordatorios_email', true,
      'reportes_completos', true,
      'lista_espera', true,
      'resenas_verificadas', true,
      'adelantos_onvo', true,
      'multi_sucursal', true,
      'marca_blanca', true,
      'recordatorios_whatsapp_api', true
    )
  ),
  (
    'pro_anual',
    'Estudio Pro Anual',
    249000,
    'CRC',
    365,
    15,
    true,
    'pro',
    'anual',
    jsonb_build_object(
      'portal_publico', true,
      'qr_descargable', true,
      'reprogramacion_token', true,
      'login_profesional', true,
      'recordatorios_email', true,
      'reportes_completos', true,
      'lista_espera', true,
      'resenas_verificadas', true,
      'adelantos_onvo', true,
      'multi_sucursal', true,
      'marca_blanca', true,
      'recordatorios_whatsapp_api', true
    )
  )
on conflict (codigo) do update set
  nombre            = excluded.nombre,
  precio            = excluded.precio,
  moneda            = excluded.moneda,
  duracion_dias     = excluded.duracion_dias,
  max_profesionales = excluded.max_profesionales,
  activo            = excluded.activo,
  tier              = excluded.tier,
  ciclo             = excluded.ciclo,
  features          = excluded.features;

-- Migrar suscripciones que aún apunten a los códigos legacy y desactivarlos sin borrar
update public.suscripciones s
set plan_id = (select id from public.planes where codigo = 'profesional_mensual')
where s.plan_id in (select id from public.planes where codigo = 'mensual');

update public.suscripciones s
set plan_id = (select id from public.planes where codigo = 'profesional_anual')
where s.plan_id in (select id from public.planes where codigo = 'anual');

update public.planes
set activo = false
where codigo in ('mensual', 'anual');

-- ---------------------------------------------------------------------
-- 2) Feature gating en RPCs y triggers (PLAN_NO_INCLUYE_FUNCION)
-- ---------------------------------------------------------------------

-- Invitaciones / login individual por profesional
create or replace function public.crear_invitacion_profesional(
  p_negocio_id     uuid,
  p_profesional_id uuid,
  p_email          text
)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_prof  public.profesionales;
  v_inv   public.invitaciones_miembro;
begin
  if p_negocio_id not in (select private.mis_negocios_gestionables()) then
    raise exception 'NO_AUTORIZADO' using errcode = '42501';
  end if;

  if not private.negocio_tiene_feature(p_negocio_id, 'login_profesional') then
    raise exception 'PLAN_NO_INCLUYE_FUNCION' using errcode = 'P0001';
  end if;

  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 160 then
    raise exception 'DATOS_INVALIDOS' using errcode = 'P0001';
  end if;

  select * into v_prof
  from public.profesionales
  where id = p_profesional_id and negocio_id = p_negocio_id;

  if not found then
    raise exception 'PROFESIONAL_NO_DISPONIBLE' using errcode = 'P0001';
  end if;

  if v_prof.user_id is not null then
    raise exception 'PROFESIONAL_YA_VINCULADO' using errcode = 'P0001';
  end if;

  update public.invitaciones_miembro
  set estado = 'revocada'
  where profesional_id = p_profesional_id
    and estado = 'pendiente';

  insert into public.invitaciones_miembro (
    negocio_id, profesional_id, email, creada_por
  ) values (
    p_negocio_id, p_profesional_id, v_email, (select auth.uid())
  )
  returning * into v_inv;

  return jsonb_build_object(
    'id', v_inv.id,
    'token', v_inv.token,
    'email', v_inv.email,
    'estado', v_inv.estado,
    'expira_en', v_inv.expira_en,
    'profesional_id', v_prof.id,
    'profesional_nombre', v_prof.nombre
  );
end;
$$;

-- Reportes completos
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
  v_tz       text;
  v_resumen  jsonb;
  v_por_prof jsonb;
  v_por_serv jsonb;
  v_por_dia  jsonb;
begin
  if not private.negocio_tiene_feature(p_negocio_id, 'reportes_completos') then
    raise exception 'PLAN_NO_INCLUYE_FUNCION' using errcode = 'P0001';
  end if;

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

-- Lista de espera
create or replace function public.unirse_lista_espera(
  p_slug           text,
  p_servicio_id    uuid,
  p_fecha          date,
  p_nombre         text,
  p_whatsapp       text,
  p_profesional_id uuid default null,
  p_email          text default null,
  p_notas          text default null
)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_neg      public.negocios;
  v_serv     public.servicios;
  v_entry    public.lista_espera;
  v_nombre   text := trim(coalesce(p_nombre, ''));
  v_whatsapp text := regexp_replace(coalesce(p_whatsapp, ''), '[\s\-\(\)]', '', 'g');
  v_email    text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_hoy      date;
begin
  select * into v_neg from public.negocios where id = private.negocio_publico_id(p_slug);
  if not found then
    raise exception 'NEGOCIO_NO_DISPONIBLE' using errcode = 'P0001';
  end if;

  if not private.negocio_tiene_feature(v_neg.id, 'lista_espera') then
    raise exception 'PLAN_NO_INCLUYE_FUNCION' using errcode = 'P0001';
  end if;

  if v_whatsapp ~ '^[0-9]{8}$' then
    v_whatsapp := '+506' || v_whatsapp;
  end if;

  v_hoy := (now() at time zone v_neg.zona_horaria)::date;

  if char_length(v_nombre) not between 2 and 80
     or v_whatsapp !~ '^\+[1-9][0-9]{7,14}$'
     or (v_email is not null and (v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 160))
     or char_length(coalesce(p_notas, '')) > 300
     or p_fecha is null
     or p_fecha < v_hoy
     or p_fecha > v_hoy + v_neg.ventana_reserva_dias then
    raise exception 'DATOS_INVALIDOS' using errcode = 'P0001';
  end if;

  select * into v_serv
  from public.servicios
  where id = p_servicio_id and negocio_id = v_neg.id and activo;
  if not found then
    raise exception 'SERVICIO_NO_DISPONIBLE' using errcode = 'P0001';
  end if;

  if p_profesional_id is not null and not exists (
    select 1 from public.profesionales
    where id = p_profesional_id and negocio_id = v_neg.id and activo
  ) then
    raise exception 'PROFESIONAL_NO_DISPONIBLE' using errcode = 'P0001';
  end if;

  begin
    insert into public.lista_espera (
      negocio_id, servicio_id, profesional_id, fecha_deseada,
      nombre, whatsapp, email, notas
    ) values (
      v_neg.id, v_serv.id, p_profesional_id, p_fecha,
      v_nombre, v_whatsapp, v_email, nullif(trim(coalesce(p_notas, '')), '')
    )
    returning * into v_entry;
  exception when unique_violation then
    raise exception 'YA_EN_LISTA_ESPERA' using errcode = 'P0001';
  end;

  return jsonb_build_object(
    'id', v_entry.id,
    'fecha_deseada', v_entry.fecha_deseada,
    'estado', v_entry.estado,
    'servicio', v_serv.nombre,
    'negocio_nombre', v_neg.nombre
  );
end;
$$;

-- Reseñas verificadas
create or replace function public.crear_resena_por_token(
  p_token        text,
  p_calificacion integer,
  p_comentario   text default null
)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_cita       public.citas;
  v_cliente    text;
  v_comentario text := nullif(trim(coalesce(p_comentario, '')), '');
begin
  select * into v_cita
  from public.citas
  where token_acceso = p_token
  for update;

  if not found then
    raise exception 'CITA_NO_ENCONTRADA' using errcode = 'P0001';
  end if;

  if not private.negocio_tiene_feature(v_cita.negocio_id, 'resenas_verificadas') then
    raise exception 'PLAN_NO_INCLUYE_FUNCION' using errcode = 'P0001';
  end if;

  if v_cita.estado <> 'completada' then
    raise exception 'CITA_NO_RESENABLE' using errcode = 'P0001';
  end if;

  if p_calificacion is null or p_calificacion not between 1 and 5
     or char_length(coalesce(v_comentario, '')) > 400 then
    raise exception 'DATOS_INVALIDOS' using errcode = 'P0001';
  end if;

  select nombre into v_cliente
  from public.clientes
  where id = v_cita.cliente_id;

  begin
    insert into public.resenas (
      negocio_id, cita_id, profesional_id, servicio_id,
      cliente_nombre, calificacion, comentario
    ) values (
      v_cita.negocio_id, v_cita.id, v_cita.profesional_id, v_cita.servicio_id,
      coalesce(v_cliente, 'Cliente'), p_calificacion::smallint, v_comentario
    );
  exception when unique_violation then
    raise exception 'RESENA_YA_EXISTE' using errcode = 'P0001';
  end;

  return public.obtener_cita_por_token(p_token);
end;
$$;

-- Multi-sucursal: requiere feature multi_sucursal si el owner ya posee un negocio
create or replace function public.crear_sucursal(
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
  v_slug    text := lower(trim(coalesce(p_slug, '')));
begin
  if v_uid is null then
    raise exception 'NO_AUTENTICADO' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.miembros_negocio where user_id = v_uid and rol = 'owner' and activo
  ) and not exists (
    select 1
    from public.miembros_negocio m
    where m.user_id = v_uid
      and m.rol = 'owner'
      and m.activo
      and private.negocio_tiene_feature(m.negocio_id, 'multi_sucursal')
  ) then
    raise exception 'PLAN_NO_INCLUYE_FUNCION' using errcode = 'P0001';
  end if;

  if v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(v_slug) not between 3 and 50 then
    raise exception 'DATOS_INVALIDOS' using errcode = 'P0001';
  end if;

  if v_slug in ('admin', 'api', 'app', 'auth', 'b', 'cita', 'demo', 'login',
                'onboarding', 'panel', 'registro', 'superadmin', 'soporte', 'www', 'invitacion') then
    raise exception 'SLUG_NO_DISPONIBLE' using errcode = 'P0001';
  end if;

  begin
    insert into public.negocios (nombre, slug, whatsapp)
    values (trim(p_nombre), v_slug, nullif(trim(p_whatsapp), ''))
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

-- Trigger de feature gating para adelantos ONVO en servicios
create or replace function private.validar_features_servicio()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.requiere_adelanto and not private.negocio_tiene_feature(new.negocio_id, 'adelantos_onvo') then
    raise exception 'PLAN_NO_INCLUYE_FUNCION' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function private.validar_features_servicio() from public;

drop trigger if exists validar_features_servicio on public.servicios;
create trigger validar_features_servicio
  before insert or update of requiere_adelanto on public.servicios
  for each row execute function private.validar_features_servicio();

-- Trigger de feature gating para marca blanca en negocios
create or replace function private.validar_features_negocio()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.ocultar_branding
     and (tg_op = 'INSERT' or old.ocultar_branding is distinct from true)
     and not private.negocio_tiene_feature(new.id, 'marca_blanca') then
    raise exception 'PLAN_NO_INCLUYE_FUNCION' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function private.validar_features_negocio() from public;

drop trigger if exists validar_features_negocio on public.negocios;
create trigger validar_features_negocio
  before update of ocultar_branding on public.negocios
  for each row execute function private.validar_features_negocio();

-- Reflejar marca blanca solo si el plan actual sigue incluyendo marca_blanca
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
    return null;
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
      'ventana_reserva_dias', v_neg.ventana_reserva_dias,
      'ocultar_branding', (v_neg.ocultar_branding and private.negocio_tiene_feature(v_neg.id, 'marca_blanca'))
    ),
    'servicios', case when not v_operativo then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id,
               'nombre', s.nombre,
               'descripcion', s.descripcion,
               'duracion_min', s.duracion_min,
               'precio', s.precio,
               'requiere_adelanto', s.requiere_adelanto,
               'adelanto_tipo', s.adelanto_tipo,
               'adelanto_valor', s.adelanto_valor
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
    ), '[]'::jsonb) end,
    'resenas_resumen', (
      select jsonb_build_object(
        'promedio', coalesce(round(avg(r.calificacion)::numeric, 1), 0),
        'total', count(*)
      )
      from public.resenas r
      where r.negocio_id = v_neg.id and r.visible
    ),
    'resenas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id,
        'cliente_nombre', r.cliente_nombre,
        'calificacion', r.calificacion,
        'comentario', r.comentario,
        'profesional_nombre', p.nombre,
        'servicio_nombre', s.nombre,
        'created_at', r.created_at
      ) order by r.created_at desc)
      from (
        select *
        from public.resenas
        where negocio_id = v_neg.id and visible
        order by created_at desc
        limit 6
      ) r
      left join public.profesionales p on p.id = r.profesional_id
      left join public.servicios s     on s.id = r.servicio_id
    ), '[]'::jsonb)
  );
end;
$$;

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
    'adelanto_requerido', c.adelanto_requerido,
    'adelanto_pagado', c.adelanto_pagado,
    'expira_pago_en', c.expira_pago_en,
    'cliente_nombre', cl.nombre,
    'profesional_id', c.profesional_id,
    'profesional', p.nombre,
    'reprogramaciones_count', c.reprogramaciones_count,
    'puede_cancelar',
      c.estado = 'pendiente_pago'
      or (
        c.estado in ('pendiente', 'confirmada')
        and c.inicio_ts - make_interval(hours => n.cancelacion_limite_horas) > now()
      ),
    'puede_reprogramar',
      c.estado in ('pendiente', 'confirmada')
      and c.reprogramaciones_count < 3
      and c.inicio_ts - make_interval(hours => n.cancelacion_limite_horas) > now(),
    'puede_resenar',
      c.estado = 'completada'
      and private.negocio_tiene_feature(c.negocio_id, 'resenas_verificadas')
      and not exists (select 1 from public.resenas r where r.cita_id = c.id),
    'resena', (
      select jsonb_build_object(
        'calificacion', r.calificacion,
        'comentario', r.comentario,
        'created_at', r.created_at
      )
      from public.resenas r
      where r.cita_id = c.id
    ),
    'negocio', jsonb_build_object(
      'slug', n.slug, 'nombre', n.nombre, 'logo_url', n.logo_url,
      'whatsapp', n.whatsapp, 'direccion', n.direccion,
      'google_maps_url', n.google_maps_url, 'color_primario', n.color_primario,
      'moneda', n.moneda, 'zona_horaria', n.zona_horaria,
      'cancelacion_limite_horas', n.cancelacion_limite_horas,
      'ventana_reserva_dias', n.ventana_reserva_dias,
      'ocultar_branding', (n.ocultar_branding and private.negocio_tiene_feature(n.id, 'marca_blanca'))
    )
  )
  from public.citas c
  join public.negocios n      on n.id = c.negocio_id
  join public.clientes cl     on cl.id = c.cliente_id
  join public.profesionales p on p.id = c.profesional_id
  where c.token_acceso = p_token;
$$;

-- ---------------------------------------------------------------------
-- 3) Helper de validación de downgrade seguro
-- ---------------------------------------------------------------------
create or replace function public.verificar_cambio_plan(
  p_negocio_id uuid,
  p_plan_id    uuid
)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_max     integer;
  v_activos integer;
begin
  if p_negocio_id not in (select private.mis_negocios_admin())
     and not (select private.es_super_admin()) then
    raise exception 'NO_AUTORIZADO' using errcode = '42501';
  end if;

  select max_profesionales into v_max
  from public.planes
  where id = p_plan_id and activo;

  if not found then
    raise exception 'PLAN_NO_ENCONTRADO' using errcode = 'P0001';
  end if;

  select count(*)::integer into v_activos
  from public.profesionales
  where negocio_id = p_negocio_id and activo;

  return jsonb_build_object(
    'permitido', (v_max is null or v_activos <= v_max),
    'profesionales_activos', v_activos,
    'max_profesionales', v_max,
    'excedente', case when v_max is null then 0 else greatest(0, v_activos - v_max) end
  );
end;
$$;

revoke all on function public.verificar_cambio_plan(uuid, uuid) from public;
grant execute on function public.verificar_cambio_plan(uuid, uuid) to authenticated;
