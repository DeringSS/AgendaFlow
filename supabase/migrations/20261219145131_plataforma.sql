-- =====================================================================
-- AgendaFlow · 02 · Plataforma: perfiles, super_admins, planes
-- =====================================================================

create table public.perfiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  nombre_completo text check (char_length(nombre_completo) <= 120),
  telefono        text check (char_length(telefono) <= 20),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
comment on table public.perfiles is 'Datos básicos del usuario autenticado (1:1 con auth.users).';

-- Dueños de la plataforma. Sin políticas de escritura: solo se modifica
-- desde SQL / service_role.
create table public.super_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
comment on table public.super_admins is 'Usuarios con acceso al panel Super-Admin.';

create table public.planes (
  id                uuid primary key default gen_random_uuid(),
  codigo            text not null unique check (codigo ~ '^[a-z0-9_]+$'),
  nombre            text not null check (char_length(nombre) between 2 and 60),
  precio            numeric(10, 2) not null check (precio >= 0),
  moneda            char(3) not null default 'CRC',
  duracion_dias     integer not null check (duracion_dias > 0),
  max_profesionales integer check (max_profesionales > 0),
  activo            boolean not null default true,
  created_at        timestamptz not null default now()
);
comment on table public.planes is 'Catálogo de planes de suscripción (mensual, anual...).';
