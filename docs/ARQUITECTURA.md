# 🗓️ AgendaFlow — Arquitectura v1 (MVP)

> SaaS multi-tenant de citas para barberías (extensible a salones, uñas, veterinarias, consultorios).
> Basado en tu documento `Plan_Proyectos_Portafolio.docx`, con mejoras para que sea **nivel producción**.

---

## 0. Decisiones de arquitectura (léelas primero)

| # | Decisión | Por qué |
|---|----------|---------|
| D1 | **API NestJS + Supabase Postgres** (`backend/`). NestJS expone una API REST tipada con Swagger (`/api/docs`), Helmet, Throttler y DTOs; Postgres mantiene la lógica crítica (RLS, RPC, anti-doble-reserva). | Dupla de oro con Angular (módulos, servicios, guards, DI). Cada request crea un cliente Supabase con el JWT del usuario para **preservar RLS** sin exponer `service_role`. |
| D2 | **Multi-tenant por `negocio_id`** en todas las tablas + **FKs compuestas** `(negocio_id, id)` | Imposible que una cita apunte a un barbero de otro negocio, aunque haya un bug en el frontend. |
| D3 | **`profesionales`** en vez de `barberos` | El dominio queda genérico → el mismo código sirve para salones o veterinarias. En la UI se puede mostrar "Barbero". |
| D4 | **Membresías (`miembros_negocio`)** en vez de solo `owner_id` | En v1 solo entra el dueño, pero en v2 los barberos pueden tener login sin rediseñar nada. |
| D5 | **Anti-doble-reserva con `EXCLUDE USING gist`** | Garantía a nivel de BD: dos clientes simultáneos nunca obtienen el mismo hueco. Muy impresionante en entrevistas. |
| D6 | **Horarios como intervalos** (varias filas por día) en vez de `descanso_inicio/fin` | `9:00–12:00` + `13:00–18:00` modela el almuerzo naturalmente y simplifica el algoritmo de huecos. |
| D7 | **El cliente anónimo nunca toca tablas**: solo RPCs `SECURITY DEFINER` | Cero fuga de datos de otros clientes. |
| D8 | **Angular 19 + TypeScript estricto** en `frontend/` con standalone components, Signals, Tailwind CSS v4 y functional guards/interceptors. | Comparte lenguaje y patrones con NestJS en `backend/` y diversifica el portafolio frente a los proyectos en React. |
| D9 | Todas las fechas en **`timestamptz`** + `zona_horaria` por negocio (`America/Costa_Rica`) | Evita el clásico bug de horas corridas. |

---

## 1. Base de datos

### 1.1 Mapa de entidades

| Módulo | Entidad | Responsabilidad |
|--------|---------|-----------------|
| **Plataforma** | `perfiles` | Datos del usuario autenticado (1:1 con `auth.users`). |
| | `super_admins` | Quién eres tú (dueño de AgendaFlow). Sin políticas de escritura. |
| | `planes` | Catálogo de planes (Mensual, Anual) y precio. |
| **Tenant** | `negocios` | El inquilino: slug, marca, contacto y reglas de reserva. |
| | `miembros_negocio` | Qué usuario pertenece a qué negocio y con qué rol. |
| | `suscripciones` | Estado vigente de la suscripción del negocio (1:1). |
| | `pagos_suscripcion` | Historial de pagos manuales (SINPE/transferencia). |
| **Catálogo** | `servicios` | Nombre, duración fija, precio, buffer. Lo define el barbero. |
| | `profesionales` | Barberos / estilistas del negocio. |
| | `profesional_servicios` | Qué profesional ofrece qué servicio (N:M). |
| **Agenda** | `horarios_laborales` | Intervalos semanales de trabajo por profesional. |
| | `bloqueos` | Cierres puntuales (vacaciones, feriado, salida). |
| | `clientes` | Cliente final por negocio (sin cuenta), deduplicado por WhatsApp. |
| | `citas` | La reserva, con precio/duración congelados y token. |
| | `historial_citas` | Auditoría de cambios de estado. |

### 1.2 Diagrama Entidad-Relación

