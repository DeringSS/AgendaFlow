-- =====================================================================
-- AgendaFlow · 19 · Fase 3: rol profesional e invitaciones, recordatorios
--                   automáticos, lista de espera y reseñas verificadas
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Helper de profesional vinculado y aislamiento RLS por rol
-- ---------------------------------------------------------------------
create or replace function private.mi_profesional_id(p_negocio uuid)
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select p.id
  from public.profesionales p
  where p.negocio_id = p_negocio
    and p.user_id = (select auth.uid())
    and p.activo
  limit 1;
$$;

revoke all on function private.mi_profesional_id(uuid) from public;
grant execute on function private.mi_profesional_id(uuid) to authenticated;

-- Actualizar RLS de citas: admin/owner ve y edita todas; profesional solo las suyas
drop policy if exists citas_select on public.citas;
create policy citas_select on public.citas
  for select to authenticated
  using (
    (select private.es_super_admin())
    or negocio_id in (select private.mis_negocios_admin())
    or (
      negocio_id in (select private.mis_negocios())
      and profesional_id = (select private.mi_profesional_id(negocio_id))
    )
  );

drop policy if exists citas_update_notas on public.citas;
create policy citas_update_notas on public.citas
  for update to authenticated
  using (
    private.negocio_operativo(negocio_id)
    and (
      negocio_id in (select private.mis_negocios_admin())
      or (
        negocio_id in (select private.mis_negocios())
        and profesional_id = (select private.mi_profesional_id(negocio_id))
      )
    )
  )
  with check (negocio_id in (select private.mis_negocios()));

-- Permitir a rol 'profesional' gestionar SUS propios bloqueos (no globales)
drop policy if exists bloqueos_insert_profesional on public.bloqueos;
create policy bloqueos_insert_profesional on public.bloqueos
  for insert to authenticated
  with check (
    negocio_id in (select private.mis_negocios())
    and private.negocio_operativo(negocio_id)
    and profesional_id is not null
    and profesional_id = (select private.mi_profesional_id(negocio_id))
  );

drop policy if exists bloqueos_update_profesional on public.bloqueos;
create policy bloqueos_update_profesional on public.bloqueos
  for update to authenticated
  using (
    negocio_id in (select private.mis_negocios())
    and private.negocio_operativo(negocio_id)
    and profesional_id is not null
    and profesional_id = (select private.mi_profesional_id(negocio_id))
  )
  with check (
    negocio_id in (select private.mis_negocios())
    and private.negocio_operativo(negocio_id)
    and profesional_id is not null
    and profesional_id = (select private.mi_profesional_id(negocio_id))
  );

drop policy if exists bloqueos_delete_profesional on public.bloqueos;
create policy bloqueos_delete_profesional on public.bloqueos
  for delete to authenticated
  using (
    negocio_id in (select private.mis_negocios())
    and private.negocio_operativo(negocio_id)
    and profesional_id is not null
    and profesional_id = (select private.mi_profesional_id(negocio_id))
  );

-- ---------------------------------------------------------------------
-- 2) Invitaciones de profesionales (public.invitaciones_miembro)
-- ---------------------------------------------------------------------
create table if not exists public.invitaciones_miembro (
  id             uuid primary key default gen_random_uuid(),
  negocio_id     uuid not null references public.negocios (id) on delete cascade,
  profesional_id uuid not null references public.profesionales (id) on delete cascade,
  email          text not null,
  token          text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  estado         text not null default 'pendiente'
                   check (estado in ('pendiente', 'aceptada', 'revocada', 'expirada')),
  expira_en      timestamptz not null default (now() + interval '7 days'),
  creada_por     uuid references auth.users (id) on delete set null,
  aceptada_por   uuid references auth.users (id) on delete set null,
  aceptada_en    timestamptz,
  created_at     timestamptz not null default now()
);

create index if not exists invitaciones_negocio_idx
  on public.invitaciones_miembro (negocio_id, created_at desc);

create index if not exists invitaciones_profesional_idx
  on public.invitaciones_miembro (profesional_id);

create unique index if not exists invitaciones_prof_pendiente_uidx
  on public.invitaciones_miembro (profesional_id)
  where estado = 'pendiente';

alter table public.invitaciones_miembro enable row level security;
revoke all on public.invitaciones_miembro from anon, authenticated;
grant select, update (estado), delete on public.invitaciones_miembro to authenticated;

