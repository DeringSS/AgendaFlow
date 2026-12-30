-- =====================================================================
-- AgendaFlow · 20 · Fase 4 (parte 1): valor enum pendiente_pago
-- =====================================================================
-- Se ejecuta en migración separada para evitar el error 55P04 de Postgres
-- al referenciar el nuevo valor de enum en constraints y funciones.

alter type public.estado_cita add value if not exists 'pendiente_pago';