```mermaid
erDiagram
    AUTH_USERS ||--|| PERFILES : "tiene"
    AUTH_USERS ||--o| SUPER_ADMINS : "puede ser"
    AUTH_USERS ||--o{ MIEMBROS_NEGOCIO : "pertenece"
    NEGOCIOS ||--o{ MIEMBROS_NEGOCIO : "tiene"
    NEGOCIOS ||--|| SUSCRIPCIONES : "tiene"
    PLANES ||--o{ SUSCRIPCIONES : "define"
    SUSCRIPCIONES ||--o{ PAGOS_SUSCRIPCION : "registra"
    NEGOCIOS ||--o{ SERVICIOS : "ofrece"
    NEGOCIOS ||--o{ PROFESIONALES : "emplea"
    PROFESIONALES ||--o{ PROFESIONAL_SERVICIOS : "realiza"
    SERVICIOS ||--o{ PROFESIONAL_SERVICIOS : "es realizado"
    PROFESIONALES ||--o{ HORARIOS_LABORALES : "trabaja"
    NEGOCIOS ||--o{ BLOQUEOS : "cierra"
    PROFESIONALES ||--o{ BLOQUEOS : "se ausenta"
    NEGOCIOS ||--o{ CLIENTES : "atiende"
    CLIENTES ||--o{ CITAS : "reserva"
    PROFESIONALES ||--o{ CITAS : "atiende"
    SERVICIOS ||--o{ CITAS : "se agenda"
    NEGOCIOS ||--o{ CITAS : "contiene"
    CITAS ||--o{ HISTORIAL_CITAS : "audita"

    NEGOCIOS {
        uuid id PK
        text slug UK
        text nombre
        text zona_horaria
        int intervalo_slots_min
        int anticipacion_min_horas
        int ventana_reserva_dias
        bool activo
    }
    SUSCRIPCIONES {
        uuid id PK
        uuid negocio_id FK
        uuid plan_id FK
        estado_suscripcion estado
        timestamptz fecha_fin
    }
    SERVICIOS {
        uuid id PK
        uuid negocio_id FK
        text nombre
        int duracion_min
        int buffer_min
        numeric precio
        bool activo
    }
    PROFESIONALES {
        uuid id PK
        uuid negocio_id FK
        uuid user_id FK
        text nombre
        bool activo
    }
    HORARIOS_LABORALES {
        uuid id PK
        uuid profesional_id FK
        smallint dia_semana
        time hora_inicio
        time hora_fin
    }
    CITAS {
        uuid id PK
        uuid negocio_id FK
        uuid profesional_id FK
        uuid servicio_id FK
        uuid cliente_id FK
        timestamptz inicio_ts
        timestamptz fin_ts
        timestamptz ocupado_hasta
        numeric precio_congelado
        estado_cita estado
        text token_acceso UK
    }
```

### 1.3 Tipos ENUM

```sql
create type rol_miembro        as enum ('owner', 'admin', 'profesional');
create type estado_suscripcion as enum ('trial', 'activa', 'vencida', 'suspendida', 'cancelada');
create type estado_cita        as enum ('pendiente', 'confirmada', 'completada',
                                        'cancelada_cliente', 'cancelada_negocio', 'no_asistio');
create type origen_cita        as enum ('portal_publico', 'panel');
```

### 1.4 Definición de tablas

<details>
<summary><b>Plataforma</b>: perfiles, super_admins, planes</summary>

| Tabla | Columnas |
|-------|----------|
| `perfiles` | `id uuid PK → auth.users`, `nombre_completo text`, `telefono text`, `created_at` |
| `super_admins` | `user_id uuid PK → auth.users`, `created_at` |
| `planes` | `id uuid PK`, `codigo text UK` (`mensual`/`anual`), `nombre`, `precio numeric(10,2)`, `moneda char(3)` (CRC), `duracion_dias int`, `max_profesionales int`, `activo bool` |
</details>

<details open>
<summary><b>Tenant</b>: negocios, miembros_negocio, suscripciones, pagos_suscripcion</summary>