drop policy if exists invitaciones_select on public.invitaciones_miembro;
create policy invitaciones_select on public.invitaciones_miembro
  for select to authenticated
  using (
    negocio_id in (select private.mis_negocios_admin())
    or (select private.es_super_admin())
  );

drop policy if exists invitaciones_update on public.invitaciones_miembro;
create policy invitaciones_update on public.invitaciones_miembro
  for update to authenticated
  using (negocio_id in (select private.mis_negocios_admin()))
  with check (negocio_id in (select private.mis_negocios_admin()));

drop policy if exists invitaciones_delete on public.invitaciones_miembro;
create policy invitaciones_delete on public.invitaciones_miembro
  for delete to authenticated
  using (negocio_id in (select private.mis_negocios_admin()));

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

create or replace function public.obtener_invitacion_por_token(p_token text)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'estado', case
                when i.estado = 'pendiente' and i.expira_en <= now() then 'expirada'
                else i.estado
              end,
    'expira_en', i.expira_en,
    'email_enmascarado', case
      when strpos(i.email, '@') > 2 then
        left(split_part(i.email, '@', 1), 2)
        || repeat('*', greatest(1, char_length(split_part(i.email, '@', 1)) - 2))
        || '@' || split_part(i.email, '@', 2)
      else
        '*@' || split_part(i.email, '@', 2)
    end,
    'negocio_nombre', n.nombre,
    'negocio_slug', n.slug,
    'profesional_nombre', p.nombre
  )
  from public.invitaciones_miembro i
  join public.negocios n      on n.id = i.negocio_id
  join public.profesionales p on p.id = i.profesional_id
  where i.token = p_token;
$$;

create or replace function public.aceptar_invitacion_profesional(p_token text)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_inv  public.invitaciones_miembro;
  v_prof public.profesionales;
  v_neg  public.negocios;
begin
  if v_uid is null then
    raise exception 'NO_AUTENTICADO' using errcode = '42501';
  end if;

  select * into v_inv
  from public.invitaciones_miembro
  where token = p_token
  for update;

  if not found or v_inv.estado <> 'pendiente' then
    raise exception 'INVITACION_INVALIDA' using errcode = 'P0001';
  end if;

  if v_inv.expira_en <= now() then
    update public.invitaciones_miembro
    set estado = 'expirada'
    where id = v_inv.id;
    raise exception 'INVITACION_EXPIRADA' using errcode = 'P0001';
  end if;

  select * into v_prof
  from public.profesionales
  where id = v_inv.profesional_id
  for update;

  if not found then
    raise exception 'PROFESIONAL_NO_DISPONIBLE' using errcode = 'P0001';
  end if;

  if v_prof.user_id is not null and v_prof.user_id <> v_uid then
    raise exception 'PROFESIONAL_YA_VINCULADO' using errcode = 'P0001';
  end if;

  select * into v_neg
  from public.negocios
  where id = v_inv.negocio_id;

  insert into public.miembros_negocio (negocio_id, user_id, rol, activo)
  values (v_inv.negocio_id, v_uid, 'profesional', true)
  on conflict (negocio_id, user_id) do update set activo = true;

  update public.profesionales
  set user_id = v_uid
  where id = v_inv.profesional_id;

  update public.invitaciones_miembro
  set estado = 'aceptada',
      aceptada_por = v_uid,
      aceptada_en = now()
  where id = v_inv.id;

  return jsonb_build_object(
    'ok', true,
    'negocio_id', v_neg.id,
    'negocio_nombre', v_neg.nombre,
    'profesional_id', v_prof.id
  );
end;
$$;

revoke all on function
  public.crear_invitacion_profesional(uuid, uuid, text),
  public.obtener_invitacion_por_token(text),
  public.aceptar_invitacion_profesional(text)
from public;

grant execute on function
  public.crear_invitacion_profesional(uuid, uuid, text),
  public.aceptar_invitacion_profesional(text)
to authenticated;

grant execute on function
  public.obtener_invitacion_por_token(text)
