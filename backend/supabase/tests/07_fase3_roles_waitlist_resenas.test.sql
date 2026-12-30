begin;
select plan(17);

select set_config(
  'test.lunes',
  (date_trunc('week', (now() at time zone 'America/Costa_Rica')::date) + interval '14 days')::date::text,
  true
);

-- Usuarios: owner + profesional invitado
insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('f3000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'owner-f3@test.local', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('f3000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'prof-f3@test.local', '{}'::jsonb, '{}'::jsonb, now(), now());

insert into public.negocios (id, slug, nombre, cancelacion_limite_horas, intervalo_slots_min)
values ('f3000000-0000-4000-8000-000000000010', 'negocio-f3', 'Barbería F3', 2, 15);

insert into public.miembros_negocio (negocio_id, user_id, rol)
values ('f3000000-0000-4000-8000-000000000010', 'f3000000-0000-4000-8000-000000000001', 'owner');

insert into public.suscripciones (negocio_id, estado, fecha_inicio, fecha_fin)
values ('f3000000-0000-4000-8000-000000000010', 'trial', now(), now() + interval '14 days');

insert into public.servicios (id, negocio_id, nombre, duracion_min, buffer_min, precio)
values ('f3000000-0000-4000-8000-000000000020', 'f3000000-0000-4000-8000-000000000010', 'Corte F3', 30, 0, 7000);

insert into public.profesionales (id, negocio_id, nombre, user_id)
values
  ('f3000000-0000-4000-8000-000000000030', 'f3000000-0000-4000-8000-000000000010', 'Owner F3', 'f3000000-0000-4000-8000-000000000001'),
  ('f3000000-0000-4000-8000-000000000031', 'f3000000-0000-4000-8000-000000000010', 'Invitado F3', null);

insert into public.profesional_servicios (negocio_id, profesional_id, servicio_id)
values
  ('f3000000-0000-4000-8000-000000000010', 'f3000000-0000-4000-8000-000000000030', 'f3000000-0000-4000-8000-000000000020'),
  ('f3000000-0000-4000-8000-000000000010', 'f3000000-0000-4000-8000-000000000031', 'f3000000-0000-4000-8000-000000000020');

insert into public.horarios_laborales (negocio_id, profesional_id, dia_semana, hora_inicio, hora_fin)
values
  ('f3000000-0000-4000-8000-000000000010', 'f3000000-0000-4000-8000-000000000030', 1, '09:00', '17:00'),
  ('f3000000-0000-4000-8000-000000000010', 'f3000000-0000-4000-8000-000000000031', 1, '09:00', '17:00');

-- Crear una cita para Owner y otra para Invitado
select set_config(
  'test.tok_owner',
  public.crear_cita_publica(
    'negocio-f3',
    'f3000000-0000-4000-8000-000000000020',
    (current_setting('test.lunes')::date + time '10:00') at time zone 'America/Costa_Rica',
    'Cliente Owner',
    '88880001',
    'f3000000-0000-4000-8000-000000000030'
  ) ->> 'token',
  true
);

select set_config(
  'test.tok_inv',
  public.crear_cita_publica(
    'negocio-f3',
    'f3000000-0000-4000-8000-000000000020',
    (current_setting('test.lunes')::date + time '11:00') at time zone 'America/Costa_Rica',
    'Cliente Invitado',
    '88880002',
    'f3000000-0000-4000-8000-000000000031'
  ) ->> 'token',
  true
);

select set_config(
  'test.cita_owner_id',
  (select id::text from public.citas where token_acceso = current_setting('test.tok_owner')),
  true
);

select set_config(
  'test.cita_inv_id',
  (select id::text from public.citas where token_acceso = current_setting('test.tok_inv')),
  true
);

-- 1) Owner crea invitación de profesional
set local role authenticated;
set local request.jwt.claims = '{"sub":"f3000000-0000-4000-8000-000000000001","role":"authenticated"}';

select set_config(
  'test.inv_token',
  public.crear_invitacion_profesional(
    'f3000000-0000-4000-8000-000000000010',
    'f3000000-0000-4000-8000-000000000031',
    'barbero.invitado@test.local'
  ) ->> 'token',
  true
);

select ok(
  char_length(current_setting('test.inv_token')) >= 32,
  'crear_invitacion_profesional genera un token válido'
);

reset role;

-- 2) Público consulta invitación por token sin exponer correo completo
set local role anon;
select is(
  public.obtener_invitacion_por_token(current_setting('test.inv_token')) ->> 'estado',
  'pendiente',
  'obtener_invitacion_por_token devuelve estado pendiente'
);

select is(
  public.obtener_invitacion_por_token(current_setting('test.inv_token')) ->> 'email_enmascarado',
  'ba**************@test.local',
  'obtener_invitacion_por_token enmascara el correo electrónico'
);
reset role;

-- 3) Profesional acepta invitación y queda vinculado
set local role authenticated;
set local request.jwt.claims = '{"sub":"f3000000-0000-4000-8000-000000000002","role":"authenticated"}';

