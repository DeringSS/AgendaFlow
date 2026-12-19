-- =====================================================================
-- AgendaFlow · 14 · Hardening: revocar EXECUTE explícito a anon en RPCs
-- privadas (Supabase Cloud otorga EXECUTE a anon por defecto en public).
-- =====================================================================

revoke execute on function
  public.verificar_slug(text),
  public.registrar_negocio(text, text, text, text),
  public.guardar_horario_semanal(uuid, jsonb),
  public.crear_cita_manual(uuid, uuid, uuid, timestamptz, text, text, text),
  public.cambiar_estado_cita(uuid, public.estado_cita, text),
  public.resumen_panel(uuid, date),
  public.sa_listar_negocios(),
  public.sa_registrar_pago_y_renovar(uuid, uuid, numeric, text, text),
  public.sa_cambiar_estado_suscripcion(uuid, public.estado_suscripcion, text),
  public.sa_cambiar_activo_negocio(uuid, boolean),
  public.sa_metricas()
from anon, public;

grant execute on function
  public.verificar_slug(text),
  public.registrar_negocio(text, text, text, text),
  public.guardar_horario_semanal(uuid, jsonb),
  public.crear_cita_manual(uuid, uuid, uuid, timestamptz, text, text, text),
  public.cambiar_estado_cita(uuid, public.estado_cita, text),
  public.resumen_panel(uuid, date),
  public.sa_listar_negocios(),
  public.sa_registrar_pago_y_renovar(uuid, uuid, numeric, text, text),
  public.sa_cambiar_estado_suscripcion(uuid, public.estado_suscripcion, text),
  public.sa_cambiar_activo_negocio(uuid, boolean),
  public.sa_metricas()
to authenticated;
