-- =====================================================================
-- AgendaFlow · 04 · Catálogo: servicios, profesionales, N:M
-- =====================================================================
-- Patrón multi-tenant: cada tabla tiene UNIQUE (negocio_id, id) para que
-- las tablas hijas usen FKs compuestas y sea IMPOSIBLE mezclar datos de
-- dos negocios distintos.

create table public.servicios (
  id           uuid primary key default gen_random_uuid(),
  negocio_id   uuid not null references public.negocios (id) on delete cascade,
  nombre       text not null check (char_length(nombre) between 2 and 80),
  descripcion  text check (char_length(descripcion) <= 300),
  -- Regla de negocio: la duración y el precio los define el negocio, nunca el cliente.
  duracion_min integer not null check (duracion_min between 5 and 480 and duracion_min % 5 = 0),
  buffer_min   integer not null default 0 check (buffer_min between 0 and 60),
  precio       numeric(10, 2) not null check (precio >= 0),
  orden        integer not null default 0,
  activo       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (negocio_id, id)
);
comment on column public.servicios.buffer_min is 'Minutos de limpieza/descanso que se bloquean después del servicio.';

create table public.profesionales (
  id         uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  user_id    uuid references auth.users (id) on delete set null,
  nombre     text not null check (char_length(nombre) between 2 and 80),
  foto_url   text,
  bio        text check (char_length(bio) <= 300),
  orden      integer not null default 0,
  activo     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (negocio_id, id)
);
create index profesionales_user_id_idx on public.profesionales (user_id);
comment on column public.profesionales.user_id is 'Opcional: login propio del profesional (v2).';

create table public.profesional_servicios (
  negocio_id     uuid not null,
  profesional_id uuid not null,
  servicio_id    uuid not null,
  primary key (profesional_id, servicio_id),
  foreign key (negocio_id, profesional_id) references public.profesionales (negocio_id, id) on delete cascade,
  foreign key (negocio_id, servicio_id)    references public.servicios (negocio_id, id)     on delete cascade
);
create index profesional_servicios_servicio_idx on public.profesional_servicios (negocio_id, servicio_id);
