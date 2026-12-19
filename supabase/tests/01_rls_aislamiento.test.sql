begin;
select plan(18);

-- Preparar dos negocios aislados (A y B) con sus dueños
insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'owner-a@test.local', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'owner-b@test.local', '{}'::jsonb, '{}'::jsonb, now(), now());

insert into public.negocios (id, slug, nombre)
values
  ('aaaaaaaa-0000-4000-8000-000000000010', 'negocio-test-a', 'Negocio A'),
  ('bbbbbbbb-0000-4000-8000-000000000010', 'negocio-test-b', 'Negocio B');

insert into public.miembros_negocio (negocio_id, user_id, rol)
values
  ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000001', 'owner'),
  ('bbbbbbbb-0000-4000-8000-000000000010', 'bbbbbbbb-0000-4000-8000-000000000001', 'owner');

insert into public.suscripciones (negocio_id, estado, fecha_inicio, fecha_fin)
values
  ('aaaaaaaa-0000-4000-8000-000000000010', 'activa', now(), now() + interval '30 days'),
  ('bbbbbbbb-0000-4000-8000-000000000010', 'activa', now(), now() + interval '30 days');

insert into public.servicios (id, negocio_id, nombre, duracion_min, precio)
values
  ('aaaaaaaa-0000-4000-8000-000000000020', 'aaaaaaaa-0000-4000-8000-000000000010', 'Servicio A', 30, 5000),
  ('bbbbbbbb-0000-4000-8000-000000000020', 'bbbbbbbb-0000-4000-8000-000000000010', 'Servicio B', 30, 6000);

insert into public.profesionales (id, negocio_id, nombre)
values
  ('aaaaaaaa-0000-4000-8000-000000000030', 'aaaaaaaa-0000-4000-8000-000000000010', 'Prof A'),
  ('bbbbbbbb-0000-4000-8000-000000000030', 'bbbbbbbb-0000-4000-8000-000000000010', 'Prof B');

insert into public.clientes (id, negocio_id, nombre, whatsapp)
values
  ('aaaaaaaa-0000-4000-8000-000000000040', 'aaaaaaaa-0000-4000-8000-000000000010', 'Cliente A', '+50680000001'),
  ('bbbbbbbb-0000-4000-8000-000000000040', 'bbbbbbbb-0000-4000-8000-000000000010', 'Cliente B', '+50680000002');

insert into public.citas (
  negocio_id, profesional_id, servicio_id, cliente_id,
  inicio_ts, fin_ts, ocupado_hasta,
  servicio_nombre_snapshot, duracion_congelada, buffer_congelado, precio_congelado,
  estado, origen
)
values
  (
    'aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000030',
    'aaaaaaaa-0000-4000-8000-000000000020', 'aaaaaaaa-0000-4000-8000-000000000040',
    now() + interval '2 days', now() + interval '2 days 30 minutes', now() + interval '2 days 30 minutes',
    'Servicio A', 30, 0, 5000, 'confirmada', 'panel'
  ),
  (
    'bbbbbbbb-0000-4000-8000-000000000010', 'bbbbbbbb-0000-4000-8000-000000000030',
    'bbbbbbbb-0000-4000-8000-000000000020', 'bbbbbbbb-0000-4000-8000-000000000040',
    now() + interval '2 days', now() + interval '2 days 30 minutes', now() + interval '2 days 30 minutes',
    'Servicio B', 30, 0, 6000, 'confirmada', 'panel'
  );

-- 1) anon NO puede leer tablas privadas, pero SÍ planes activos
select throws_ok(
  $$set local role anon; select * from public.negocios;$$,
  '42501', null, 'anon no puede leer negocios'
);
select throws_ok(
  $$set local role anon; select * from public.citas;$$,
  '42501', null, 'anon no puede leer citas'
);
select throws_ok(
  $$set local role anon; select * from public.clientes;$$,
  '42501', null, 'anon no puede leer clientes'
);
select throws_ok(
  $$set local role anon; select * from public.suscripciones;$$,
  '42501', null, 'anon no puede leer suscripciones'
);
select throws_ok(
  $$set local role anon; select * from public.servicios;$$,
  '42501', null, 'anon no puede leer servicios'
);
select throws_ok(
  $$set local role anon; select * from public.profesionales;$$,
  '42501', null, 'anon no puede leer profesionales'
);

set local role anon;
select is(
  (select count(*) >= 2 from public.planes where activo),
  true,
  'anon sí puede leer planes activos'
);
reset role;

-- 2) Owner A ve SOLO los datos de Negocio A
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select is((select count(*)::int from public.negocios), 1, 'Owner A ve 1 negocio');
select is((select slug from public.negocios), 'negocio-test-a', 'Owner A ve solo Negocio A');
select is((select count(*)::int from public.servicios where negocio_id = 'bbbbbbbb-0000-4000-8000-000000000010'), 0, 'Owner A no ve servicios de B');
select is((select count(*)::int from public.profesionales where negocio_id = 'bbbbbbbb-0000-4000-8000-000000000010'), 0, 'Owner A no ve profesionales de B');
select is((select count(*)::int from public.citas where negocio_id = 'bbbbbbbb-0000-4000-8000-000000000010'), 0, 'Owner A no ve citas de B');
select is((select count(*)::int from public.clientes where negocio_id = 'bbbbbbbb-0000-4000-8000-000000000010'), 0, 'Owner A no ve clientes de B');
select is((select count(*)::int from public.citas where negocio_id = 'aaaaaaaa-0000-4000-8000-000000000010'), 1, 'Owner A ve su propia cita');

-- Owner A no puede insertar un servicio en Negocio B
select throws_ok(
  $$insert into public.servicios (negocio_id, nombre, duracion_min, precio)
    values ('bbbbbbbb-0000-4000-8000-000000000010', 'Inyectado', 30, 1000)$$,
  '42501', null, 'Owner A no puede insertar servicios en Negocio B'
);

-- Owner A no puede llamar RPCs de super-admin
select throws_ok(
  $$select * from public.sa_listar_negocios()$$,
  '42501', 'NO_AUTORIZADO', 'Owner A no puede llamar sa_listar_negocios'
);
select throws_ok(
  $$select public.sa_metricas()$$,
  '42501', 'NO_AUTORIZADO', 'Owner A no puede llamar sa_metricas'
);

reset role;

-- 3) FK compuesta impide mezclar entidades de negocios distintos
select throws_ok(
  $$insert into public.profesional_servicios (negocio_id, profesional_id, servicio_id)
    values ('aaaaaaaa-0000-4000-8000-000000000010',
            'aaaaaaaa-0000-4000-8000-000000000030',
            'bbbbbbbb-0000-4000-8000-000000000020')$$,
  '23503', null, 'FK compuesta impide asignar servicio de B a profesional de A'
);

select * from finish();
rollback;
