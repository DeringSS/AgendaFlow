begin;
select plan(10);

select set_config(
  'test.lunes',
  (date_trunc('week', (now() at time zone 'America/Costa_Rica')::date) + interval '14 days')::date::text,
  true
);

insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('f2000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'owner-f2@test.local', '{}'::jsonb, '{}'::jsonb, now(), now());

insert into public.negocios (id, slug, nombre, cancelacion_limite_horas, intervalo_slots_min)
values ('f2000000-0000-4000-8000-000000000010', 'negocio-f2', 'Barbería F2', 2, 15);

insert into public.miembros_negocio (negocio_id, user_id, rol)
values ('f2000000-0000-4000-8000-000000000010', 'f2000000-0000-4000-8000-000000000001', 'owner');

insert into public.suscripciones (negocio_id, estado, fecha_inicio, fecha_fin)
values ('f2000000-0000-4000-8000-000000000010', 'trial', now(), now() + interval '14 days');

insert into public.servicios (id, negocio_id, nombre, duracion_min, buffer_min, precio)
values ('f2000000-0000-4000-8000-000000000020', 'f2000000-0000-4000-8000-000000000010', 'Corte F2', 30, 0, 6000);

insert into public.profesionales (id, negocio_id, nombre)
values ('f2000000-0000-4000-8000-000000000030', 'f2000000-0000-4000-8000-000000000010', 'Barbero F2');

insert into public.profesional_servicios (negocio_id, profesional_id, servicio_id)
values ('f2000000-0000-4000-8000-000000000010', 'f2000000-0000-4000-8000-000000000030', 'f2000000-0000-4000-8000-000000000020');

insert into public.horarios_laborales (negocio_id, profesional_id, dia_semana, hora_inicio, hora_fin)
values ('f2000000-0000-4000-8000-000000000010', 'f2000000-0000-4000-8000-000000000030', 1, '09:00', '17:00');

-- Crear dos citas (10:00 y 11:00)
select set_config(
  'test.tok1',
  public.crear_cita_publica(
    'negocio-f2',
    'f2000000-0000-4000-8000-000000000020',
    (current_setting('test.lunes')::date + time '10:00') at time zone 'America/Costa_Rica',
    'Cliente Uno',
    '88881111'
  ) ->> 'token',
  true
);

select public.crear_cita_publica(
  'negocio-f2',
  'f2000000-0000-4000-8000-000000000020',
  (current_setting('test.lunes')::date + time '11:00') at time zone 'America/Costa_Rica',
  'Cliente Dos',
  '88882222'
);

-- 1) obtener_cita_por_token expone puede_reprogramar = true
select is(
  (public.obtener_cita_por_token(current_setting('test.tok1')) ->> 'puede_reprogramar')::boolean,
  true,
  'obtener_cita_por_token expone puede_reprogramar = true'
);

-- 2) Reprogramar con solape parcial sobre su propio horario (10:00 -> 10:15) funciona
select is(
  (public.reprogramar_cita_por_token(
    current_setting('test.tok1'),
    (current_setting('test.lunes')::date + time '10:15') at time zone 'America/Costa_Rica'
  ) ->> 'reprogramaciones_count')::int,
  1,
  'Reprogramar con solape parcial sobre su propio hueco funciona'
);

-- 3) Reprogramar chocando con Cliente Dos (11:00) falla
select throws_ok(
  $$select public.reprogramar_cita_por_token(
    current_setting('test.tok1'),
    (current_setting('test.lunes')::date + time '11:00') at time zone 'America/Costa_Rica'
  )$$,
  'P0001', 'HORARIO_NO_DISPONIBLE',
  'Choque con otra cita al reprogramar devuelve HORARIO_NO_DISPONIBLE'
);

-- 4) Completar 2da y 3ra reprogramación, la 4ta debe fallar por límite
select public.reprogramar_cita_por_token(
  current_setting('test.tok1'),
  (current_setting('test.lunes')::date + time '12:00') at time zone 'America/Costa_Rica'
);
select public.reprogramar_cita_por_token(
  current_setting('test.tok1'),
  (current_setting('test.lunes')::date + time '13:00') at time zone 'America/Costa_Rica'
);

