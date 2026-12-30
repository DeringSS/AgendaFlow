begin;
select plan(12);

-- Usuarios de prueba
insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('e1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'owner-f1-trial@test.local', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('e2000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'owner-f1-plan@test.local', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('e3000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'sa-f1@test.local', '{}'::jsonb, '{}'::jsonb, now(), now());

insert into public.super_admins (user_id) values ('e3000000-0000-4000-8000-000000000001');

-- Negocio A: trial (límite 7 profesionales activos)
insert into public.negocios (id, slug, nombre)
values ('e1000000-0000-4000-8000-000000000010', 'negocio-f1-trial', 'Trial F1');
insert into public.miembros_negocio (negocio_id, user_id, rol)
values ('e1000000-0000-4000-8000-000000000010', 'e1000000-0000-4000-8000-000000000001', 'owner');
insert into public.suscripciones (negocio_id, estado, fecha_inicio, fecha_fin)
values ('e1000000-0000-4000-8000-000000000010', 'trial', now(), now() + interval '10 days');

-- Insertar 7 profesionales activos (permitido)
insert into public.profesionales (negocio_id, nombre, activo)
select 'e1000000-0000-4000-8000-000000000010', 'Prof Trial ' || g, true
from generate_series(1, 7) g;

select is(
  (select count(*)::int from public.profesionales where negocio_id = 'e1000000-0000-4000-8000-000000000010' and activo),
  7,
  'Trial permite hasta 7 profesionales activos'
);

select throws_ok(
  $$insert into public.profesionales (negocio_id, nombre, activo)
    values ('e1000000-0000-4000-8000-000000000010', 'Prof Trial 8', true)$$,
  'P0001', 'LIMITE_PROFESIONALES_ALCANZADO',
  'El 8.º profesional activo en trial falla con LIMITE_PROFESIONALES_ALCANZADO'
);

-- Profesional inactivo SÍ se permite aunque esté al tope
insert into public.profesionales (id, negocio_id, nombre, activo)
values ('e1000000-0000-4000-8000-000000000099', 'e1000000-0000-4000-8000-000000000010', 'Inactivo OK', false);

select is(
  (select activo from public.profesionales where id = 'e1000000-0000-4000-8000-000000000099'),
  false,
  'Se permite registrar un profesional inactivo aunque el cupo activo esté lleno'
);

select throws_ok(
  $$update public.profesionales set activo = true where id = 'e1000000-0000-4000-8000-000000000099'$$,
  'P0001', 'LIMITE_PROFESIONALES_ALCANZADO',
  'Reactivar un profesional cuando el cupo está lleno falla con LIMITE_PROFESIONALES_ALCANZADO'
);

-- Negocio B: plan mensual (max_profesionales = 5)
insert into public.negocios (id, slug, nombre)
values ('e2000000-0000-4000-8000-000000000010', 'negocio-f1-plan', 'Plan F1');
insert into public.miembros_negocio (negocio_id, user_id, rol)
values ('e2000000-0000-4000-8000-000000000010', 'e2000000-0000-4000-8000-000000000001', 'owner');
insert into public.suscripciones (negocio_id, plan_id, estado, fecha_inicio, fecha_fin)
values (
  'e2000000-0000-4000-8000-000000000010',
  (select id from public.planes where codigo = 'mensual'),
  'activa',
  now() - interval '20 days',
  now() + interval '10 days'
);

insert into public.profesionales (negocio_id, nombre, activo)
select 'e2000000-0000-4000-8000-000000000010', 'Prof Plan ' || g, true
from generate_series(1, 5) g;

select throws_ok(
  $$insert into public.profesionales (negocio_id, nombre, activo)
    values ('e2000000-0000-4000-8000-000000000010', 'Prof Plan 6', true)$$,
  'P0001', 'LIMITE_PROFESIONALES_ALCANZADO',
  'El 6.º profesional activo en plan mensual (tope 5) falla con LIMITE_PROFESIONALES_ALCANZADO'
);

-- Renovación anticipada vía webhook acumula los 10 días restantes + 30 días del plan
select ok(
  ((public.billing_procesar_pago_webhook(
    'onvo',
    'evt_f1_acum_1',
    'payment_intent.succeeded:tarjeta',
    'e2000000-0000-4000-8000-000000000010',
    (select id from public.planes where codigo = 'mensual'),
    12000.00,
    'CRC',
    now(),
    now() + interval '30 days',
    'cus_f1',
    null,
    'pi_f1_1'
  ) ->> 'fecha_fin')::timestamptz) > now() + interval '39 days',
  'billing_procesar_pago_webhook acumula días restantes al renovar anticipadamente'
);

-- Renovación anticipada desde trial vía sa_registrar_pago_y_renovar acumula los 10 días de trial + 30
set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-4000-8000-000000000001","role":"authenticated"}';
select ok(
  ((public.sa_registrar_pago_y_renovar(
    'e1000000-0000-4000-8000-000000000010',
    (select id from public.planes where codigo = 'mensual'),
    12000.00,
    'sinpe',
    'SINPE-F1-TRIAL'
  ) ->> 'fecha_fin')::timestamptz) > now() + interval '39 days',
  'sa_registrar_pago_y_renovar acumula días restantes del trial'
);
reset role;

-- Periodo de gracia: suscripción activa vencida hace 12 h sigue operativa
update public.suscripciones
set estado = 'activa', fecha_fin = now() - interval '12 hours'
where negocio_id = 'e2000000-0000-4000-8000-000000000010';

select is(
  (public.obtener_portal('negocio-f1-plan') ->> 'disponible')::boolean,
  true,
  'Portal sigue disponible dentro de las 48 h de gracia'
);

select ok(
  private.marcar_suscripciones_vencidas() >= 0,
  'marcar_suscripciones_vencidas ejecuta sin error'
);

select is(
  (select estado::text from public.suscripciones where negocio_id = 'e2000000-0000-4000-8000-000000000010'),
  'activa',
  'Suscripción dentro de gracia de 48 h no se marca vencida'
);

-- Tras 49 h sí se marca vencida y bloquea portal
update public.suscripciones
set fecha_fin = now() - interval '49 hours'
where negocio_id = 'e2000000-0000-4000-8000-000000000010';

select ok(
  private.marcar_suscripciones_vencidas() >= 1,
  'marcar_suscripciones_vencidas vence suscripción fuera de gracia'
);

select is(
  (public.obtener_portal('negocio-f1-plan') ->> 'disponible')::boolean,
  false,
  'Portal se pausa al pasar las 48 h de gracia'
);

select * from finish();
rollback;
