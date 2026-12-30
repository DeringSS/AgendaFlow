-- =====================================================================
-- AgendaFlow · 21 · Fase 4 (parte 2): adelantos/señas (ONVO Pay),
--                   multi-sucursal y marca blanca
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Marca blanca en public.negocios
-- ---------------------------------------------------------------------
alter table public.negocios
  add column if not exists ocultar_branding boolean not null default false;

grant update (ocultar_branding) on public.negocios to authenticated;

-- ---------------------------------------------------------------------
-- 2) Configuración de adelanto/seña en public.servicios
-- ---------------------------------------------------------------------
alter table public.servicios
  add column if not exists requiere_adelanto boolean not null default false,
  add column if not exists adelanto_tipo text not null default 'fijo'
    check (adelanto_tipo in ('fijo', 'porcentaje')),
  add column if not exists adelanto_valor numeric(10, 2) not null default 0
    check (adelanto_valor >= 0);

alter table public.servicios drop constraint if exists servicios_adelanto_valido_chk;
alter table public.servicios
  add constraint servicios_adelanto_valido_chk
  check (adelanto_tipo <> 'porcentaje' or adelanto_valor <= 100);

-- ---------------------------------------------------------------------
-- 3) Adelantos y reserva temporal en public.citas + tabla pagos_cita
-- ---------------------------------------------------------------------
alter table public.citas
  add column if not exists adelanto_requerido numeric(10, 2) not null default 0
    check (adelanto_requerido >= 0),
  add column if not exists adelanto_pagado numeric(10, 2) not null default 0
    check (adelanto_pagado >= 0),
  add column if not exists expira_pago_en timestamptz;

alter table public.citas drop constraint if exists citas_sin_solapamiento;
alter table public.citas
  add constraint citas_sin_solapamiento exclude using gist (
    profesional_id with =,
    tstzrange(inicio_ts, ocupado_hasta, '[)') with &&
  ) where (estado in ('pendiente', 'confirmada', 'pendiente_pago'));

create index if not exists citas_pendiente_pago_expira_idx
  on public.citas (expira_pago_en)
  where estado = 'pendiente_pago';

create table if not exists public.pagos_cita (
  id                         uuid primary key default gen_random_uuid(),
  negocio_id                 uuid not null references public.negocios (id) on delete cascade,
  cita_id                    uuid not null references public.citas (id) on delete cascade,
  monto                      numeric(10, 2) not null check (monto > 0),
  moneda                     text not null default 'CRC',
  provider                   text not null default 'onvo',
  metodo                     text not null default 'tarjeta',
  provider_payment_intent_id text unique,
  estado                     text not null default 'pendiente'
                               check (estado in ('pendiente', 'pagado', 'fallido', 'expirado', 'reembolsado')),
  pagado_en                  timestamptz,
  created_at                 timestamptz not null default now()
);

create index if not exists pagos_cita_negocio_idx
  on public.pagos_cita (negocio_id, created_at desc);

create index if not exists pagos_cita_cita_idx
  on public.pagos_cita (cita_id);

alter table public.pagos_cita enable row level security;
revoke all on public.pagos_cita from anon, authenticated;
grant select on public.pagos_cita to authenticated;

drop policy if exists pagos_cita_select on public.pagos_cita;
create policy pagos_cita_select on public.pagos_cita
  for select to authenticated
  using (
    negocio_id in (select private.mis_negocios_admin())
    or (select private.es_super_admin())
  );

-- ---------------------------------------------------------------------
-- 4) Liberación automática de reservas pendiente_pago expiradas
-- ---------------------------------------------------------------------
create or replace function private.liberar_citas_pendientes_pago()
returns integer
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with expiradas as (
    update public.citas
    set estado = 'cancelada_cliente',
        cancelada_en = now(),
        motivo_cancelacion = 'Tiempo límite de pago de adelanto expirado'
    where estado = 'pendiente_pago'
      and expira_pago_en is not null
      and expira_pago_en <= now()
    returning id
  ),
  marcar_pagos as (
    update public.pagos_cita pc
    set estado = 'expirado'
    from expiradas e
    where pc.cita_id = e.id
      and pc.estado = 'pendiente'
  )
  select count(*)::integer into v_count from expiradas;

  return coalesce(v_count, 0);
end;
$$;

revoke all on function private.liberar_citas_pendientes_pago() from public;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'liberar-citas-pendientes-pago') then
      perform cron.unschedule('liberar-citas-pendientes-pago');
    end if;

    perform cron.schedule(
      'liberar-citas-pendientes-pago',
      '*/5 * * * *',
      $job$select private.liberar_citas_pendientes_pago();$job$
    );
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 5) Motor de disponibilidad y RPCs públicas actualizadas
-- ---------------------------------------------------------------------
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
        and ct.estado in ('pendiente', 'confirmada', 'pendiente_pago')
        and (ct.estado <> 'pendiente_pago' or ct.expira_pago_en is null or ct.expira_pago_en > now())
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

-- obtener_portal: incluir ocultar_branding + campos de adelanto en servicios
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
      'ocultar_branding', v_neg.ocultar_branding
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