to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3) Lista de espera (public.lista_espera)
-- ---------------------------------------------------------------------
create table if not exists public.lista_espera (
  id             uuid primary key default gen_random_uuid(),
  negocio_id     uuid not null references public.negocios (id) on delete cascade,
  servicio_id    uuid not null references public.servicios (id) on delete cascade,
  profesional_id uuid references public.profesionales (id) on delete set null,
  fecha_deseada  date not null,
  nombre         text not null check (char_length(trim(nombre)) between 2 and 80),
  whatsapp       text not null check (whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  email          text check (email is null or char_length(email) <= 160),
  notas          text check (notas is null or char_length(notas) <= 300),
  estado         text not null default 'esperando'
                   check (estado in ('esperando', 'notificado', 'reservado', 'expirado')),
  notificado_en  timestamptz,
  created_at     timestamptz not null default now()
);

create index if not exists lista_espera_servicio_idx
  on public.lista_espera (servicio_id);

create index if not exists lista_espera_profesional_idx
  on public.lista_espera (profesional_id);

create index if not exists lista_espera_activos_idx
  on public.lista_espera (negocio_id, fecha_deseada, created_at)
  where estado = 'esperando';

create unique index if not exists lista_espera_dedup_uidx
  on public.lista_espera (negocio_id, servicio_id, fecha_deseada, whatsapp)
  where estado = 'esperando';

alter table public.lista_espera enable row level security;
revoke all on public.lista_espera from anon, authenticated;
grant select, update (estado) on public.lista_espera to authenticated;

drop policy if exists lista_espera_select on public.lista_espera;
create policy lista_espera_select on public.lista_espera
  for select to authenticated
  using (
    negocio_id in (select private.mis_negocios())
    or (select private.es_super_admin())
  );

drop policy if exists lista_espera_update on public.lista_espera;
create policy lista_espera_update on public.lista_espera
  for update to authenticated
  using (negocio_id in (select private.mis_negocios_gestionables()))
  with check (negocio_id in (select private.mis_negocios_gestionables()));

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

revoke all on function
  public.unirse_lista_espera(text, uuid, date, text, text, uuid, text, text)
from public;

grant execute on function
  public.unirse_lista_espera(text, uuid, date, text, text, uuid, text, text)
to anon, authenticated;

-- ---------------------------------------------------------------------
-- 4) Cola de notificaciones y recordatorios automáticos
-- ---------------------------------------------------------------------
create table if not exists public.notificaciones_cita (
  id              uuid primary key default gen_random_uuid(),
  negocio_id      uuid not null references public.negocios (id) on delete cascade,
  cita_id         uuid references public.citas (id) on delete cascade,
  lista_espera_id uuid references public.lista_espera (id) on delete cascade,
  tipo            text not null
                    check (tipo in ('recordatorio_24h', 'recordatorio_2h', 'waitlist_disponible')),
  canal           text not null check (canal in ('email', 'whatsapp')),
  destinatario    text not null,
  mensaje         text,
  estado          text not null default 'pendiente'
                    check (estado in ('pendiente', 'enviada', 'fallida')),
  error_detalle   text,
  enviado_en      timestamptz,
  created_at      timestamptz not null default now()
);

create index if not exists notificaciones_cita_cita_idx
  on public.notificaciones_cita (cita_id)
  where cita_id is not null;

create index if not exists notificaciones_cita_waitlist_idx
  on public.notificaciones_cita (lista_espera_id)
  where lista_espera_id is not null;

create unique index if not exists notificaciones_cita_idemp_uidx
  on public.notificaciones_cita (cita_id, tipo, canal)
  where cita_id is not null and tipo in ('recordatorio_24h', 'recordatorio_2h');

create index if not exists notificaciones_cita_pendientes_idx
  on public.notificaciones_cita (negocio_id, created_at desc)
  where estado = 'pendiente';

create index if not exists notificaciones_cita_negocio_idx
  on public.notificaciones_cita (negocio_id, created_at desc);

alter table public.notificaciones_cita enable row level security;
revoke all on public.notificaciones_cita from anon, authenticated;
grant select on public.notificaciones_cita to authenticated;

drop policy if exists notificaciones_cita_select on public.notificaciones_cita;
create policy notificaciones_cita_select on public.notificaciones_cita
  for select to authenticated
  using (
    negocio_id in (select private.mis_negocios_admin())
    or (select private.es_super_admin())
  );

create or replace function private.notificar_lista_espera_por_cita(p_cita public.citas)
returns integer
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_tz          text;
  v_neg_nombre  text;
  v_fecha_local date;
  v_item        record;
  v_count       integer := 0;