**`negocios`**
| Columna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| slug | text UK | `CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')` + lista de reservados (`admin`, `panel`, `api`…) |
| nombre, descripcion | text | |
| logo_url, portada_url | text | Supabase Storage |
| whatsapp, telefono, direccion, google_maps_url, instagram | text | |
| color_primario | text | `#RRGGBB` |
| moneda | char(3) | default `CRC` |
| zona_horaria | text | default `America/Costa_Rica` |
| intervalo_slots_min | int | Cada cuánto se ofrecen horas (15 → 9:00, 9:15…) |
| anticipacion_min_horas | int | No reservar con menos de X horas |
| ventana_reserva_dias | int | Hasta cuántos días al futuro (ej. 30) |
| cancelacion_limite_horas | int | Cliente puede cancelar hasta X horas antes |
| activo | bool | Interruptor manual del super-admin |
| created_at, updated_at | timestamptz | |

**`miembros_negocio`** — `id`, `negocio_id FK`, `user_id FK`, `rol rol_miembro`, `activo`, `UNIQUE(negocio_id, user_id)`

**`suscripciones`** — `id`, `negocio_id FK UNIQUE` (1:1), `plan_id FK`, `estado`, `fecha_inicio`, `fecha_fin`, `trial_hasta`, `notas`, `updated_at`

**`pagos_suscripcion`** — `id`, `suscripcion_id FK`, `monto`, `metodo` (`sinpe`/`transferencia`/`otro`), `referencia`, `periodo_desde`, `periodo_hasta`, `registrado_por FK → auth.users`, `created_at`
</details>

<details open>
<summary><b>Catálogo</b>: servicios, profesionales, profesional_servicios</summary>

**`servicios`** — `id`, `negocio_id`, `nombre`, `descripcion`, `duracion_min int CHECK (duracion_min BETWEEN 5 AND 480 AND duracion_min % 5 = 0)`, `buffer_min int default 0`, `precio numeric(10,2) CHECK (>= 0)`, `orden int`, `activo`, `UNIQUE(negocio_id, id)`

**`profesionales`** — `id`, `negocio_id`, `user_id uuid NULL` (login en v2), `nombre`, `foto_url`, `bio`, `orden`, `activo`, `UNIQUE(negocio_id, id)`

**`profesional_servicios`** — `negocio_id`, `profesional_id`, `servicio_id`, `PK(profesional_id, servicio_id)`
FKs compuestas: `(negocio_id, profesional_id) → profesionales(negocio_id, id)` y `(negocio_id, servicio_id) → servicios(negocio_id, id)`
</details>

<details open>
<summary><b>Agenda</b>: horarios_laborales, bloqueos, clientes, citas, historial_citas</summary>

**`horarios_laborales`** — `id`, `negocio_id`, `profesional_id`, `dia_semana smallint CHECK (0..6)`, `hora_inicio time`, `hora_fin time`, `CHECK (hora_fin > hora_inicio)`
> Ejemplo lunes con almuerzo: fila 1 `09:00–12:00`, fila 2 `13:00–18:00`.

**`bloqueos`** — `id`, `negocio_id`, `profesional_id NULL` (NULL = cierra todo el negocio), `inicio_ts`, `fin_ts`, `motivo`, `CHECK (fin_ts > inicio_ts)`

**`clientes`** — `id`, `negocio_id`, `nombre`, `whatsapp` (normalizado E.164 `+506…`), `email NULL`, `notas`, `total_citas int`, `created_at`, `UNIQUE(negocio_id, whatsapp)`

**`citas`**
| Columna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| negocio_id | uuid | |
| profesional_id, servicio_id, cliente_id | uuid | FKs compuestas con `negocio_id` |
| inicio_ts | timestamptz | |
| fin_ts | timestamptz | `inicio + duracion` (lo que ve el cliente) |
| ocupado_hasta | timestamptz | `fin + buffer` (lo que bloquea la agenda) |
| servicio_nombre_snapshot | text | |
| duracion_congelada, buffer_congelado | int | |
| precio_congelado | numeric(10,2) | |
| estado | estado_cita | default `confirmada` (configurable) |
| origen | origen_cita | |
| token_acceso | text UK | `encode(gen_random_bytes(24), 'base64url')` — no adivinable |
| notas_cliente, notas_internas | text | |
| cancelada_en, motivo_cancelacion | | |
| created_at, updated_at | timestamptz | |

