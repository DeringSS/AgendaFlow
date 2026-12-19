-- =====================================================================
-- AgendaFlow · 06 · Helpers de seguridad (schema private)
-- =====================================================================
-- SECURITY DEFINER + search_path vacío: leen tablas de membresía sin
-- disparar RLS recursivo. Viven en "private" (no expuesto en la API).
-- Se usan en políticas como:  negocio_id in (select private.mis_negocios())
-- (el subselect hace que Postgres los evalúe UNA vez por consulta).

create or replace function private.es_super_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.super_admins where user_id = (select auth.uid())
  );
$$;

-- Negocios donde el usuario es miembro activo (cualquier rol).
create or replace function private.mis_negocios()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select m.negocio_id
  from public.miembros_negocio m
  where m.user_id = (select auth.uid()) and m.activo;
$$;

-- Negocios donde el usuario es owner/admin.
create or replace function private.mis_negocios_admin()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select m.negocio_id
  from public.miembros_negocio m
  where m.user_id = (select auth.uid()) and m.activo and m.rol in ('owner', 'admin');
$$;

-- ¿El negocio puede operar? (activo + suscripción trial/activa vigente)
create or replace function private.negocio_operativo(p_negocio uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.negocios n
    join public.suscripciones s on s.negocio_id = n.id
    where n.id = p_negocio
      and n.activo
      and s.estado in ('trial', 'activa')
      and s.fecha_fin > now()
  );
$$;

-- Negocios que el usuario puede MODIFICAR ahora mismo
-- (admin + suscripción operativa). Suscripción vencida => solo lectura.
create or replace function private.mis_negocios_gestionables()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select a.id
  from private.mis_negocios_admin() as a(id)
  where private.negocio_operativo(a.id);
$$;

revoke all on all functions in schema private from public;
grant execute on function
  private.es_super_admin(),
  private.mis_negocios(),
  private.mis_negocios_admin(),
  private.negocio_operativo(uuid),
  private.mis_negocios_gestionables()
to authenticated;
