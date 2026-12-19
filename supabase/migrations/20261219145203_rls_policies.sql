-- =====================================================================
-- AgendaFlow · 07 · Row Level Security + GRANTs explícitos
-- =====================================================================
-- Modelo:
--   anon          -> NO toca tablas (solo RPCs públicas), excepto planes.
--   authenticated -> ve lo de SUS negocios; modifica si es admin y la
--                    suscripción está operativa.
--   super-admin   -> lectura global; escrituras sensibles vía RPC sa_*.
-- Columnas sensibles (negocios.activo, suscripciones, citas.estado...)
-- NO tienen GRANT de UPDATE: solo cambian mediante RPCs con validación.

-- ---------------------------------------------------------------------
-- 1) Activar RLS en todas las tablas
-- ---------------------------------------------------------------------
alter table public.perfiles              enable row level security;
alter table public.super_admins          enable row level security;
alter table public.planes                enable row level security;
alter table public.negocios              enable row level security;
alter table public.miembros_negocio      enable row level security;
alter table public.suscripciones         enable row level security;
alter table public.pagos_suscripcion     enable row level security;
alter table public.servicios             enable row level security;
alter table public.profesionales         enable row level security;
alter table public.profesional_servicios enable row level security;
alter table public.horarios_laborales    enable row level security;
alter table public.bloqueos              enable row level security;
alter table public.clientes              enable row level security;
alter table public.citas                 enable row level security;
alter table public.historial_citas       enable row level security;

-- ---------------------------------------------------------------------
-- 2) GRANTs: partir de cero y conceder lo mínimo
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;

grant select on public.planes to anon, authenticated;

grant select on public.perfiles to authenticated;
grant update (nombre_completo, telefono) on public.perfiles to authenticated;

grant select on public.super_admins, public.miembros_negocio,
                public.suscripciones, public.pagos_suscripcion,
                public.historial_citas
to authenticated;

grant select on public.negocios to authenticated;
grant update (nombre, descripcion, logo_url, portada_url, whatsapp, telefono, direccion,
              google_maps_url, instagram, color_primario, zona_horaria,
              intervalo_slots_min, anticipacion_min_horas, ventana_reserva_dias,
              cancelacion_limite_horas, confirmacion_automatica)
on public.negocios to authenticated;

grant select, insert, update, delete on public.servicios, public.profesionales,
  public.profesional_servicios, public.horarios_laborales, public.bloqueos
to authenticated;

grant select on public.clientes to authenticated;
grant update (nombre, email, notas) on public.clientes to authenticated;

grant select on public.citas to authenticated;
grant update (notas_internas) on public.citas to authenticated;

-- ---------------------------------------------------------------------
-- 3) Políticas
-- ---------------------------------------------------------------------

-- perfiles: cada quien el suyo
create policy perfiles_select_propio on public.perfiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.es_super_admin()));

create policy perfiles_update_propio on public.perfiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- super_admins: el usuario solo puede verificar si él mismo lo es
create policy super_admins_select_propio on public.super_admins
  for select to authenticated
  using (user_id = (select auth.uid()));

-- planes: catálogo público de planes activos (sin tocar schema private para anon)
create policy planes_select_activos on public.planes
  for select to anon, authenticated
  using (activo);

create policy planes_select_superadmin on public.planes
  for select to authenticated
  using ((select private.es_super_admin()));

-- negocios
create policy negocios_select_miembro on public.negocios
  for select to authenticated
  using (id in (select private.mis_negocios()) or (select private.es_super_admin()));

create policy negocios_update_admin on public.negocios
  for update to authenticated
  using (id in (select private.mis_negocios_gestionables()))
  with check (id in (select private.mis_negocios_gestionables()));

-- miembros_negocio
create policy miembros_select on public.miembros_negocio
  for select to authenticated
  using (negocio_id in (select private.mis_negocios()) or (select private.es_super_admin()));

-- suscripciones / pagos: lectura para miembros; escritura solo vía sa_*
create policy suscripciones_select on public.suscripciones
  for select to authenticated
  using (negocio_id in (select private.mis_negocios()) or (select private.es_super_admin()));

create policy pagos_select on public.pagos_suscripcion
  for select to authenticated
  using (
    (select private.es_super_admin())
    or suscripcion_id in (
      select s.id from public.suscripciones s
      where s.negocio_id in (select private.mis_negocios_admin())
    )
  );

-- Catálogo y agenda: mismo patrón para las 5 tablas
do $$
declare
  t text;
begin
  foreach t in array array['servicios', 'profesionales', 'profesional_servicios',
                           'horarios_laborales', 'bloqueos']
  loop
    execute format($f$
      create policy %1$s_select on public.%1$I
        for select to authenticated
        using (negocio_id in (select private.mis_negocios()) or (select private.es_super_admin()));

      create policy %1$s_insert on public.%1$I
        for insert to authenticated
        with check (negocio_id in (select private.mis_negocios_gestionables()));

      create policy %1$s_update on public.%1$I
        for update to authenticated
        using (negocio_id in (select private.mis_negocios_gestionables()))
        with check (negocio_id in (select private.mis_negocios_gestionables()));

      create policy %1$s_delete on public.%1$I
        for delete to authenticated
        using (negocio_id in (select private.mis_negocios_gestionables()));
    $f$, t);
  end loop;
end;
$$;

-- clientes
create policy clientes_select on public.clientes
  for select to authenticated
  using (negocio_id in (select private.mis_negocios()) or (select private.es_super_admin()));

create policy clientes_update on public.clientes
  for update to authenticated
  using (negocio_id in (select private.mis_negocios_gestionables()))
  with check (negocio_id in (select private.mis_negocios_gestionables()));

-- citas (INSERT y cambios de estado solo vía RPC)
create policy citas_select on public.citas
  for select to authenticated
  using (negocio_id in (select private.mis_negocios()) or (select private.es_super_admin()));

create policy citas_update_notas on public.citas
  for update to authenticated
  using (negocio_id in (select private.mis_negocios()) and private.negocio_operativo(negocio_id))
  with check (negocio_id in (select private.mis_negocios()));

-- historial_citas
create policy historial_select on public.historial_citas
  for select to authenticated
  using (negocio_id in (select private.mis_negocios()) or (select private.es_super_admin()));