```sql
-- 🔒 Garantía anti-doble-reserva (requiere extensión btree_gist)
alter table citas add constraint citas_sin_solapamiento
  exclude using gist (
    profesional_id with =,
    tstzrange(inicio_ts, ocupado_hasta, '[)') with &&
  ) where (estado in ('pendiente', 'confirmada'));
```

**`historial_citas`** — `id`, `cita_id`, `estado_anterior`, `estado_nuevo`, `cambiado_por uuid NULL` (NULL = cliente vía token), `created_at` — llenado por **trigger**.
</details>

### 1.5 Índices clave

```sql
create index on citas (negocio_id, inicio_ts);
create index on citas (profesional_id, inicio_ts) where estado in ('pendiente','confirmada');
create index on horarios_laborales (profesional_id, dia_semana);
create index on bloqueos (negocio_id, inicio_ts, fin_ts);
create index on miembros_negocio (user_id);
-- slug, token_acceso, (negocio_id, whatsapp) ya indexados por UNIQUE
```

### 1.6 Seguridad (RLS)

Funciones helper (`SECURITY DEFINER`, `STABLE`, en schema `private`):

- `private.es_super_admin()` → `exists(select 1 from super_admins where user_id = auth.uid())`
- `private.es_miembro(p_negocio uuid)` → el usuario pertenece activo al negocio
- `private.es_admin_negocio(p_negocio uuid)` → rol `owner` o `admin`
- `private.negocio_operativo(p_negocio uuid)` → `activo` y suscripción en `trial`/`activa` vigente

| Tabla | `anon` | Miembro del negocio | Super-admin |
|-------|--------|---------------------|-------------|
| `negocios` | ❌ (solo RPC) | SELECT; UPDATE si admin | ALL |
| `suscripciones`, `pagos_suscripcion` | ❌ | SELECT | ALL |
| `planes` | SELECT activos | SELECT | ALL |
| `servicios`, `profesionales`, `profesional_servicios`, `horarios_laborales`, `bloqueos` | ❌ | SELECT; INSERT/UPDATE/DELETE si admin **y** `negocio_operativo` | ALL |
| `clientes`, `citas` | ❌ (solo RPC) | SELECT/UPDATE; INSERT vía RPC | SELECT |
| `historial_citas` | ❌ | SELECT | SELECT |
| `super_admins` | ❌ | ❌ | SELECT |

> [!IMPORTANT]
> **Suscripción vencida** = las políticas de escritura fallan porque `negocio_operativo()` devuelve `false`. El panel queda en **solo lectura** y el portal público muestra "Reservas temporalmente no disponibles". Nunca se borran datos.

---

## 2. Backend (Supabase)

### 2.1 Capas

```mermaid
flowchart LR
    subgraph Cliente["Frontend React"]
        A["Portal público (anon)"]
        B["Panel negocio (auth)"]
        C["Super-admin (auth)"]
    end
    subgraph Supabase
        R1["RPC públicas<br/>SECURITY DEFINER"]
        R2["RPC panel"]
        R3["RPC super-admin"]
        PR["PostgREST + RLS"]
        DB[("Postgres<br/>tablas + constraints")]
        RT["Realtime"]
        ST["Storage"]
        CR["pg_cron"]
    end
    A --> R1 --> DB
    B --> PR --> DB
    B --> R2 --> DB
    C --> R3 --> DB
    DB --> RT --> B
    B --> ST
    CR --> DB
```

### 2.2 Catálogo de funciones (RPC)

**🌐 Públicas** (`grant execute to anon`)

