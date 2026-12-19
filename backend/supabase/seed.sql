-- =====================================================================
-- AgendaFlow · Seed local de desarrollo y demo
-- =====================================================================
-- Credenciales locales:
--   Super-Admin: admin@agendaflow.app / Admin1234!
--   Barbero Demo: demo@agendaflow.app / Demo1234!

-- ---------------------------------------------------------------------
-- 1) Planes
-- ---------------------------------------------------------------------
insert into public.planes (codigo, nombre, precio, moneda, duracion_dias, max_profesionales, activo)
values
  ('mensual', 'Plan Mensual', 12000.00,  'CRC', 30,  5,  true),
  ('anual',   'Plan Anual',   120000.00, 'CRC', 365, 10, true)
on conflict (codigo) do nothing;

-- ---------------------------------------------------------------------
-- 2) Usuarios de prueba (Super-Admin + Barbero Demo)
-- ---------------------------------------------------------------------
do $$
declare
  v_admin_id uuid := '00000000-0000-4000-8000-000000000001';
  v_demo_id  uuid := '00000000-0000-4000-8000-000000000002';
  v_neg_id   uuid := '10000000-0000-4000-8000-000000000001';
  v_plan_id  uuid;
  v_s_corte  uuid := '20000000-0000-4000-8000-000000000001';
  v_s_combo  uuid := '20000000-0000-4000-8000-000000000002';
  v_s_barba  uuid := '20000000-0000-4000-8000-000000000003';
  v_p_carlos uuid := '30000000-0000-4000-8000-000000000001';
  v_p_andres uuid := '30000000-0000-4000-8000-000000000002';
  v_c_diego  uuid := '40000000-0000-4000-8000-000000000001';
  v_c_luis   uuid := '40000000-0000-4000-8000-000000000002';
  v_manana   date := ((now() at time zone 'America/Costa_Rica')::date + 1);
  v_dia      smallint;