-- crear_cita_publica: soporta adelanto/seña temporal (15 min)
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
  v_adelanto    numeric(10, 2) := 0;
  v_estado      public.estado_cita;
  v_expira      timestamptz := null;
begin
  -- Liberar reservas pendiente_pago ya expiradas antes de validar disponibilidad
  perform private.liberar_citas_pendientes_pago();

  select * into v_neg from public.negocios where id = private.negocio_publico_id(p_slug);
  if not found then
    raise exception 'NEGOCIO_NO_DISPONIBLE' using errcode = 'P0001';
  end if;

  if v_whatsapp ~ '^[0-9]{8}$' then
    v_whatsapp := '+506' || v_whatsapp;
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
      and c.estado in ('pendiente', 'confirmada', 'pendiente_pago') and c.inicio_ts > now()
  ) >= 3 then
    raise exception 'LIMITE_CITAS_ALCANZADO' using errcode = 'P0001';
  end if;

  select s.profesional_id into v_profesional
  from private.calcular_slots(
         v_neg.id, v_serv.id, p_profesional_id,
         (p_inicio at time zone v_neg.zona_horaria)::date
       ) s
  where s.inicio = p_inicio
  order by (
    select count(*) from public.citas c
    where c.profesional_id = s.profesional_id
      and c.estado in ('pendiente', 'confirmada', 'pendiente_pago')
      and (c.inicio_ts at time zone v_neg.zona_horaria)::date = (p_inicio at time zone v_neg.zona_horaria)::date
  ), s.profesional_id
  limit 1;

  if v_profesional is null then
    raise exception 'HORARIO_NO_DISPONIBLE' using errcode = 'P0001';
  end if;

  -- Calcular adelanto/seña del servicio (siempre desde BD)
  if v_serv.requiere_adelanto and v_serv.adelanto_valor > 0 and v_serv.precio > 0 then
    if v_serv.adelanto_tipo = 'porcentaje' then
      v_adelanto := round((v_serv.precio * v_serv.adelanto_valor) / 100.0, 2);
    else
      v_adelanto := least(v_serv.precio, v_serv.adelanto_valor);
    end if;
  end if;

  if v_adelanto > 0 then
    v_estado := 'pendiente_pago'::public.estado_cita;
    v_expira := now() + interval '15 minutes';
  else
    v_estado := case when v_neg.confirmacion_automatica
                     then 'confirmada'::public.estado_cita
                     else 'pendiente'::public.estado_cita end;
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
      estado, origen, notas_cliente,
      adelanto_requerido, adelanto_pagado, expira_pago_en
    ) values (
      v_neg.id, v_profesional, v_serv.id, v_cliente,
      p_inicio,
      p_inicio + make_interval(mins => v_serv.duracion_min),
      p_inicio + make_interval(mins => v_serv.duracion_min + v_serv.buffer_min),
      v_serv.nombre, v_serv.duracion_min, v_serv.buffer_min, v_serv.precio,
      v_estado, 'portal_publico', nullif(trim(p_notas), ''),
      v_adelanto, 0, v_expira
    )
    returning * into v_cita;
  exception when exclusion_violation then
    raise exception 'HORARIO_NO_DISPONIBLE' using errcode = 'P0001';
  end;

  return jsonb_build_object(
    'token', v_cita.token_acceso,
    'estado', v_cita.estado,
    'inicio', v_cita.inicio_ts,
    'fin', v_cita.fin_ts,
    'servicio', v_cita.servicio_nombre_snapshot,
    'precio', v_cita.precio_congelado,
    'profesional', (select nombre from public.profesionales where id = v_profesional),
    'adelanto_requerido', v_cita.adelanto_requerido,
    'expira_pago_en', v_cita.expira_pago_en,
    'requiere_pago', (v_cita.adelanto_requerido > 0)
  );
end;
$$;

-- obtener_cita_por_token: conserva campos F2/F3 + agrega adelanto y ocultar_branding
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
      'ocultar_branding', n.ocultar_branding
    )
  )
  from public.citas c
  join public.negocios n      on n.id = c.negocio_id
  join public.clientes cl     on cl.id = c.cliente_id
  join public.profesionales p on p.id = c.profesional_id
  where c.token_acceso = p_token;
$$;

-- cancelar_cita_por_token: permitir cancelar reservas pendiente_pago sin plazo mínimo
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

  if v_cita.estado not in ('pendiente', 'confirmada', 'pendiente_pago') then
    raise exception 'CITA_NO_CANCELABLE' using errcode = 'P0001';
  end if;

  if v_cita.estado <> 'pendiente_pago'
     and v_cita.inicio_ts - make_interval(hours => v_limite) <= now() then
    raise exception 'FUERA_DE_PLAZO_CANCELACION' using errcode = 'P0001';
  end if;

  update public.citas
  set estado = 'cancelada_cliente',
      cancelada_en = now(),
      expira_pago_en = null,
      motivo_cancelacion = left(nullif(trim(p_motivo), ''), 200)
  where id = v_cita.id;

  update public.pagos_cita
  set estado = 'expirado'
  where cita_id = v_cita.id and estado = 'pendiente';

  perform private.notificar_lista_espera_por_cita(v_cita);

  return public.obtener_cita_por_token(p_token);