| Función | Qué hace |
|---------|----------|
| `obtener_portal(p_slug)` | Valida negocio operativo; devuelve JSON con marca, servicios activos, profesionales activos y qué servicios hace cada uno. Si no operativo → `{ disponible: false }`. |
| `obtener_dias_disponibles(p_slug, p_servicio, p_profesional?, p_desde, p_hasta)` | Para pintar el calendario (días con al menos un hueco). |
| `obtener_horas_disponibles(p_slug, p_servicio, p_profesional?, p_fecha)` | Devuelve solo `hora_inicio[]`. Nunca expone citas ajenas. |
| `crear_cita_publica(p_slug, p_servicio, p_profesional?, p_inicio, p_nombre, p_whatsapp, p_notas?)` | Revalida, upsert de cliente, congela precio/duración, inserta. Si choca el `EXCLUDE` → error `HORARIO_NO_DISPONIBLE`. Devuelve `token_acceso`. |
| `obtener_cita_por_token(p_token)` | Resumen de la cita + datos del negocio. |
| `cancelar_cita_por_token(p_token, p_motivo?)` | Respeta `cancelacion_limite_horas`. |

**🔐 Panel** (`authenticated`, validan `es_miembro`)

| Función | Qué hace |
|---------|----------|
| `registrar_negocio(p_nombre, p_slug, ...)` | Onboarding **atómico**: crea negocio + miembro `owner` + suscripción `trial` 14 días + profesional inicial. |
| `verificar_slug(p_slug)` | Disponibilidad del slug en vivo. |
| `guardar_horario_semanal(p_profesional, p_intervalos jsonb)` | Reemplaza el horario completo en una transacción. |
| `crear_cita_manual(...)` | El barbero agenda a un cliente que llamó (mismo motor de validación). |
| `cambiar_estado_cita(p_cita, p_estado, p_motivo?)` | Máquina de estados válida (ej. no se completa una cancelada). |
| `resumen_panel(p_negocio, p_fecha)` | Citas del día, ingresos estimados, próximas citas. |

**👑 Super-admin** (validan `es_super_admin`)

`sa_listar_negocios(filtros)`, `sa_detalle_negocio(id)`, `sa_registrar_pago_y_renovar(negocio, plan, monto, referencia)`, `sa_cambiar_estado_suscripcion(negocio, estado)`, `sa_metricas()`

### 2.3 Algoritmo de horas disponibles

```mermaid
flowchart TD
    A["slug + servicio + profesional? + fecha"] --> B{"¿Negocio operativo?"}
    B -- No --> X["[]"]
    B -- Sí --> C["Cargar duracion + buffer del servicio"]
    C --> D["Profesionales candidatos<br/>(el elegido o todos los que hacen el servicio)"]
    D --> E["Intervalos laborales del día<br/>(dia_semana en zona horaria del negocio)"]
    E --> F["generate_series cada intervalo_slots_min<br/>donde inicio + duracion <= fin_intervalo"]
    F --> G["Quitar: pasado + anticipación mínima"]
    G --> H["Quitar: choques con citas activas<br/>tstzrange(inicio, inicio+dur+buffer) && ocupado"]
    H --> I["Quitar: choques con bloqueos"]
    I --> J["DISTINCT hora_inicio ordenado"]
```

- **"Cualquier profesional"**: `crear_cita_publica` asigna al profesional libre con menos citas ese día.
- **Anti-spam**: máx. 3 citas futuras activas por WhatsApp por negocio + validación de formato.

### 2.4 Triggers y automatizaciones

| Tipo | Nombre | Función |
|------|--------|---------|
| Trigger | `set_updated_at` | Mantiene `updated_at`. |
| Trigger | `on_auth_user_created` | Crea fila en `perfiles`. |
| Trigger | `auditar_estado_cita` | Inserta en `historial_citas`. |
| pg_cron (diario 00:05) | `marcar_suscripciones_vencidas()` | `activa/trial` con `fecha_fin < now()` → `vencida`. |
| pg_cron (diario 03:00) | `reset_demo()` | Restaura la barbería demo para el botón "Entrar como Demo". |

### 2.5 Storage

Bucket **`negocios-media`** (público para lectura), rutas `{negocio_id}/logo.webp`, `{negocio_id}/profesionales/{id}.webp`. Políticas: INSERT/UPDATE/DELETE solo si `es_admin_negocio((storage.foldername(name))[1]::uuid)`. Límite 2 MB, solo `image/*`.

