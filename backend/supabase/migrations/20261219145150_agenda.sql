-- =====================================================================
-- AgendaFlow · 05 · Agenda: horarios, bloqueos, clientes, citas
-- =====================================================================

-- Intervalos semanales de trabajo. Varias filas por día modelan el
-- almuerzo: lunes 09:00-12:00 + lunes 13:00-18:00.
create table public.horarios_laborales (
  id             uuid primary key default gen_random_uuid(),
  negocio_id     uuid not null,
  profesional_id uuid not null,
  dia_semana     smallint not null check (dia_semana between 0 and 6), -- 0 = domingo
  hora_inicio    time not null,
  hora_fin       time not null,
  check (hora_fin > hora_inicio),
  foreign key (negocio_id, profesional_id) references public.profesionales (negocio_id, id) on delete cascade,
  -- Un profesional no puede tener dos intervalos solapados el mismo día.
  constraint horarios_sin_solapamiento exclude using gist (
    profesional_id with =,
    dia_semana     with =,
    public.rango_horas(hora_inicio, hora_fin, '[)') with &&
  )
);
create index horarios_laborales_negocio_prof_idx on public.horarios_laborales (negocio_id, profesional_id);

-- Cierres puntuales. profesional_id NULL = cierra todo el negocio.
create table public.bloqueos (
  id             uuid primary key default gen_random_uuid(),
  negocio_id     uuid not null references public.negocios (id) on delete cascade,
  profesional_id uuid,
  inicio_ts      timestamptz not null,
  fin_ts         timestamptz not null,
  motivo         text check (char_length(motivo) <= 120),
  created_at     timestamptz not null default now(),
  check (fin_ts > inicio_ts),
  foreign key (negocio_id, profesional_id) references public.profesionales (negocio_id, id) on delete cascade
);
create index bloqueos_negocio_rango_idx on public.bloqueos using gist (negocio_id, tstzrange(inicio_ts, fin_ts, '[)'));
create index bloqueos_negocio_prof_idx on public.bloqueos (negocio_id, profesional_id);

-- Cliente final (sin cuenta), deduplicado por WhatsApp dentro de cada negocio.
create table public.clientes (
  id         uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  nombre     text not null check (char_length(nombre) between 2 and 80),
  whatsapp   text not null check (whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  email      text check (char_length(email) <= 120),
  notas      text check (char_length(notas) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (negocio_id, whatsapp),
  unique (negocio_id, id)
);

create table public.citas (
  id                       uuid primary key default gen_random_uuid(),
  negocio_id               uuid not null references public.negocios (id) on delete cascade,
  profesional_id           uuid not null,
  servicio_id              uuid not null,
  cliente_id               uuid not null,
  inicio_ts                timestamptz not null,
  fin_ts                   timestamptz not null, -- inicio + duración (lo que ve el cliente)
  ocupado_hasta            timestamptz not null, -- fin + buffer (lo que bloquea la agenda)
  -- Snapshot inmutable: si el negocio cambia el servicio, la cita no cambia.
  servicio_nombre_snapshot text not null,
  duracion_congelada       integer not null,
  buffer_congelado         integer not null default 0,
  precio_congelado         numeric(10, 2) not null,
  estado                   public.estado_cita not null default 'confirmada',
  origen                   public.origen_cita not null,
  token_acceso             text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  notas_cliente            text check (char_length(notas_cliente) <= 300),
  notas_internas           text check (char_length(notas_internas) <= 500),
  cancelada_en             timestamptz,
  motivo_cancelacion       text check (char_length(motivo_cancelacion) <= 200),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  check (fin_ts > inicio_ts),
  check (ocupado_hasta >= fin_ts),
  foreign key (negocio_id, profesional_id) references public.profesionales (negocio_id, id) on delete restrict,
  foreign key (negocio_id, servicio_id)    references public.servicios (negocio_id, id)     on delete restrict,
  foreign key (negocio_id, cliente_id)     references public.clientes (negocio_id, id)      on delete restrict,
  -- 🔒 Garantía anti-doble-reserva: dos citas activas del mismo profesional
  -- nunca pueden solaparse, aunque lleguen al mismo milisegundo.
  constraint citas_sin_solapamiento exclude using gist (
    profesional_id with =,
    tstzrange(inicio_ts, ocupado_hasta, '[)') with &&
  ) where (estado in ('pendiente', 'confirmada'))
);
create index citas_negocio_inicio_idx on public.citas (negocio_id, inicio_ts);
create index citas_profesional_inicio_idx on public.citas (negocio_id, profesional_id, inicio_ts);
create index citas_servicio_idx on public.citas (negocio_id, servicio_id);
create index citas_cliente_idx on public.citas (negocio_id, cliente_id, inicio_ts desc);

create table public.historial_citas (
  id              uuid primary key default gen_random_uuid(),
  cita_id         uuid not null references public.citas (id) on delete cascade,
  negocio_id      uuid not null references public.negocios (id) on delete cascade,
  estado_anterior public.estado_cita,
  estado_nuevo    public.estado_cita not null,
  cambiado_por    uuid references auth.users (id) on delete set null, -- NULL = cliente vía token
  created_at      timestamptz not null default now()
);
create index historial_citas_cita_idx on public.historial_citas (cita_id, created_at);
create index historial_citas_negocio_idx on public.historial_citas (negocio_id);
create index historial_citas_cambiado_por_idx on public.historial_citas (cambiado_por);