end;
$$;

-- cambiar_estado_cita: permitir pendiente_pago -> confirmada | cancelada_negocio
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

  if v_cita.negocio_id not in (select private.mis_negocios_admin())
     and v_cita.profesional_id is distinct from private.mi_profesional_id(v_cita.negocio_id) then
    raise exception 'NO_AUTORIZADO' using errcode = '42501';
  end if;

  if not (
       (v_cita.estado in ('pendiente', 'pendiente_pago') and p_estado in ('confirmada', 'cancelada_negocio'))
    or (v_cita.estado = 'confirmada' and p_estado in ('completada', 'no_asistio', 'cancelada_negocio'))
  ) then
    raise exception 'TRANSICION_INVALIDA' using errcode = 'P0001';
  end if;

  update public.citas
  set estado = p_estado,
      expira_pago_en = case when p_estado in ('confirmada', 'cancelada_negocio') then null else expira_pago_en end,
      cancelada_en = case when p_estado = 'cancelada_negocio' then now() else cancelada_en end,
      motivo_cancelacion = case when p_estado = 'cancelada_negocio'
                                then left(nullif(trim(p_motivo), ''), 200)
                                else motivo_cancelacion end
  where id = p_cita_id;

  if p_estado = 'cancelada_negocio' then
    perform private.notificar_lista_espera_por_cita(v_cita);
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 6) RPCs internas (exclusivas service_role) para pagos de adelanto
-- ---------------------------------------------------------------------
create or replace function public.obtener_cita_pago_interno(p_token text)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'cita_id', c.id,
    'negocio_id', c.negocio_id,
    'negocio_nombre', n.nombre,
    'negocio_slug', n.slug,
    'moneda', n.moneda,
    'servicio', c.servicio_nombre_snapshot,
    'estado', c.estado,
    'adelanto_requerido', c.adelanto_requerido,
    'adelanto_pagado', c.adelanto_pagado,
    'expira_pago_en', c.expira_pago_en,
    'cliente_nombre', cl.nombre,
    'cliente_whatsapp', cl.whatsapp,
    'cliente_email', cl.email,
    'token_acceso', c.token_acceso
  )
  from public.citas c
  join public.negocios n  on n.id = c.negocio_id
  join public.clientes cl on cl.id = c.cliente_id
  where c.token_acceso = p_token;
$$;

create or replace function public.confirmar_pago_cita_webhook(
  p_cita_id           uuid,
  p_negocio_id        uuid,
  p_monto             numeric,
  p_moneda            text,
  p_metodo            text,
  p_payment_intent_id text
)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_cita public.citas;
  v_auto boolean;
  v_next public.estado_cita;
begin
  select * into v_cita
  from public.citas
  where id = p_cita_id and negocio_id = p_negocio_id
  for update;

  if not found then
    raise exception 'CITA_NO_ENCONTRADA' using errcode = 'P0001';
  end if;

  select confirmacion_automatica into v_auto
  from public.negocios
  where id = p_negocio_id;

  insert into public.pagos_cita (
    negocio_id, cita_id, monto, moneda, provider, metodo,
    provider_payment_intent_id, estado, pagado_en
  ) values (
    p_negocio_id, p_cita_id, p_monto, upper(coalesce(nullif(trim(p_moneda), ''), 'CRC')),
    'onvo', coalesce(nullif(trim(p_metodo), ''), 'tarjeta'),
    p_payment_intent_id, 'pagado', now()
  )
  on conflict (provider_payment_intent_id) do update
    set estado = 'pagado',
        pagado_en = coalesce(public.pagos_cita.pagado_en, now());

  v_next := case
    when v_cita.estado = 'pendiente_pago' then
      case when coalesce(v_auto, true) then 'confirmada'::public.estado_cita
           else 'pendiente'::public.estado_cita end
    else v_cita.estado
  end;

  update public.citas
  set adelanto_pagado = greatest(adelanto_pagado, p_monto),
      expira_pago_en = null,
      estado = v_next
  where id = p_cita_id;

  return jsonb_build_object(
    'ok', true,
    'cita_id', p_cita_id,
    'estado', v_next
  );
end;
$$;

revoke all on function
  public.obtener_cita_pago_interno(text),
  public.confirmar_pago_cita_webhook(uuid, uuid, numeric, text, text, text)
from public, anon, authenticated;

grant execute on function
  public.obtener_cita_pago_interno(text),
  public.confirmar_pago_cita_webhook(uuid, uuid, numeric, text, text, text)
to service_role;

-- ---------------------------------------------------------------------
-- 7) Multi-sucursal: crear_sucursal para owner existente
-- ---------------------------------------------------------------------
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

revoke all on function public.crear_sucursal(text, text, text, text) from public;
grant execute on function public.crear_sucursal(text, text, text, text) to authenticated;