### 2.6 Estructura de carpetas del backend

```text
supabase/
├── config.toml
├── migrations/
│   ├── 20261220000100_extensiones_y_enums.sql     # pgcrypto, btree_gist, pg_cron, enums
│   ├── 20261220000200_plataforma.sql              # perfiles, super_admins, planes
│   ├── 20261220000300_tenant.sql                  # negocios, miembros, suscripciones, pagos
│   ├── 20261220000400_catalogo.sql                # servicios, profesionales, profesional_servicios
│   ├── 20261220000500_agenda.sql                  # horarios, bloqueos, clientes, citas, historial
│   ├── 20261220000600_helpers_seguridad.sql       # schema private + es_miembro, etc.
│   ├── 20261220000700_rls_policies.sql
│   ├── 20261220000800_triggers.sql
│   ├── 20261220000900_rpc_publicas.sql
│   ├── 20261220001000_rpc_panel.sql
│   ├── 20261220001100_rpc_superadmin.sql
│   ├── 20261220001200_storage.sql
│   └── 20261220001300_cron_jobs.sql
├── seed.sql                                       # planes + "Barbería El Patrón" demo
├── tests/                                         # pgTAP: `supabase test db`
│   ├── 01_rls_aislamiento.test.sql                # negocio A no ve datos de B
│   ├── 02_horas_disponibles.test.sql
│   ├── 03_doble_reserva.test.sql
│   └── 04_suscripcion_vencida.test.sql
└── functions/                                     # Edge Functions (v2)
    └── enviar-recordatorio/                       # WhatsApp/Email 2h antes
```

> [!TIP]
> Los tests pgTAP de aislamiento RLS y doble reserva son oro para tu caso de estudio: prueban con código que la seguridad funciona.

---

## 3. Frontend (React + Vite + TypeScript + Tailwind)

### 3.1 Stack

| Necesidad | Librería |
|-----------|----------|
| Routing | React Router 7 |
| Estado servidor / caché | **TanStack Query** |
| Formularios + validación | React Hook Form + Zod |
| Fechas y zonas horarias | date-fns + date-fns-tz |
| UI | Tailwind v4 + componentes propios (o shadcn/ui) + lucide-react |
| Notificaciones | sonner |
| PWA | vite-plugin-pwa |
| Backend | @supabase/supabase-js + tipos generados |

### 3.2 Mapa de rutas

| Ruta | Acceso | Pantalla |
|------|--------|----------|
| `/` | público | Landing comercial + precios |
| `/login`, `/registro`, `/recuperar` | público | Auth de negocios |
| `/demo` | público | Login 1-clic como "Barbero Demo" |
| `/onboarding` | auth sin negocio | Wizard: nombre → slug → primer servicio → horario |
| `/b/:slug` | público | Portal del negocio (marca + servicios) |
| `/b/:slug/reservar` | público | Wizard 4 pasos: servicio → profesional → fecha/hora → datos |
| `/b/:slug/confirmada/:token` | público | Confirmación + agregar a calendario + WhatsApp |
| `/cita/:token` | público | Ver / cancelar cita |
| `/panel` | miembro | Agenda de hoy (realtime) |
| `/panel/agenda` | miembro | Vista día / semana por profesional |
| `/panel/citas/nueva` | miembro | Cita manual |
| `/panel/servicios` | admin | CRUD servicios |
| `/panel/profesionales` | admin | CRUD + servicios asignados |
| `/panel/horarios` | admin | Horario semanal + bloqueos |
| `/panel/clientes` | miembro | Lista + historial |
| `/panel/negocio` | admin | Perfil, marca, reglas de reserva, enlace para compartir |
| `/panel/suscripcion` | admin | Plan, vencimiento, instrucciones SINPE |
| `/superadmin` | super-admin | Métricas |
| `/superadmin/negocios/:id` | super-admin | Detalle, registrar pago, cambiar estado |

**Guards**: `RequireAuth` → `RequireNegocio` (si no tiene → `/onboarding`) → `SuscripcionGate` (modo solo lectura + banner) · `RequireSuperAdmin`