begin
  -- Auth users (GoTrue exige '' en columnas de token, nunca NULL)
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, confirmation_token, recovery_token,
    email_change_token_new, email_change, email_change_token_current,
    phone_change, phone_change_token, reauthentication_token,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values
    (
      '00000000-0000-0000-0000-000000000000',
      v_admin_id, 'authenticated', 'authenticated',
      'admin@agendaflow.app',
      extensions.crypt('Admin1234!', extensions.gen_salt('bf')),
      now(), '', '', '', '', '', '', '', '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"nombre_completo":"Super Admin"}'::jsonb,
      now(), now()
    ),
    (
      '00000000-0000-0000-0000-000000000000',
      v_demo_id, 'authenticated', 'authenticated',
      'demo@agendaflow.app',
      extensions.crypt('Demo1234!', extensions.gen_salt('bf')),
      now(), '', '', '', '', '', '', '', '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"nombre_completo":"Carlos Méndez"}'::jsonb,
      now(), now()
    )
  on conflict (id) do nothing;

  insert into auth.identities (
    id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  )
  values
    (
      gen_random_uuid(), v_admin_id, v_admin_id::text,
      jsonb_build_object('sub', v_admin_id::text, 'email', 'admin@agendaflow.app', 'email_verified', true),
      'email', now(), now(), now()
    ),
    (
      gen_random_uuid(), v_demo_id, v_demo_id::text,
      jsonb_build_object('sub', v_demo_id::text, 'email', 'demo@agendaflow.app', 'email_verified', true),
      'email', now(), now(), now()
    )
  on conflict (provider, provider_id) do nothing;

  insert into public.super_admins (user_id)
  values (v_admin_id)
  on conflict (user_id) do nothing;

  -- -------------------------------------------------------------------
  -- 3) Negocio Demo: Barbería El Patrón
  -- -------------------------------------------------------------------
  select id into v_plan_id from public.planes where codigo = 'mensual';

  insert into public.negocios (
    id, slug, nombre, descripcion, whatsapp, telefono, direccion,
    color_primario, moneda, zona_horaria,
    intervalo_slots_min, anticipacion_min_horas, ventana_reserva_dias,
    cancelacion_limite_horas, confirmacion_automatica, activo
  )
  values (
    v_neg_id,
    'barberia-el-patron',
    'Barbería El Patrón',
    'Cortes clásicos, degradados y cuidado de barba en Escazú Centro.',
    '+50688881111',
    '+50622881111',
    'San José, Escazú Centro, 100m norte de la iglesia',
    '#0f172a',
    'CRC',
    'America/Costa_Rica',
    15, 1, 30, 2, true, true
  )
  on conflict (slug) do nothing;

  insert into public.miembros_negocio (negocio_id, user_id, rol, activo)
  values (v_neg_id, v_demo_id, 'owner', true)
  on conflict (negocio_id, user_id) do nothing;

  insert into public.suscripciones (id, negocio_id, plan_id, estado, fecha_inicio, fecha_fin, notas)
  values (
    '10000000-0000-4000-8000-000000000010',
    v_neg_id, v_plan_id, 'activa', now(), now() + interval '1 year',
    'Cuenta demo oficial'
  )
  on conflict (negocio_id) do nothing;

  -- Servicios
  insert into public.servicios (id, negocio_id, nombre, descripcion, duracion_min, buffer_min, precio, orden, activo)
  values
    (v_s_corte, v_neg_id, 'Corte clásico',     'Corte con tijera o máquina, lavado y peinado.', 30, 5,  5000.00, 1, true),
    (v_s_combo, v_neg_id, 'Corte + Barba',     'Corte completo con perfilado de barba y toalla caliente.', 60, 10, 8000.00, 2, true),
    (v_s_barba, v_neg_id, 'Barba y perfilado', 'Arreglo, navaja y aceite hidratante para barba.', 30, 0,  4000.00, 3, true)
  on conflict (id) do nothing;

  -- Profesionales
  insert into public.profesionales (id, negocio_id, user_id, nombre, bio, orden, activo)
  values
    (v_p_carlos, v_neg_id, v_demo_id, 'Carlos Méndez', 'Barbero senior con 8 años de experiencia en cortes clásicos.', 1, true),
    (v_p_andres, v_neg_id, null,      'Andrés Rojas',  'Especialista en fades y diseño moderno.', 2, true)
  on conflict (id) do nothing;

  -- Servicios por profesional (Carlos: todos; Andrés: Corte clásico y Corte + Barba)
  insert into public.profesional_servicios (negocio_id, profesional_id, servicio_id)
  values
    (v_neg_id, v_p_carlos, v_s_corte),
    (v_neg_id, v_p_carlos, v_s_combo),
    (v_neg_id, v_p_carlos, v_s_barba),
    (v_neg_id, v_p_andres, v_s_corte),
    (v_neg_id, v_p_andres, v_s_combo)
  on conflict (profesional_id, servicio_id) do nothing;

  -- Horarios: lunes (1) a sábado (6), 09:00-12:00 y 13:00-18:00
  if not exists (select 1 from public.horarios_laborales where negocio_id = v_neg_id) then
    for v_dia in 1..6 loop
      insert into public.horarios_laborales (negocio_id, profesional_id, dia_semana, hora_inicio, hora_fin)
      values
        (v_neg_id, v_p_carlos, v_dia, '09:00', '12:00'),
        (v_neg_id, v_p_carlos, v_dia, '13:00', '18:00'),
        (v_neg_id, v_p_andres, v_dia, '09:00', '12:00'),
        (v_neg_id, v_p_andres, v_dia, '13:00', '18:00');
    end loop;
  end if;

  -- Clientes y citas de ejemplo para mañana
  insert into public.clientes (id, negocio_id, nombre, whatsapp)
  values
    (v_c_diego, v_neg_id, 'Diego Vargas', '+50687112233'),
    (v_c_luis,  v_neg_id, 'Luis Morales', '+50687445566')
  on conflict (negocio_id, whatsapp) do nothing;

  if not exists (select 1 from public.citas where negocio_id = v_neg_id) then
    insert into public.citas (
      negocio_id, profesional_id, servicio_id, cliente_id,
      inicio_ts, fin_ts, ocupado_hasta,
      servicio_nombre_snapshot, duracion_congelada, buffer_congelado, precio_congelado,
      estado, origen, notas_cliente
    )
    values
      (
        v_neg_id, v_p_carlos, v_s_corte, v_c_diego,
        (v_manana + time '10:00') at time zone 'America/Costa_Rica',
        (v_manana + time '10:30') at time zone 'America/Costa_Rica',
        (v_manana + time '10:35') at time zone 'America/Costa_Rica',
        'Corte clásico', 30, 5, 5000.00,
        'confirmada', 'portal_publico', 'Degradado bajo'
      ),
      (
        v_neg_id, v_p_andres, v_s_combo, v_c_luis,
        (v_manana + time '14:00') at time zone 'America/Costa_Rica',
        (v_manana + time '15:00') at time zone 'America/Costa_Rica',
        (v_manana + time '15:10') at time zone 'America/Costa_Rica',
        'Corte + Barba', 60, 10, 8000.00,
        'confirmada', 'panel', null
      );
  end if;
end;
$$;
