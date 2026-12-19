begin;
select plan(11);

select set_config(
  'test.lunes',
  (date_trunc('week', (now() at time zone 'America/Costa_Rica')::date) + interval '14 days')::date::text,
  true
);

-- 1) Reserva pública como anon con WhatsApp local de 8 dígitos
set local role anon;
select set_config(
  'test.reserva',
  public.crear_cita_publica(
    'barberia-el-patron',
    '20000000-0000-4000-8000-000000000001',
    (current_setting('test.lunes')::date + time '10:00') at time zone 'America/Costa_Rica',
    'Juan Pérez',
    '8888-7766',
    '30000000-0000-4000-8000-000000000001',
    'Primera visita'
  )::text,
  true
);
reset role;

select set_config('test.token', (current_setting('test.reserva')::jsonb ->> 'token'), true);

select ok(char_length(current_setting('test.token')) >= 16, 'crear_cita_publica devuelve un token');
select is((current_setting('test.reserva')::jsonb ->> 'estado'), 'confirmada', 'Cita nace confirmada');
select is((current_setting('test.reserva')::jsonb ->> 'precio')::numeric, 5000.00, 'Precio inicial es 5000');

-- Teléfono normalizado a E.164 Costa Rica
select ok(
  exists (
    select 1 from public.clientes
    where negocio_id = '10000000-0000-4000-8000-000000000001'
      and whatsapp = '+50688887766'
  ),
  'WhatsApp de 8 dígitos se normaliza a +506'
);

-- Auditoría inicial en historial_citas
select is(
  (
    select count(*)::int from public.historial_citas hc
    join public.citas c on c.id = hc.cita_id
    where c.token_acceso = current_setting('test.token')
      and hc.estado_nuevo = 'confirmada'
  ),
  1,
  'Trigger registra estado inicial en historial_citas'
);

-- 2) Cambiar precio del servicio NO altera la cita ya reservada
update public.servicios set precio = 9500.00 where id = '20000000-0000-4000-8000-000000000001';
select is(
  (select precio_congelado from public.citas where token_acceso = current_setting('test.token')),
  5000.00,
  'precio_congelado permanece inmutable tras editar el servicio'
);

-- 3) Intento de doble reserva en slot solapado falla con HORARIO_NO_DISPONIBLE
select throws_ok(
  $$set local role anon;
    select public.crear_cita_publica(
      'barberia-el-patron',
      '20000000-0000-4000-8000-000000000001',
      (current_setting('test.lunes')::date + time '10:15') at time zone 'America/Costa_Rica',
      'Otro Cliente',
      '88881234',
      '30000000-0000-4000-8000-000000000001'
    )$$,
  'P0001', 'HORARIO_NO_DISPONIBLE',
  'Segunda reserva solapada falla con HORARIO_NO_DISPONIBLE'
);

-- 4) Consultar por token como anon
set local role anon;
select is(
  (public.obtener_cita_por_token(current_setting('test.token')) ->> 'puede_cancelar')::boolean,
  true,
  'obtener_cita_por_token permite cancelar'
);

-- 5) Cancelar por token
select is(
  (public.cancelar_cita_por_token(current_setting('test.token'), 'No puedo asistir') ->> 'estado'),
  'cancelada_cliente',
  'cancelar_cita_por_token cambia estado a cancelada_cliente'
);
reset role;

-- Auditoría de la cancelación
select is(
  (
    select count(*)::int from public.historial_citas hc
    join public.citas c on c.id = hc.cita_id
    where c.token_acceso = current_setting('test.token')
      and hc.estado_anterior = 'confirmada'
      and hc.estado_nuevo = 'cancelada_cliente'
  ),
  1,
  'Trigger audita la cancelación del cliente'
);

-- El slot vuelve a quedar disponible
select ok(
  exists (
    select 1 from public.obtener_horas_disponibles(
      'barberia-el-patron',
      '20000000-0000-4000-8000-000000000001',
      current_setting('test.lunes')::date,
      '30000000-0000-4000-8000-000000000001'
    ) h
    where (h.inicio at time zone 'America/Costa_Rica')::time = time '10:00'
  ),
  'El slot 10:00 vuelve a estar libre tras cancelar'
);

select * from finish();
rollback;
