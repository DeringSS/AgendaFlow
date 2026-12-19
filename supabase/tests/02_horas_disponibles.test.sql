begin;
select plan(10);

-- Usamos un lunes futuro (siempre dentro de la ventana de 30 días y no en el pasado)
select set_config(
  'test.lunes',
  (date_trunc('week', (now() at time zone 'America/Costa_Rica')::date) + interval '14 days')::date::text,
  true
);

-- 1) Portal público disponible
select is(
  (public.obtener_portal('barberia-el-patron') ->> 'disponible')::boolean,
  true,
  'obtener_portal reporta barberia-el-patron como disponible'
);
select is(
  jsonb_array_length(public.obtener_portal('barberia-el-patron') -> 'servicios'),
  3,
  'obtener_portal devuelve 3 servicios activos'
);
select is(
  jsonb_array_length(public.obtener_portal('barberia-el-patron') -> 'profesionales'),
  2,
  'obtener_portal devuelve 2 profesionales activos'
);

-- 2) Corte clásico (30m) con Carlos: incluye 09:00 y excluye almuerzo 12:00-13:00
select ok(
  exists (
    select 1 from public.obtener_horas_disponibles(
      'barberia-el-patron',
      '20000000-0000-4000-8000-000000000001',
      current_setting('test.lunes')::date,
      '30000000-0000-4000-8000-000000000001'
    ) h
    where (h.inicio at time zone 'America/Costa_Rica')::time = time '09:00'
  ),
  'Corte clásico incluye slot de las 09:00'
);

select is(
  (
    select count(*)::int from public.obtener_horas_disponibles(
      'barberia-el-patron',
      '20000000-0000-4000-8000-000000000001',
      current_setting('test.lunes')::date,
      '30000000-0000-4000-8000-000000000001'
    ) h
    where (h.inicio at time zone 'America/Costa_Rica')::time >= time '12:00'
      and (h.inicio at time zone 'America/Costa_Rica')::time <  time '13:00'
  ),
  0,
  'Almuerzo 12:00-13:00 está excluido'
);

-- 3) Corte + Barba (60m): no ofrece 11:15, 11:30, 11:45 porque no cabe antes de 12:00
select is(
  (
    select count(*)::int from public.obtener_horas_disponibles(
      'barberia-el-patron',
      '20000000-0000-4000-8000-000000000002',
      current_setting('test.lunes')::date,
      '30000000-0000-4000-8000-000000000001'
    ) h
    where (h.inicio at time zone 'America/Costa_Rica')::time in (time '11:15', time '11:30', time '11:45')
  ),
  0,
  'Servicio de 60m excluye 11:15, 11:30 y 11:45 antes del almuerzo'
);

-- 4) Barba y perfilado: solo lo hace Carlos, no Andrés
select is(
  (
    select count(*)::int from public.obtener_horas_disponibles(
      'barberia-el-patron',
      '20000000-0000-4000-8000-000000000003',
      current_setting('test.lunes')::date,
      '30000000-0000-4000-8000-000000000002'
    )
  ),
  0,
  'Andrés no tiene horas para Barba y perfilado (no asignado)'
);

-- 5) Bloqueo puntual remueve slots afectados (14:00-15:00)
insert into public.bloqueos (negocio_id, profesional_id, inicio_ts, fin_ts, motivo)
values (
  '10000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001',
  (current_setting('test.lunes')::date + time '14:00') at time zone 'America/Costa_Rica',
  (current_setting('test.lunes')::date + time '15:00') at time zone 'America/Costa_Rica',
  'Almuerzo extendido'
);

select is(
  (
    select count(*)::int from public.obtener_horas_disponibles(
      'barberia-el-patron',
      '20000000-0000-4000-8000-000000000001',
      current_setting('test.lunes')::date,
      '30000000-0000-4000-8000-000000000001'
    ) h
    where (h.inicio at time zone 'America/Costa_Rica')::time in (time '14:00', time '14:15', time '14:30', time '14:45')
  ),
  0,
  'Bloqueo 14:00-15:00 elimina los slots solapados'
);

-- 6) Cita de 30m + buffer 5m a las 09:00 bloquea hasta 09:35 (próximo slot libre: 09:45)
insert into public.citas (
  negocio_id, profesional_id, servicio_id, cliente_id,
  inicio_ts, fin_ts, ocupado_hasta,
  servicio_nombre_snapshot, duracion_congelada, buffer_congelado, precio_congelado,
  estado, origen
)
values (
  '10000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  (current_setting('test.lunes')::date + time '09:00') at time zone 'America/Costa_Rica',
  (current_setting('test.lunes')::date + time '09:30') at time zone 'America/Costa_Rica',
  (current_setting('test.lunes')::date + time '09:35') at time zone 'America/Costa_Rica',
  'Corte clásico', 30, 5, 5000.00, 'confirmada', 'portal_publico'
);

select is(
  (
    select count(*)::int from public.obtener_horas_disponibles(
      'barberia-el-patron',
      '20000000-0000-4000-8000-000000000001',
      current_setting('test.lunes')::date,
      '30000000-0000-4000-8000-000000000001'
    ) h
    where (h.inicio at time zone 'America/Costa_Rica')::time in (time '09:00', time '09:15', time '09:30')
  ),
  0,
  'Cita 09:00-09:30 + buffer 5m bloquea 09:00, 09:15 y 09:30'
);

select ok(
  exists (
    select 1 from public.obtener_horas_disponibles(
      'barberia-el-patron',
      '20000000-0000-4000-8000-000000000001',
      current_setting('test.lunes')::date,
      '30000000-0000-4000-8000-000000000001'
    ) h
    where (h.inicio at time zone 'America/Costa_Rica')::time = time '09:45'
  ),
  'El próximo slot libre tras cita+buffer es 09:45'
);

select * from finish();
rollback;
