-- =====================================================================
-- AgendaFlow · 03 · Tenant: negocios, miembros, suscripciones, pagos
-- =====================================================================

create table public.negocios (
  id                       uuid primary key default gen_random_uuid(),
  slug                     text not null unique
    check (
      slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      and char_length(slug) between 3 and 50
      and slug not in ('admin', 'api', 'app', 'auth', 'b', 'cita', 'demo', 'login',
                       'onboarding', 'panel', 'registro', 'superadmin', 'soporte', 'www')
    ),
  nombre                   text not null check (char_length(nombre) between 2 and 80),
  descripcion              text check (char_length(descripcion) <= 500),
  logo_url                 text,
  portada_url              text,
  whatsapp                 text check (whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  telefono                 text check (char_length(telefono) <= 20),
  direccion                text check (char_length(direccion) <= 200),
  google_maps_url          text,
  instagram                text check (char_length(instagram) <= 60),
  color_primario           text not null default '#0f172a' check (color_primario ~ '^#[0-9a-fA-F]{6}$'),
  moneda                   char(3) not null default 'CRC',
  zona_horaria             text not null default 'America/Costa_Rica',
  -- Reglas de reserva
  intervalo_slots_min      integer not null default 15 check (intervalo_slots_min in (5, 10, 15, 20, 30, 60)),
  anticipacion_min_horas   integer not null default 1  check (anticipacion_min_horas between 0 and 168),
  ventana_reserva_dias     integer not null default 30 check (ventana_reserva_dias between 1 and 365),
  cancelacion_limite_horas integer not null default 2  check (cancelacion_limite_horas between 0 and 168),
  confirmacion_automatica  boolean not null default true,
  -- Interruptor manual del Super-Admin
  activo                   boolean not null default true,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
comment on table public.negocios is 'Inquilino (tenant). Cada barbería/salón es un negocio aislado por slug.';
comment on column public.negocios.confirmacion_automatica is 'true: las citas públicas nacen confirmadas; false: nacen pendientes.';

create table public.miembros_negocio (
  id         uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  rol        public.rol_miembro not null default 'profesional',
  activo     boolean not null default true,
  created_at timestamptz not null default now(),
  unique (negocio_id, user_id)
);
create index miembros_negocio_user_id_idx on public.miembros_negocio (user_id);

create table public.suscripciones (
  id           uuid primary key default gen_random_uuid(),
  negocio_id   uuid not null unique references public.negocios (id) on delete cascade,
  plan_id      uuid references public.planes (id),
  estado       public.estado_suscripcion not null default 'trial',
  fecha_inicio timestamptz not null default now(),
  fecha_fin    timestamptz not null,
  notas        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (fecha_fin > fecha_inicio)
);
create index suscripciones_plan_id_idx on public.suscripciones (plan_id);
create index suscripciones_vencimiento_idx on public.suscripciones (fecha_fin)
  where estado in ('trial', 'activa');

create table public.pagos_suscripcion (
  id             uuid primary key default gen_random_uuid(),
  suscripcion_id uuid not null references public.suscripciones (id) on delete cascade,
  plan_id        uuid not null references public.planes (id),
  monto          numeric(10, 2) not null check (monto >= 0),
  metodo         text not null check (metodo in ('sinpe', 'transferencia', 'tarjeta', 'otro')),
  referencia     text check (char_length(referencia) <= 120),
  periodo_desde  timestamptz not null,
  periodo_hasta  timestamptz not null,
  registrado_por uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  check (periodo_hasta > periodo_desde)
);
create index pagos_suscripcion_suscripcion_id_idx on public.pagos_suscripcion (suscripcion_id);
create index pagos_suscripcion_plan_id_idx on public.pagos_suscripcion (plan_id);
create index pagos_suscripcion_registrado_por_idx on public.pagos_suscripcion (registrado_por);
