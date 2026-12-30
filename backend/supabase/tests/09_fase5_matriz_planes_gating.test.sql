begin;
select plan(12);

-- 1) Existen exactamente 6 planes activos con límites 3 / 7 / 15
select is(
  (select count(*)::int from public.planes where activo),
  6,
  'Existen exactamente 6 planes activos (3 tiers × mensual/anual)'
);

select is(
  (select max_profesionales from public.planes where codigo = 'basico_mensual'),
  3,
  'Plan Básico permite hasta 3 profesionales activos'
);

select is(
  (select max_profesionales from public.planes where codigo = 'profesional_mensual'),
  7,
  'Plan Profesional permite hasta 7 profesionales activos'
);

select is(
  (select max_profesionales from public.planes where codigo = 'pro_mensual'),
  15,
  'Plan Estudio Pro permite hasta 15 profesionales activos'
);

insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('f5000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'basico@test.local', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('f5000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'pro@test.local', '{}'::jsonb, '{}'::jsonb, now(), now());

insert into public.negocios (id, slug, nombre)
values
  ('f5000000-0000-4000-8000-000000000010', 'negocio-basico-f5', 'Negocio Básico'),
  ('f5000000-0000-4000-8000-000000000011', 'negocio-pro-f5', 'Negocio Pro');

insert into public.miembros_negocio (negocio_id, user_id, rol)
values
  ('f5000000-0000-4000-8000-000000000010', 'f5000000-0000-4000-8000-000000000001', 'owner'),
  ('f5000000-0000-4000-8000-000000000011', 'f5000000-0000-4000-8000-000000000002', 'owner');

insert into public.suscripciones (negocio_id, plan_id, estado, fecha_inicio, fecha_fin)
values
  ('f5000000-0000-4000-8000-000000000010', (select id from public.planes where codigo = 'basico_mensual'), 'activa', now(), now() + interval '30 days'),
  ('f5000000-0000-4000-8000-000000000011', (select id from public.planes where codigo = 'pro_mensual'), 'activa', now(), now() + interval '30 days');

-- 2) Básico permite 3 profesionales y bloquea el 4.º
insert into public.profesionales (id, negocio_id, nombre)
values
  ('f5000000-0000-4000-8000-000000000031', 'f5000000-0000-4000-8000-000000000010', 'B1'),
  ('f5000000-0000-4000-8000-000000000032', 'f5000000-0000-4000-8000-000000000010', 'B2'),
  ('f5000000-0000-4000-8000-000000000033', 'f5000000-0000-4000-8000-000000000010', 'B3');

select throws_ok(
  $$insert into public.profesionales (negocio_id, nombre)
    values ('f5000000-0000-4000-8000-000000000010', 'B4')$$,
  'P0001', 'LIMITE_PROFESIONALES_ALCANZADO',
  'Básico rechaza el 4.º profesional activo'
);

-- 3) Básico bloquea features exclusivas de Profesional / Estudio Pro
select throws_ok(
  $$insert into public.servicios (negocio_id, nombre, duracion_min, precio, requiere_adelanto, adelanto_tipo, adelanto_valor)
    values ('f5000000-0000-4000-8000-000000000010', 'VIP', 30, 10000, true, 'fijo', 2000)$$,
  'P0001', 'PLAN_NO_INCLUYE_FUNCION',
  'Básico bloquea servicios con adelanto ONVO'
);

select throws_ok(
  $$update public.negocios set ocultar_branding = true
    where id = 'f5000000-0000-4000-8000-000000000010'$$,
  'P0001', 'PLAN_NO_INCLUYE_FUNCION',
  'Básico bloquea marca blanca'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"f5000000-0000-4000-8000-000000000001","role":"authenticated"}';

select throws_ok(
  $$select public.crear_invitacion_profesional(
    'f5000000-0000-4000-8000-000000000010',
    'f5000000-0000-4000-8000-000000000031',
    'inv@test.local'
  )$$,
  'P0001', 'PLAN_NO_INCLUYE_FUNCION',
  'Básico bloquea invitaciones de rol profesional'
);

select throws_ok(
  $$select public.reporte_panel(
    'f5000000-0000-4000-8000-000000000010',
    current_date - 7,
    current_date
  )$$,
  'P0001', 'PLAN_NO_INCLUYE_FUNCION',
  'Básico bloquea reporte_panel completo'
);

reset role;

-- 4) Estudio Pro permite adelantos, marca blanca y multi-sucursal
select lives_ok(
  $$insert into public.servicios (negocio_id, nombre, duracion_min, precio, requiere_adelanto, adelanto_tipo, adelanto_valor)
    values ('f5000000-0000-4000-8000-000000000011', 'VIP Pro', 45, 15000, true, 'porcentaje', 25)$$,
  'Estudio Pro permite servicios con adelanto ONVO'
);

select lives_ok(
  $$update public.negocios set ocultar_branding = true
    where id = 'f5000000-0000-4000-8000-000000000011'$$,
  'Estudio Pro permite activar marca blanca'
);

-- 5) Downgrade seguro: 5 profesionales activos en Pro -> verificar cambio hacia Básico (3)
insert into public.profesionales (negocio_id, nombre)
values
  ('f5000000-0000-4000-8000-000000000011', 'P1'),
  ('f5000000-0000-4000-8000-000000000011', 'P2'),
  ('f5000000-0000-4000-8000-000000000011', 'P3'),
  ('f5000000-0000-4000-8000-000000000011', 'P4'),
  ('f5000000-0000-4000-8000-000000000011', 'P5');

set local role authenticated;
set local request.jwt.claims = '{"sub":"f5000000-0000-4000-8000-000000000002","role":"authenticated"}';

select is(
  (public.verificar_cambio_plan(
    'f5000000-0000-4000-8000-000000000011',
    (select id from public.planes where codigo = 'basico_mensual')
  ) ->> 'permitido')::boolean,
  false,
  'verificar_cambio_plan bloquea downgrade de 5 prof activos a Básico (3)'
);

select is(
  (public.verificar_cambio_plan(
    'f5000000-0000-4000-8000-000000000011',
    (select id from public.planes where codigo = 'basico_mensual')
  ) ->> 'excedente')::int,
  2,
  'verificar_cambio_plan reporta excedente exacto de 2 profesionales'
);

reset role;

select * from finish();
rollback;