begin
  if p_cita.inicio_ts <= now() then
    return 0;
  end if;

  select zona_horaria, nombre
  into v_tz, v_neg_nombre
  from public.negocios
  where id = p_cita.negocio_id;

  v_fecha_local := (p_cita.inicio_ts at time zone coalesce(v_tz, 'America/Costa_Rica'))::date;

  for v_item in
    select le.*
    from public.lista_espera le
    where le.negocio_id = p_cita.negocio_id
      and le.servicio_id = p_cita.servicio_id
      and le.fecha_deseada = v_fecha_local
      and le.estado = 'esperando'
      and (le.profesional_id is null or le.profesional_id = p_cita.profesional_id)
    order by le.created_at asc
    limit 5
    for update skip locked
  loop
    update public.lista_espera
    set estado = 'notificado',
        notificado_en = now()
    where id = v_item.id;

    insert into public.notificaciones_cita (
      negocio_id, cita_id, lista_espera_id, tipo, canal, destinatario, mensaje, estado
    ) values (
      p_cita.negocio_id,
      p_cita.id,
      v_item.id,
      'waitlist_disponible',
      'whatsapp',
      v_item.whatsapp,
      format('¡Hola %s! Se liberó un espacio en %s para el %s.', v_item.nombre, v_neg_nombre, v_fecha_local::text),
      'pendiente'
    );

    if v_item.email is not null then
      insert into public.notificaciones_cita (
        negocio_id, cita_id, lista_espera_id, tipo, canal, destinatario, mensaje, estado
      ) values (
        p_cita.negocio_id,
        p_cita.id,
        v_item.id,
        'waitlist_disponible',
        'email',
        v_item.email,
        format('¡Hola %s! Se liberó un espacio en %s para el %s.', v_item.nombre, v_neg_nombre, v_fecha_local::text),
        'pendiente'
      );
    end if;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function private.notificar_lista_espera_por_cita(public.citas) from public;

-- Actualizar crear_cita_manual para restringir a profesional solo a su propia agenda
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

  if p_negocio_id not in (select private.mis_negocios_admin())
     and p_profesional_id is distinct from private.mi_profesional_id(p_negocio_id) then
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

-- Actualizar cambiar_estado_cita: valida rol profesional + notifica waitlist al cancelar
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

  if p_estado = 'cancelada_negocio' then
    perform private.notificar_lista_espera_por_cita(v_cita);
  end if;
end;
$$;

-- Actualizar cancelar_cita_por_token para disparar lista de espera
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

  perform private.notificar_lista_espera_por_cita(v_cita);

  return public.obtener_cita_por_token(p_token);
end;
$$;

-- RPC exclusiva de service_role para procesar recordatorios 24h y 2h
create or replace function public.obtener_recordatorios_pendientes()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  with candidatas as (
    select
      c.id as cita_id,
      c.negocio_id,
      n.nombre as negocio_nombre,
      n.slug as negocio_slug,
      n.zona_horaria,
      n.direccion,
      case
        when c.inicio_ts between now() + interval '1 hour' and now() + interval '3 hours'
          then 'recordatorio_2h'
        else 'recordatorio_24h'
      end as tipo,
      c.inicio_ts,
      c.servicio_nombre_snapshot as servicio,
      p.nombre as profesional,
      c.token_acceso,
      cl.nombre as cliente_nombre,
      cl.whatsapp as cliente_whatsapp,
      cl.email as cliente_email
    from public.citas c
    join public.negocios n      on n.id = c.negocio_id
    join public.clientes cl     on cl.id = c.cliente_id
    join public.profesionales p on p.id = c.profesional_id
    where c.estado in ('pendiente', 'confirmada')
      and private.negocio_operativo(c.negocio_id)
      and (
        c.inicio_ts between now() + interval '22 hours' and now() + interval '26 hours'
        or c.inicio_ts between now() + interval '1 hour' and now() + interval '3 hours'
      )
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'cita_id', cd.cita_id,
    'negocio_id', cd.negocio_id,
    'negocio_nombre', cd.negocio_nombre,
    'negocio_slug', cd.negocio_slug,
    'zona_horaria', cd.zona_horaria,
    'direccion', cd.direccion,
    'tipo', cd.tipo,
    'inicio_ts', cd.inicio_ts,
    'servicio', cd.servicio,
    'profesional', cd.profesional,
    'token_acceso', cd.token_acceso,
    'cliente_nombre', cd.cliente_nombre,
    'cliente_whatsapp', cd.cliente_whatsapp,
    'cliente_email', cd.cliente_email
  ) order by cd.inicio_ts asc), '[]'::jsonb)
  from candidatas cd
  where not exists (
    select 1
    from public.notificaciones_cita nc
    where nc.cita_id = cd.cita_id
      and nc.tipo = cd.tipo
  );
$$;

