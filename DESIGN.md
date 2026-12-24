# DESIGN.md — AgendaFlow (06. Ruby Red · Editorial Claro)

Sistema visual unificado para **AgendaFlow** (DSAF), construido alrededor de la paleta **06. Ruby Red** sobre superficies cálidas marfil mate y anclas profundas en `#5B0A14`.

> **Principio rector:** Las superficies públicas (*Persuade*) combinan calidez editorial (`Fraunces` + `#FAF7F6` + bloques `#5B0A14`) con el calendario 3D re-coloreado. Las vistas operativas (*Operate*: Portal, Onboarding, Panel y SuperAdmin) son sobrias, planas y de lectura inmediata: sin grilla de fondo, sin `backdrop-blur`, sin halos luminosos y sin movimiento decorativo.

---

## 1. Paleta cromática (06. Ruby Red + neutros cálidos)

| Rol | Token CSS | Hex | Uso |
| :--- | :--- | :---: | :--- |
| Canvas principal | `--af-bg` | `#FAF7F6` | Fondo base de página |
| Superficie primaria | `--af-surface` | `#FFFFFF` | Tarjetas, sidebar, headers operativos, modales |
| Superficie sutil | `--af-surface-subtle` | `#F4EEED` | Encuadre 3D, encabezados de tabla, hover suave |
| Borde | `--af-border` | `#E6DBDA` | Divisores y marcos `1px` |
| Borde fuerte | `--af-border-strong` | `#CEBDBC` | Inputs, botones secundarios |
| Tinta primaria | `--af-ink` | `#1B1113` | Titulares y lectura principal |
| Tinta secundaria | `--af-ink-secondary` | `#524245` | Párrafos y descripciones |
| Tinta atenuada | `--af-ink-muted` | `#6E5B5F` | Metadatos, placeholders, etiquetas |
| Rubí profundo | `--ruby-deep` | `#5B0A14` | Footer sólido, banner CTA final, badges destacados |
| Rubí carmesí | `--ruby-crimson` | `#8F0417` | Hover de CTA primario, enlaces, precios, énfasis |
| Rubí primario | `--ruby-primary` | `#E11D3A` | Acción principal, indicador activo, foco visible |
| Rubí brillante | `--ruby-bright` | `#FF4757` | Detalles puntuales en 3D y acento sobre `#5B0A14` |
| Rubí rosa | `--ruby-rose` | `#FFA3AE` | Bordes de estados/chips rubí suaves, links sobre `#5B0A14` |
| Rubí suave | `--ruby-blush` | `#FFE8EB` | Fondo de badges, selección y estado activo en sidebar |
| Éxito | `--af-success-*` | `#0F6B4B` / `#EAF6F1` / `#B6DFD0` | Confirmaciones, citas completadas, estado activo |
| Advertencia | `--af-warning-*` | `#92400E` / `#FEF6E7` / `#F2D39C` | Pendientes, suscripción inactiva, avisos |
| Peligro | `--af-danger-*` | `#8F0417` / `#FFE8EB` / `#FFA3AE` | Errores, cancelaciones, acciones destructivas |

> **Regla:** No usar `cyan-*`, `indigo-*`, `#06080F`, `#080C17`, `#0D1220`, `#22d3ee`, `af-grid-bg`, `af-shimmer-line`, `af-float-slow`, `.af-text-gradient` ni `backdrop-blur`. En el portal público `/b/:slug` se respeta el `color_primario` configurado por cada negocio (fallback `#5B0A14`).

---

## 2. Tipografía

| Rol | Familia | Uso |
| :--- | :--- | :--- |
| Editorial (`.font-editorial`) | **Fraunces** (`600, 700`) | Titulares principales (`h1`) de Landing y CTA final |
| UI / Display (`--font-sans` / `--font-display`) | **Plus Jakarta Sans** (`400–800`) | Navegación, párrafos, formularios, botones, panel y tablas |
| Datos (`--font-mono`) | **JetBrains Mono** (`400, 500, 600`) | **Solo** precios, horas, duraciones, fechas ISO y slugs (`tabular-nums`) |

- `h1, h2` con `text-wrap: balance`; `p` con `text-wrap: pretty`.
- Contraste objetivo: **WCAG 2.2 AA (`>= 4.5:1`)** en todos los textos, botones y estados deshabilitados.

---

## 3. Movimiento y accesibilidad

- **Curva estándar:** `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`.
- **Micro-interacciones:** `:active { transform: scale(0.97) }`, hover condicionado a `@media (hover: hover) and (pointer: fine)`, foco visible `2px solid var(--ruby-primary)`.
- **ScrollReveal:** `revealOnce = true`, `300ms`, desplazamiento corto (`14px`); desactivado bajo `prefers-reduced-motion: reduce`.
- **Three.js (`ChronoOrbital3dComponent`):** pausado fuera de viewport mediante `IntersectionObserver` y frame estático único bajo `prefers-reduced-motion: reduce`.
- **Toasts:** `role="status" aria-live="polite"`.
- **Formularios:** todos los campos con `<label for>` / `id` y `autocomplete` apropiado.