select is(
  (public.aceptar_invitacion_profesional(current_setting('test.inv_token')) ->> 'ok')::boolean,
  true,
  'aceptar_invitacion_profesional vincula al usuario como profesional'
);

-- 4) RLS citas: profesional solo ve SU propia cita
select is(
  (select count(*)::int from public.citas where negocio_id = 'f3000000-0000-4000-8000-000000000010'),
  1,
  'RLS citas_select restringe al rol profesional a sus propias citas'
);

-- 5) Profesional NO puede cambiar estado de la cita del owner
select throws_ok(
  $$select public.cambiar_estado_cita(current_setting('test.cita_owner_id')::uuid, 'completada')$$,
  '42501', 'NO_AUTORIZADO',
  'Profesional no puede modificar citas de otro profesional'
);

-- 6) Profesional SÍ puede crear su propio bloqueo
select lives_ok(
  $$insert into public.bloqueos (negocio_id, profesional_id, inicio_ts, fin_ts, motivo)
    values (
      'f3000000-0000-4000-8000-000000000010',
      'f3000000-0000-4000-8000-000000000031',
      now() + interval '3 days',
      now() + interval '3 days 1 hour',
      'Cita médica'
    )$$,
  'Profesional puede crear su propio bloqueo'
);

-- 7) Profesional NO puede crear un bloqueo global (profesional_id null)
select throws_ok(
  $$insert into public.bloqueos (negocio_id, profesional_id, inicio_ts, fin_ts, motivo)
    values (
      'f3000000-0000-4000-8000-000000000010',
      null,
      now() + interval '4 days',
      now() + interval '4 days 1 hour',
      'Cierre global no autorizado'
    )$$,
  '42501', null,
  'Profesional no puede crear bloqueos globales del negocio'
);

reset role;

-- 8) Lista de espera pública (anon)
set local role anon;
select is(
  public.unirse_lista_espera(
    'negocio-f3',
    'f3000000-0000-4000-8000-000000000020',
    current_setting('test.lunes')::date,
    'Cliente Espera',
    '88889999',
    'f3000000-0000-4000-8000-000000000031',
    'espera@test.local'
  ) ->> 'estado',
  'esperando',
  'unirse_lista_espera registra solicitud en estado esperando'
);

-- 9) Duplicado en lista de espera falla
select throws_ok(
  $$select public.unirse_lista_espera(
    'negocio-f3',
    'f3000000-0000-4000-8000-000000000020',
    current_setting('test.lunes')::date,
    'Cliente Espera',
    '88889999',
    'f3000000-0000-4000-8000-000000000031'
  )$$,
  'P0001', 'YA_EN_LISTA_ESPERA',
  'Duplicado de lista de espera falla con YA_EN_LISTA_ESPERA'
);

-- 10) Cancelar cita del invitado notifica a lista de espera
select public.cancelar_cita_por_token(current_setting('test.tok_inv'), 'No puedo ir');
reset role;

select is(
  (select estado from public.lista_espera
   where negocio_id = 'f3000000-0000-4000-8000-000000000010' and whatsapp = '+50688889999'),
  'notificado',
  'Cancelar cita compatible actualiza lista_espera a notificado'
);

select ok(
  (select count(*) from public.notificaciones_cita
   where negocio_id = 'f3000000-0000-4000-8000-000000000010' and tipo = 'waitlist_disponible') >= 1,
  'Cancelar cita compatible encola notificación waitlist_disponible'
);

-- 11) Reseña falla si la cita aún no está completada
select throws_ok(
  $$select public.crear_resena_por_token(current_setting('test.tok_owner'), 5, 'Excelente')$$,
  'P0001', 'CITA_NO_RESENABLE',
  'No se puede reseñar una cita que no está completada'
);

-- Completar cita del owner para probar flujo de reseña verificada
update public.citas
set estado = 'completada'
where id = current_setting('test.cita_owner_id')::uuid;

-- 12) obtener_cita_por_token expone puede_resenar = true
select is(
  (public.obtener_cita_por_token(current_setting('test.tok_owner')) ->> 'puede_resenar')::boolean,
  true,
  'Cita completada sin reseña expone puede_resenar = true'
);

-- 13) crear_resena_por_token inserta reseña y duplicado falla
select is(
  ((public.crear_resena_por_token(current_setting('test.tok_owner'), 5, 'Excelente atención') -> 'resena') ->> 'calificacion')::int,
  5,
  'crear_resena_por_token guarda la calificación y comentario'
);

select throws_ok(
  $$select public.crear_resena_por_token(current_setting('test.tok_owner'), 4, 'Segunda reseña')$$,
  'P0001', 'RESENA_YA_EXISTE',
  'No se permite reseñar dos veces la misma cita'
);

-- 14) obtener_portal expone resenas_resumen y lista de reseñas visibles
select is(
  ((public.obtener_portal('negocio-f3') -> 'resenas_resumen') ->> 'total')::int,
  1,
  'obtener_portal refleja total de reseñas verificadas'
);

select * from finish();
rollback;