### 3.3 Estructura de carpetas (por features)

```text
web/
├── public/                     # íconos PWA, manifest
├── src/
│   ├── app/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── router.tsx          # todas las rutas + lazy loading
│   │   ├── providers.tsx       # QueryClient, AuthProvider, Toaster
│   │   └── guards/             # RequireAuth, RequireNegocio, SuscripcionGate, RequireSuperAdmin
│   ├── layouts/
│   │   ├── LandingLayout.tsx
│   │   ├── PortalLayout.tsx    # aplica color_primario del negocio (CSS vars)
│   │   ├── PanelLayout.tsx     # sidebar desktop + bottom-nav móvil
│   │   └── SuperAdminLayout.tsx
│   ├── features/
│   │   ├── auth/               # login, registro, demo, AuthProvider, useSession
│   │   ├── onboarding/
│   │   ├── portal/             # página pública del negocio
│   │   ├── reservas/           # wizard de reserva del cliente
│   │   │   ├── api/            # reservas.api.ts → rpc('obtener_horas_disponibles'...)
│   │   │   ├── hooks/          # useHorasDisponibles, useCrearCita
│   │   │   ├── components/     # PasoServicio, PasoProfesional, CalendarioDias, GridHoras, PasoDatos
│   │   │   ├── schemas/        # datosCliente.schema.ts (Zod)
│   │   │   └── pages/          # ReservarPage, ConfirmadaPage
│   │   ├── cita-token/         # ver/cancelar por token
│   │   ├── agenda/             # panel: hoy, día/semana, realtime, cambiar estado
│   │   ├── servicios/
│   │   ├── profesionales/
│   │   ├── horarios/           # editor semanal + bloqueos
│   │   ├── clientes/
│   │   ├── negocio/            # perfil, marca, uploads a Storage
│   │   ├── suscripcion/
│   │   ├── superadmin/
│   │   └── landing/
│   ├── shared/
│   │   ├── components/ui/      # Button, Input, Modal, Card, Badge, Skeleton, EmptyState
│   │   ├── hooks/              # useMediaQuery, useDebounce
│   │   ├── lib/
│   │   │   ├── supabase.ts     # createClient<Database>
│   │   │   ├── queryClient.ts
│   │   │   └── errors.ts       # mapea HORARIO_NO_DISPONIBLE → mensaje amigable
│   │   ├── utils/              # fechas.ts (zona horaria), moneda.ts (₡), telefono.ts
│   │   └── types/
│   │       └── database.types.ts   # generado: supabase gen types typescript
│   └── styles/index.css
├── .env.example                # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
├── vite.config.ts
└── tsconfig.json
```

Cada feature sigue el mismo patrón interno: `api/ → hooks/ → components/ → pages/` (+ `schemas/` si tiene formularios).

### 3.4 Flujo de datos

```mermaid
sequenceDiagram
    participant UI as GridHoras
    participant H as useHorasDisponibles
    participant API as reservas.api.ts
    participant SB as Supabase RPC
    UI->>H: servicio, profesional, fecha
    H->>API: queryKey [horas, slug, servicio, prof, fecha]
    API->>SB: rpc obtener_horas_disponibles
    SB-->>API: ["09:00","09:15",...]
    API-->>H: datos tipados
    H-->>UI: data / isLoading / error
    UI->>API: crear_cita_publica (useMutation)
    SB-->>UI: token o HORARIO_NO_DISPONIBLE
    Note over UI: si choca: toast + refetch de horas
```

**Realtime en el panel**: `supabase.channel('citas-' + negocioId).on('postgres_changes', { table: 'citas', filter: 'negocio_id=eq.' + negocioId }, …)` → `queryClient.invalidateQueries(['agenda'])`. RLS aplica también a Realtime.

---

## 4. Repositorio y despliegue

```text
agendaflow/
├── backend/             # NestJS API (Swagger /api/docs) + supabase/
│   ├── src/
│   └── supabase/        # migraciones, seed, tests pgTAP
├── frontend/            # Angular 19 + Signals + Tailwind CSS v4
├── docs/                # este documento, diagramas, capturas para el caso de estudio
└── README.md            # problema → solución → decisiones → demo → stack
```

