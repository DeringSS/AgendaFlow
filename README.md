# 🗓️ AgendaFlow

SaaS multi-tenant de citas por suscripción para barberías, salones de belleza, estudios de uñas y consultorios. Cada negocio obtiene su propio portal aislado por enlace (`/b/<slug>`), gestiona servicios con duración fija y precio definidos por el profesional, y sus clientes agendan sin crear cuenta.

> Arquitectura completa documentada en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Stack Técnico

- **Frontend (`frontend/`):** Angular 19 (standalone components, Signals, Reactive Forms, lazy loading, functional guards e interceptor HTTP) + Tailwind CSS v4.
- **Backend (`backend/`):** NestJS 11 + TypeScript + Swagger (`/api/docs`) + Helmet + Throttler + `class-validator` + `@supabase/supabase-js` (cliente por request preservando RLS).
- **Base de datos y servicios (`backend/supabase/`):** PostgreSQL 17, Row Level Security (RLS), funciones RPC (`SECURITY DEFINER` / `INVOKER`), Auth, Storage, Realtime, `pg_cron` y `btree_gist` (anti-doble-reserva a nivel de BD).
- **Pruebas de BD:** pgTAP (`49/49` tests pasando).

## Estructura del Repositorio

```text
AgendaFlow/
├── backend/
│   ├── src/
│   │   ├── config/          # SupabaseService (anon + user client por request)
│   │   ├── common/          # Guards, decorators, exception filter, database.types.ts
│   │   ├── modules/         # health, auth, planes, portal, citas-publicas, onboarding, panel, superadmin
│   │   ├── app.module.ts
│   │   └── main.ts          # Swagger (/api/docs), Helmet, CORS, ValidationPipe
│   └── supabase/            # Migraciones, seed.sql y pruebas pgTAP
├── frontend/
│   └── src/
│       └── app/
│           ├── core/        # config, models, services, guards, interceptor
│           ├── shared/      # utils y componentes reutilizables
│           ├── layouts/     # Landing, Portal, Panel y SuperAdmin
│           └── features/    # landing, auth, portal, panel, onboarding, superadmin
└── docs/                    # Arquitectura y diagramas
```

## Cómo Correr en Local

### 1. Base de datos local (Supabase)

Requiere Docker Desktop y Node.js 20+.

```bash
npx supabase --workdir backend start
npx supabase --workdir backend test db
```

### 2. Backend (`backend/` — NestJS + Swagger)

```bash
cd backend
cp .env.example .env         # Completa con URL y ANON_KEY de `supabase status`
npm install
npm run start:dev
```

- **API REST:** `http://localhost:3000/api`
- **Swagger Docs:** `http://localhost:3000/api/docs`

### 3. Frontend (`frontend/` — Angular)

```bash
cd frontend
npm install
npm start
```

- **App Web:** `http://localhost:4200`

## Credenciales Demo Locales

| Rol | Email | Contraseña |
|-----|-------|------------|
| Barbero Demo (Barbería El Patrón) | `demo@agendaflow.app` | `Demo1234!` |
| Super-Admin | `admin@agendaflow.app` | `Admin1234!` |

- **Portal público demo:** `/b/barberia-el-patron`
- **Acceso rápido 1 clic:** `/demo`
- **Supabase Studio local:** `http://127.0.0.1:54323`
