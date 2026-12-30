-- =====================================================================
-- AgendaFlow · 23 · Hardening: revocar EXECUTE a anon en RPCs de panel
--                   e indexar FKs detectadas por performance advisor
-- =====================================================================

-- 1) Revocar EXECUTE explícitamente de anon en RPCs exclusivas de usuarios autenticados
--    (Postgres/Supabase concede EXECUTE a anon por privilegio por defecto en public)
revoke execute on function
  public.aceptar_invitacion_profesional(text),
  public.crear_invitacion_profesional(uuid, uuid, text),
  public.crear_sucursal(text, text, text, text),
  public.verificar_cambio_plan(uuid, uuid),
  public.reporte_panel(uuid, date, date),
  public.listar_clientes_panel(uuid),
  public.listar_recordatorios_panel(uuid)
from public, anon;

grant execute on function
  public.aceptar_invitacion_profesional(text),
  public.crear_invitacion_profesional(uuid, uuid, text),
  public.crear_sucursal(text, text, text, text),
  public.verificar_cambio_plan(uuid, uuid),
  public.reporte_panel(uuid, date, date),
  public.listar_clientes_panel(uuid),
  public.listar_recordatorios_panel(uuid)
to authenticated;

-- 2) Índices de cobertura para FKs reportadas por performance advisor (0001)
create index if not exists invitaciones_creada_por_idx
  on public.invitaciones_miembro (creada_por);

create index if not exists invitaciones_aceptada_por_idx
  on public.invitaciones_miembro (aceptada_por);

create index if not exists profesional_servicios_negocio_prof_idx
  on public.profesional_servicios (negocio_id, profesional_id);