revoke all on function public.obtener_recordatorios_pendientes() from public, anon, authenticated;
grant execute on function public.obtener_recordatorios_pendientes() to service_role;

-- RPC del panel para visualizar próximas citas (48h) e historial de notificaciones
create or replace function public.listar_recordatorios_panel(p_negocio_id uuid)
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'proximas_citas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'cita_id', c.id,
        'inicio_ts', c.inicio_ts,
        'estado', c.estado,
        'servicio', c.servicio_nombre_snapshot,
        'profesional', p.nombre,
        'cliente_nombre', cl.nombre,
        'cliente_whatsapp', cl.whatsapp,
        'cliente_email', cl.email,
        'token_acceso', c.token_acceso,
        'recordatorio_24h_enviado', exists (
          select 1 from public.notificaciones_cita nc
          where nc.cita_id = c.id and nc.tipo = 'recordatorio_24h' and nc.estado = 'enviada'
        ),
        'recordatorio_2h_enviado', exists (
          select 1 from public.notificaciones_cita nc
          where nc.cita_id = c.id and nc.tipo = 'recordatorio_2h' and nc.estado = 'enviada'
        )
      ) order by c.inicio_ts asc)
      from public.citas c
      join public.clientes cl     on cl.id = c.cliente_id
      join public.profesionales p on p.id = c.profesional_id
      where c.negocio_id = p_negocio_id
        and c.estado in ('pendiente', 'confirmada')
        and c.inicio_ts between now() and now() + interval '48 hours'
    ), '[]'::jsonb),
    'notificaciones_recientes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', nc.id,
        'cita_id', nc.cita_id,
        'lista_espera_id', nc.lista_espera_id,
        'tipo', nc.tipo,
        'canal', nc.canal,
        'destinatario', nc.destinatario,
        'mensaje', nc.mensaje,
        'estado', nc.estado,
        'error_detalle', nc.error_detalle,
        'enviado_en', nc.enviado_en,
        'created_at', nc.created_at
      ) order by nc.created_at desc)
      from (
        select *
        from public.notificaciones_cita
        where negocio_id = p_negocio_id
        order by created_at desc
        limit 30
      ) nc
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.listar_recordatorios_panel(uuid) from public;
grant execute on function public.listar_recordatorios_panel(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 5) Reseñas verificadas post-cita (public.resenas)
-- ---------------------------------------------------------------------
create table if not exists public.resenas (
  id             uuid primary key default gen_random_uuid(),
  negocio_id     uuid not null references public.negocios (id) on delete cascade,
  cita_id        uuid not null unique references public.citas (id) on delete cascade,
  profesional_id uuid references public.profesionales (id) on delete set null,
  servicio_id    uuid references public.servicios (id) on delete set null,
  cliente_nombre text not null,
  calificacion   smallint not null check (calificacion between 1 and 5),
  comentario     text check (comentario is null or char_length(comentario) <= 400),
  visible        boolean not null default true,
  created_at     timestamptz not null default now()
);

create index if not exists resenas_negocio_visibles_idx
  on public.resenas (negocio_id, created_at desc)
  where visible;

create index if not exists resenas_profesional_idx
  on public.resenas (profesional_id);

create index if not exists resenas_servicio_idx
  on public.resenas (servicio_id);

alter table public.resenas enable row level security;
revoke all on public.resenas from anon, authenticated;
grant select, update (visible) on public.resenas to authenticated;

drop policy if exists resenas_select on public.resenas;
create policy resenas_select on public.resenas
  for select to authenticated
  using (
    negocio_id in (select private.mis_negocios())
    or (select private.es_super_admin())
  );

drop policy if exists resenas_update on public.resenas;
create policy resenas_update on public.resenas
  for update to authenticated
  using (negocio_id in (select private.mis_negocios_gestionables()))
  with check (negocio_id in (select private.mis_negocios_gestionables()));

-- Actualizar obtener_cita_por_token para exponer puede_resenar y resena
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
      'ventana_reserva_dias', n.ventana_reserva_dias
    )
  )
  from public.citas c
  join public.negocios n      on n.id = c.negocio_id
  join public.clientes cl     on cl.id = c.cliente_id
  join public.profesionales p on p.id = c.profesional_id
  where c.token_acceso = p_token;
$$;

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

revoke all on function public.crear_resena_por_token(text, integer, text) from public;
grant execute on function public.crear_resena_por_token(text, integer, text) to anon, authenticated;

-- Actualizar obtener_portal para incluir resenas_resumen y últimas 6 reseñas visibles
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
