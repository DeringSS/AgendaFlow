begin;
select plan(12);

select set_config(
  'test.lunes',
  (date_trunc('week', (now() at time zone 'America/Costa_Rica')::date) + interval '14 days')::date::text,
  true
);

insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('f4000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'owner-f4@test.local', '{}'::jsonb, '{}'::jsonb, now(), now());

insert into public.negocios (id, slug, nombre, confirmacion_automatica, ocultar_branding, intervalo_slots_min)
values ('f4000000-0000-4000-8000-000000000010', 'negocio-f4', 'Estudio Pro F4', true, true, 15);

insert into public.miembros_negocio (negocio_id, user_id, rol)
values ('f4000000-0000-4000-8000-000000000010', 'f4000000-0000-4000-8000-000000000001', 'owner');

insert into public.suscripciones (negocio_id, estado, fecha_inicio, fecha_fin)
values ('f4000000-0000-4000-8000-000000000010', 'activa', now(), now() + interval '30 days');

insert into public.servicios (
  id, negocio_id, nombre, duracion_min, buffer_min, precio,
  requiere_adelanto, adelanto_tipo, adelanto_valor
) values (
  'f4000000-0000-4000-8000-000000000020',
  'f4000000-0000-4000-8000-000000000010',
  'Servicio con seña 25%', 60, 0, 10000,
  true, 'porcentaje', 25
);

insert into public.profesionales (id, negocio_id, nombre, user_id)
values ('f4000000-0000-4000-8000-000000000030', 'f4000000-0000-4000-8000-000000000010', 'Prof F4', 'f4000000-0000-4000-8000-000000000001');

insert into public.profesional_servicios (negocio_id, profesional_id, servicio_id)
values ('f4000000-0000-4000-8000-000000000010', 'f4000000-0000-4000-8000-000000000030', 'f4000000-0000-4000-8000-000000000020');

insert into public.horarios_laborales (negocio_id, profesional_id, dia_semana, hora_inicio, hora_fin)
values ('f4000000-0000-4000-8000-000000000010', 'f4000000-0000-4000-8000-000000000030', 1, '09:00', '17:00');

-- 1) Reservar servicio con seña 25% -> pendiente_pago, adelanto_requerido = 2500
select set_config(
  'test.res',
  public.crear_cita_publica(
    'negocio-f4',
    'f4000000-0000-4000-8000-000000000020',
    (current_setting('test.lunes')::date + time '10:00') at time zone 'America/Costa_Rica',
    'Cliente Seña',
    '88884444'
  )::text,
  true
);

select is(
  (current_setting('test.res')::jsonb ->> 'estado'),
  'pendiente_pago',
  'Servicio con adelanto crea cita en estado pendiente_pago'
);

select is(
  (current_setting('test.res')::jsonb ->> 'adelanto_requerido')::numeric,
  2500::numeric,
  'Adelanto porcentual 25% sobre 10000 se calcula como 2500'
);

select set_config('test.tok', (current_setting('test.res')::jsonb ->> 'token'), true);
select set_config(
  'test.cita_id',
  (select id::text from public.citas where token_acceso = current_setting('test.tok')),
  true
);

-- 2) Mientras está pendiente_pago vigente, el slot NO aparece disponible
select is(
  (select count(*)::int from public.obtener_horas_disponibles(
    'negocio-f4',
    'f4000000-0000-4000-8000-000000000020',
    current_setting('test.lunes')::date,
    'f4000000-0000-4000-8000-000000000030'
  ) where inicio = (current_setting('test.lunes')::date + time '10:00') at time zone 'America/Costa_Rica'),
  0,
  'Cita pendiente_pago vigente bloquea el horario'
);

-- 3) confirmar_pago_cita_webhook acredita el pago y confirma la cita (idempotente)
select is(
  (public.confirmar_pago_cita_webhook(
    current_setting('test.cita_id')::uuid,
    'f4000000-0000-4000-8000-000000000010',
    2500, 'CRC', 'sinpe', 'pi_test_f4_001'
  ) ->> 'estado'),
  'confirmada',
  'confirmar_pago_cita_webhook pasa la cita a confirmada'
);

-- Llamada duplicada (idempotencia)
select public.confirmar_pago_cita_webhook(
  current_setting('test.cita_id')::uuid,
  'f4000000-0000-4000-8000-000000000010',
  2500, 'CRC', 'sinpe', 'pi_test_f4_001'
);

select is(
  (select count(*)::int from public.pagos_cita where provider_payment_intent_id = 'pi_test_f4_001'),
  1,
  'confirmar_pago_cita_webhook es idempotente por payment_intent_id'
);

select is(
  (select adelanto_pagado from public.citas where id = current_setting('test.cita_id')::uuid),
  2500::numeric,
  'adelanto_pagado se actualiza a 2500'
);

-- 4) Reserva pendiente_pago expirada se libera y el slot vuelve a quedar libre
select set_config(
  'test.tok_exp',
  public.crear_cita_publica(
    'negocio-f4',
    'f4000000-0000-4000-8000-000000000020',
    (current_setting('test.lunes')::date + time '12:00') at time zone 'America/Costa_Rica',
    'Cliente Expirado',
    '88885555'
  ) ->> 'token',
  true
);

update public.citas
set expira_pago_en = now() - interval '1 minute'
where token_acceso = current_setting('test.tok_exp');

select is(
  private.liberar_citas_pendientes_pago(),
  1,
  'liberar_citas_pendientes_pago libera 1 reserva expirada'
);

select is(
  (select estado::text from public.citas where token_acceso = current_setting('test.tok_exp')),
  'cancelada_cliente',
  'Reserva expirada pasa a cancelada_cliente'
);

select is(
  (select count(*)::int from public.obtener_horas_disponibles(
    'negocio-f4',
    'f4000000-0000-4000-8000-000000000020',
    current_setting('test.lunes')::date,
    'f4000000-0000-4000-8000-000000000030'
  ) where inicio = (current_setting('test.lunes')::date + time '12:00') at time zone 'America/Costa_Rica'),
  1,
  'El horario de la reserva expirada vuelve a quedar disponible'
);

-- 5) Multi-sucursal: owner crea una segunda sucursal
set local role authenticated;
set local request.jwt.claims = '{"sub":"f4000000-0000-4000-8000-000000000001","role":"authenticated"}';

select set_config(
  'test.suc2',
  public.crear_sucursal('Estudio Pro F4 Sucursal 2', 'negocio-f4-suc2', '+50688880000')::text,
  true
);

select is(
  (select count(*)::int from public.miembros_negocio
   where user_id = 'f4000000-0000-4000-8000-000000000001' and rol = 'owner'),
  2,
  'crear_sucursal permite al mismo owner gestionar 2 sucursales'
);
reset role;

-- 6) Marca blanca reflejada en obtener_portal y obtener_cita_por_token
select is(
  ((public.obtener_portal('negocio-f4') -> 'negocio') ->> 'ocultar_branding')::boolean,
  true,
  'obtener_portal expone ocultar_branding = true'
);

select is(
  ((public.obtener_cita_por_token(current_setting('test.tok')) -> 'negocio') ->> 'ocultar_branding')::boolean,
  true,
  'obtener_cita_por_token expone ocultar_branding = true'
);

select * from finish();
rollback;
