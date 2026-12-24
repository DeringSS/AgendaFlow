# DESIGN.md — AgendaFlow (Taste `Afterimage` · 06. Ruby Red)

Sistema visual unificado para **AgendaFlow** (DSAF), estructurado bajo la dirección **`design-taste-frontend` v2.6.0 (`Afterimage`)** sobre la paleta **06. Ruby Red** y tipografía local OFL **`Public Sans`**.

> **Principio rector:** La apertura de Landing combina un contraste directo **antes/después** alineado a la costura **3:5** (mensajes manuales sobre `#5B0A14` ↔ simulador interactivo en vivo sobre `#FFFFFF`), seguido por la escena 3D orbital y listas editoriales hairline sin cajas ni adornos genéricos. Las vistas operativas (`/b/:slug`, `/onboarding`, `/panel/*`, `/superadmin/*`) heredan la misma paleta, tipografía y controles sobrios.

---

## 1. Paleta cromática (06. Ruby Red + neutros cálidos)

| Rol | Token CSS | Hex | Uso |
| :--- | :--- | :---: | :--- |
| Canvas principal | `--af-bg` | `#FAF7F6` | Fondo base de página |
| Superficie primaria | `--af-surface` | `#FFFFFF` | Tarjetas, sidebar, simulador, modales |
| Superficie sutil | `--af-surface-subtle` | `#F4EEED` | Encuadre 3D, encabezados de tabla, hover suave |
| Borde | `--af-border` | `#E6DBDA` | Divisores y marcos `1px` |
| Borde fuerte | `--af-border-strong` | `#CEBDBC` | Costura 3:5, inputs, botones secundarios |
| Tinta primaria | `--af-ink` | `#1B1113` | Titulares y lectura principal |
| Tinta secundaria | `--af-ink-secondary` | `#524245` | Párrafos y descripciones |
| Tinta atenuada | `--af-ink-muted` | `#6E5B5F` | Metadatos, placeholders, etiquetas |
| Rubí profundo | `--ruby-deep` | `#5B0A14` | Footer sólido, panel *Antes*, CTA final, banda anual |
| Rubí carmesí | `--ruby-crimson` | `#8F0417` | Fondo base de `.ts-button` y `.af-btn-primary` (AAA con blanco), precios y énfasis |
| Rubí primario | `--ruby-primary` | `#E11D3A` | Indicador activo, foco visible, barra de progreso |
| Rubí brillante | `--ruby-bright` | `#FF4757` | Detalles puntuales en 3D |
| Rubí rosa | `--ruby-rose` | `#FFA3AE` | Bordes de alertas rubí, links sobre `#5B0A14` |
| Rubí suave | `--ruby-blush` | `#FFE8EB` | Fondo de selección, confirmación viva, estado activo en sidebar |
| Éxito | `--af-success-*` | `#0F6B4B` / `#EAF6F1` / `#B6DFD0` | Confirmaciones, estado abierto/completado |
| Advertencia | `--af-warning-*` | `#92400E` / `#FEF6E7` / `#F2D39C` | Pendientes, suscripción inactiva |
| Peligro | `--af-danger-*` | `#8F0417` / `#FFE8EB` / `#FFA3AE` | Errores, cancelaciones, acciones destructivas |

> **Regla:** No usar `cyan-*`, `indigo-*`, `#06080F`, `af-grid-bg`, `backdrop-blur`, ni clichés de SaaS (eyebrows uppercase, tríos de cards con estrellas, badges flotantes o cajas numeradas `01/02/03`). En el portal público `/b/:slug` se respeta el `color_primario` configurado por cada negocio (fallback `#5B0A14`).

---

## 2. Tipografía (local OFL + monoespaciada de datos)

| Rol | Familia | Origen | Uso |
| :--- | :--- | :--- | :--- |
| Display (`.ts-title`, `--font-display`) | **Public Sans** (`630`, `-0.024em`) | Local `/fonts/public-sans/latin.woff2` (`OFL.txt`) | Titulares principales (`h1`, `h2`) y encabezados clave |
| UI / Cuerpo (`--font-sans`) | **Public Sans** (`400–700`) | Local `/fonts/public-sans/latin.woff2` (`OFL.txt`) | Navegación (`15px`), párrafos, formularios, botones, panel y tablas |
| Datos (`--font-mono`) | **JetBrains Mono** (`400, 500, 600`) | Google Fonts | **Solo** precios, horas, duraciones, fechas ISO y `/b/:slug` (`tabular-nums`) |

- `h1, h2` con `text-wrap: balance`; `p` con `text-wrap: pretty`.
- Contraste **WCAG 2.2 AA/AAA (`>= 4.5:1`)** en todos los textos, botones y estados.

---

## 3. Botón táctil, movimiento y accesibilidad

- **Botón `Afterimage` (`.ts-button` / `.ts-button--on-dark`):** bisel sutil en `::before` calibrado a `#8F0417` (hover `#5B0A14`, `translateY(-1px)`) sobre fondo claro y blanco (hover `#FFE8EB`) sobre `#5B0A14`. Respeta `prefers-reduced-motion: reduce`, `forced-colors: active` y `print`.
- **Curva estándar:** `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`.
- **Three.js (`ChronoOrbital3dComponent`):** pausado fuera de viewport mediante `IntersectionObserver` y frame estático único bajo `prefers-reduced-motion: reduce`.
- **Accesibilidad:** `aria-pressed` en selector de negocios/horarios, `aria-expanded` en FAQ y menú móvil, foco visible `2px solid var(--ruby-primary)` y labels explícitos en todos los formularios.
