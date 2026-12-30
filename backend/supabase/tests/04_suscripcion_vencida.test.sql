begin;
select plan(10);

select set_config(
  'test.lunes',
  (date_trunc('week', (now() at time zone 'America/Costa_Rica')::date) + interval '14 days')::date::text,
  true
);

-- Negocio de prueba con suscripción por vencer
insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('cccccccc-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'owner-v@test.local', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('dddddddd-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'sa-v@test.local', '{}'::jsonb, '{}'::jsonb, now(), now());

insert into public.super_admins (user_id) values ('dddddddd-0000-4000-8000-000000000001');

insert into public.negocios (id, slug, nombre)
values ('cccccccc-0000-4000-8000-000000000010', 'negocio-vencido', 'Negocio Vencido');

insert into public.miembros_negocio (negocio_id, user_id, rol)
values ('cccccccc-0000-4000-8000-000000000010', 'cccccccc-0000-4000-8000-000000000001', 'owner');

insert into public.suscripciones (negocio_id, estado, fecha_inicio, fecha_fin)
values ('cccccccc-0000-4000-8000-000000000010', 'activa', now() - interval '33 days', now() - interval '49 hours');

insert into public.servicios (id, negocio_id, nombre, duracion_min, precio)
values ('cccccccc-0000-4000-8000-000000000020', 'cccccccc-0000-4000-8000-000000000010', 'Corte', 30, 5000);

insert into public.profesionales (id, negocio_id, nombre)
values ('cccccccc-0000-4000-8000-000000000030', 'cccccccc-0000-4000-8000-000000000010', 'Barbero');

insert into public.profesional_servicios (negocio_id, profesional_id, servicio_id)
values ('cccccccc-0000-4000-8000-000000000010', 'cccccccc-0000-4000-8000-000000000030', 'cccccccc-0000-4000-8000-000000000020');

insert into public.horarios_laborales (negocio_id, profesional_id, dia_semana, hora_inicio, hora_fin)
values ('cccccccc-0000-4000-8000-000000000010', 'cccccccc-0000-4000-8000-000000000030', 1, '09:00', '17:00');

-- 1) Cron job marca suscripción como vencida
select ok(private.marcar_suscripciones_vencidas() >= 1, 'marcar_suscripciones_vencidas actualiza al menos 1 fila');
select is(
  (select estado::text from public.suscripciones where negocio_id = 'cccccccc-0000-4000-8000-000000000010'),
  'vencida',
  'Suscripción quedó en estado vencida'
);

-- 2) Portal público oculto y sin reservas
select is(
  (public.obtener_portal('negocio-vencido') ->> 'disponible')::boolean,
  false,
  'obtener_portal reporta disponible = false'
);
select is(
  jsonb_array_length(public.obtener_portal('negocio-vencido') -> 'servicios'),
  0,
  'obtener_portal oculta servicios cuando está vencida'
);
select is(
  (
    select count(*)::int from public.obtener_horas_disponibles(
      'negocio-vencido',
      'cccccccc-0000-4000-8000-000000000020',
      current_setting('test.lunes')::date
    )
  ),
  0,
  'obtener_horas_disponibles devuelve 0 filas'
);
select throws_ok(
  $$set local role anon;
    select public.crear_cita_publica(
      'negocio-vencido',
      'cccccccc-0000-4000-8000-000000000020',
      (current_setting('test.lunes')::date + time '10:00') at time zone 'America/Costa_Rica',
      'Cliente Prueba',
      '88880000'
    )$$,
  'P0001', 'NEGOCIO_NO_DISPONIBLE',
  'crear_cita_publica falla con NEGOCIO_NO_DISPONIBLE'
);

-- 3) Owner queda en solo lectura (puede SELECT, no INSERT)
set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.servicios), 1, 'Owner aún puede leer sus servicios');
select throws_ok(
  $$insert into public.servicios (negocio_id, nombre, duracion_min, precio)
    values ('cccccccc-0000-4000-8000-000000000010', 'Nuevo', 30, 4000)$$,
  '42501', null, 'Owner no puede crear servicios con suscripción vencida'
);
reset role;

-- 4) Super-admin registra pago y reactiva el negocio
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  (public.sa_registrar_pago_y_renovar(
    'cccccccc-0000-4000-8000-000000000010',
    (select id from public.planes where codigo = 'mensual'),
    12000.00,
    'sinpe',
    'SINPE-12345'
  ) ->> 'estado'),
  'activa',
  'sa_registrar_pago_y_renovar reactiva la suscripción'
);
reset role;

select is(
  (public.obtener_portal('negocio-vencido') ->> 'disponible')::boolean,
  true,
  'Portal público vuelve a estar disponible tras renovar'
);

select * from finish();
rollback;