- **Frontend**: Vercel o Netlify (con rewrite SPA para `/b/*`).
- **Backend**: Supabase Cloud; migraciones con `supabase db push`.
- **Entornos**: Supabase local (`supabase start`) para desarrollo → proyecto cloud para producción.

---

## 5. Orden de construcción sugerido

| Paso | Entregable |
|------|------------|
| 1 | Migraciones de tablas + enums + constraints + seed demo |
| 2 | Helpers + RLS + tests pgTAP de aislamiento |
| 3 | RPCs de disponibilidad y creación de cita + test de doble reserva |
| 4 | Frontend base: router, layouts, auth, `/demo` |
| 5 | Onboarding + panel CRUD (servicios, profesionales, horarios) |
| 6 | Portal público + wizard de reserva + `/cita/:token` |
| 7 | Agenda del panel con Realtime + PWA |
| 8 | Super-admin + cron de vencimientos + gate de suscripción |
| 9 | Despliegue + README + caso de estudio |

---

## ❓ Decisiones abiertas para ti

1. **¿Backend 100% Supabase (recomendado) o quieres además una API Express** como en tu Portafolio?
2. **¿TypeScript (recomendado) o JavaScript?**
3. **Estado inicial de las citas**: ¿`confirmada` automáticamente o `pendiente` hasta que el barbero la acepte? (Propongo configurable por negocio, default `confirmada`).
4. **Nombres de código**: BD en español (como tu documento) y carpetas técnicas en inglés (`components`, `hooks`). ¿Te parece bien?

---

## 6. Evolución v2 implementada (Fases 1–5)

| Fase | Nuevas capacidades y artefactos |
|---|---|
| **Fase 1** | Columnas `tier`, `ciclo`, `features jsonb` en `planes`; trigger atómico `validar_limite_profesionales`; acumulación de días al renovar anticipadamente (incluido `trial`); periodo de gracia de 48 h en suscripciones `activa`; comprobantes imprimibles. |
| **Fase 2** | Reprogramación por token (`reprogramar_cita_por_token`, máx. 3 cambios), reportes mensuales + CSV (`reporte_panel`), filtro de clientes inactivos (`>30 d`, `listar_clientes_panel`) con WhatsApp, póster QR imprimible y botón "Repetir esta cita". |
| **Fase 3** | Rol individual `profesional` con invitaciones (`invitaciones_miembro`) y RLS aislado a sus citas/bloqueos; cola de recordatorios 24 h / 2 h (`notificaciones_cita` + Resend/WA); lista de espera automática (`lista_espera`); reseñas verificadas (`resenas`). |
| **Fase 4** | Adelantos/señas por servicio vía ONVO Pay (`estado_cita = 'pendiente_pago'`, tabla `pagos_cita`, liberación cada 5 min con `pg_cron`); multi-sucursal (`crear_sucursal` + selector en sidebar); marca blanca (`ocultar_branding`). |
| **Fase 5** | Matriz comercial de 3 planes (6 filas mensual/anual), feature gating en BD/NestJS/Angular (`PLAN_NO_INCLUYE_FUNCION`), downgrade seguro (`verificar_cambio_plan` + bloqueo en checkout) y actualización de Landing, Suscripción y Super-Admin. |

### Matriz comercial final

| Plan | Mensual | Anual | Profesionales activos | Funciones clave |
| :--- | :---: | :---: | :---: | :--- |
| **Básico** | ₡7 900 | ₡79 000 | **Hasta 3** | Portal `/b/:slug`, QR, citas ilimitadas, reprogramar/cancelar por token, clientes |
| **Profesional** *(Más elegido)* | ₡14 900 | ₡149 000 | **Hasta 7** | + Login por profesional, recordatorios 24 h / 2 h, reportes CSV, lista de espera y reseñas verificadas |
| **Estudio Pro** | ₡24 900 | ₡249 000 | **Hasta 15** | + Adelantos/señas ONVO Pay, multi-sucursal y marca blanca |
