# 🗓️ AgendaFlow

SaaS multi-tenant de citas por suscripción para barberías, salones de belleza, estudios de uñas y consultorios. Cada negocio obtiene su propio portal aislado por enlace (`/b/<slug>`), gestiona servicios con duración fija y precio definidos por el profesional, y sus clientes agendan sin crear cuenta.

> Arquitectura completa documentada en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Stack Técnico

- **Backend (Supabase):** PostgreSQL 17, Row Level Security (RLS), funciones RPC (`SECURITY DEFINER` / `INVOKER`), Auth, Storage, Realtime, `pg_cron` y `btree_gist` (anti-doble-reserva a nivel de BD).
- **Frontend (`web/`):** React 19, Vite, TypeScript, Tailwind CSS v4, TanStack Query, React Router 7, React Hook Form + Zod, `date-fns` / `date-fns-tz`, `sonner` y `vite-plugin-pwa`.
- **Pruebas de BD:** pgTAP (`supabase test db`).

## Decisiones Clave de Arquitectura

- **Multi-tenant estricto por `negocio_id`** con claves foráneas compuestas `(negocio_id, id)` para impedir mezclar datos entre negocios.
- **Anti-doble-reserva atómica** mediante `EXCLUDE USING gist` en `citas` (dos reservas simultáneas para el mismo profesional y rango nunca pueden solaparse).
- **Horarios como intervalos** (varias filas por día modelan almuerzos y descansos).
- **Seguridad del flujo público:** el cliente anónimo no toca tablas; consume únicamente RPCs públicas que validan suscripción activa y nunca exponen datos de otros clientes.
- **Suscripción vencida en solo lectura:** bloquea nuevas reservas y modificaciones sin borrar los datos del negocio.

## Estructura del Repositorio

```text
AgendaFlow/
├── docs/              # Arquitectura y diagramas
├── supabase/          # Migraciones, seed local y pruebas pgTAP
│   ├── migrations/
│   ├── seed.sql
│   └── tests/
└── web/               # Aplicación React + Vite + TypeScript (PWA)
```

## Cómo Correr en Local

### 1. Base de datos y servicios Supabase

Requiere Docker Desktop y Node.js 20+.

```bash
npx supabase start
npx supabase test db
```

### 2. Frontend (`web/`)

```bash
cd web
cp .env.example .env.local   # Completa con URL y ANON_KEY de `supabase status`
npm install
npm run dev
```

## Credenciales Demo Locales

| Rol | Email | Contraseña |
|-----|-------|------------|
| Barbero Demo (Barbería El Patrón) | `demo@agendaflow.app` | `Demo1234!` |
| Super-Admin | `admin@agendaflow.app` | `Admin1234!` |

- **Portal público demo:** `/b/barberia-el-patron`
- **Acceso rápido 1 clic:** `/demo`
- **Supabase Studio local:** `http://127.0.0.1:54323`