select is(
  (public.obtener_cita_por_token(current_setting('test.tok1')) ->> 'puede_reprogramar')::boolean,
  false,
  'Tras 3 reprogramaciones puede_reprogramar pasa a false'
);

select throws_ok(
  $$select public.reprogramar_cita_por_token(
    current_setting('test.tok1'),
    (current_setting('test.lunes')::date + time '14:00') at time zone 'America/Costa_Rica'
  )$$,
  'P0001', 'LIMITE_REPROGRAMACIONES_ALCANZADO',
  'La 4.ª reprogramación falla con LIMITE_REPROGRAMACIONES_ALCANZADO'
);

-- 5) Cita pasada / fuera de plazo no permite reprogramar
insert into public.clientes (id, negocio_id, nombre, whatsapp)
values ('f2000000-0000-4000-8000-000000000040', 'f2000000-0000-4000-8000-000000000010', 'Cliente Antiguo', '+50688883333');

insert into public.citas (
  negocio_id, profesional_id, servicio_id, cliente_id,
  inicio_ts, fin_ts, ocupado_hasta,
  servicio_nombre_snapshot, duracion_congelada, buffer_congelado, precio_congelado,
  estado, origen, token_acceso
) values (
  'f2000000-0000-4000-8000-000000000010',
  'f2000000-0000-4000-8000-000000000030',
  'f2000000-0000-4000-8000-000000000020',
  'f2000000-0000-4000-8000-000000000040',
  now() + interval '30 minutes',
  now() + interval '60 minutes',
  now() + interval '60 minutes',
  'Corte F2', 30, 0, 6000,
  'confirmada', 'portal_publico', 'tok_f2_tarde'
);

select throws_ok(
  $$select public.reprogramar_cita_por_token(
    'tok_f2_tarde',
    (current_setting('test.lunes')::date + time '15:00') at time zone 'America/Costa_Rica'
  )$$,
  'P0001', 'FUERA_DE_PLAZO_REPROGRAMACION',
  'Reprogramar fuera de la ventana de anticipación falla con FUERA_DE_PLAZO_REPROGRAMACION'
);

-- Cita completada hace 45 días para probar clientes inactivos y reporte_panel
insert into public.citas (
  negocio_id, profesional_id, servicio_id, cliente_id,
  inicio_ts, fin_ts, ocupado_hasta,
  servicio_nombre_snapshot, duracion_congelada, buffer_congelado, precio_congelado,
  estado, origen
) values (
  'f2000000-0000-4000-8000-000000000010',
  'f2000000-0000-4000-8000-000000000030',
  'f2000000-0000-4000-8000-000000000020',
  'f2000000-0000-4000-8000-000000000040',
  now() - interval '45 days',
  now() - interval '45 days' + interval '30 minutes',
  now() - interval '45 days' + interval '30 minutes',
  'Corte F2', 30, 0, 6000,
  'completada', 'panel'
);

-- 6) Reporte del panel y listado de clientes como owner autenticado
set local role authenticated;
set local request.jwt.claims = '{"sub":"f2000000-0000-4000-8000-000000000001","role":"authenticated"}';

select is(
  ((public.reporte_panel(
    'f2000000-0000-4000-8000-000000000010',
    (now() at time zone 'America/Costa_Rica')::date - 60,
    (now() at time zone 'America/Costa_Rica')::date + 30
  ) -> 'resumen') ->> 'completadas')::int,
  1,
  'reporte_panel contabiliza 1 cita completada'
);

select is(
  ((public.reporte_panel(
    'f2000000-0000-4000-8000-000000000010',
    (now() at time zone 'America/Costa_Rica')::date - 60,
    (now() at time zone 'America/Costa_Rica')::date + 30
  ) -> 'resumen') ->> 'ingreso_real')::numeric,
  6000::numeric,
  'reporte_panel suma ingreso_real correctamente'
);

select ok(
  (select count(*) from public.listar_clientes_panel('f2000000-0000-4000-8000-000000000010')) = 3,
  'listar_clientes_panel devuelve los 3 clientes del negocio'
);

select is(
  (select citas_completadas::int from public.listar_clientes_panel('f2000000-0000-4000-8000-000000000010')
   where id = 'f2000000-0000-4000-8000-000000000040'),
  1,
  'listar_clientes_panel calcula citas_completadas por cliente'
);

reset role;

select * from finish();
rollback;
