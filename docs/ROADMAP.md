# Roadmap de Evolución — AgendaFlow

Plan de 5 fases para endurecer facturación, ampliar la utilidad diaria, automatizar recordatorios/roles y lanzar la matriz comercial de 3 planes.

## Resumen de fases

| Fase | Estado | Enfoque principal |
| :--- | :---: | :--- |
| **Fase 1** | Completada | Endurecer pagos, cupos (`max_profesionales`), acumulación de días, periodo de gracia 48 h y comprobantes |
| **Fase 2** | Completada | Reprogramar citas por token, reportes mensuales + CSV, clientes inactivos (>30 d), póster imprimible con QR |
| **Fase 3** | Completada | Login por profesional (`rol = profesional`), recordatorios automáticos (24 h / 2 h), lista de espera y reseñas verificadas |
| **Fase 4** | Completada | Cobro de adelantos/señas (ONVO Pay), multi-sucursal y marca blanca |
| **Fase 5** | Completada | Matriz comercial de 3 planes (6 registros mensual/anual), gating por features, downgrade seguro y actualización de Landing/Suscripción/Super-Admin |

---

## Fase 1 — Endurecer pagos, cupos y renovaciones
- [x] Columnas `tier`, `ciclo` y `features jsonb` en `public.planes` + helpers `private.negocio_max_profesionales` y `private.negocio_tiene_feature`.
- [x] Trigger atómico `private.validar_limite_profesionales` (`INSERT` / `UPDATE activo`) + índice parcial `profesionales_negocio_activos_idx`.
- [x] Acumulación de días restantes al renovar anticipadamente en `billing_procesar_pago_webhook` y `sa_registrar_pago_y_renovar` (incluido `trial`).
- [x] Periodo de gracia de 48 h para suscripciones `activa` en `private.negocio_operativo` y `private.marcar_suscripciones_vencidas`.
- [x] Tests pgTAP (`04_suscripcion_vencida.test.sql` ajustado + `05_fase1_cupos_renovacion_gracia.test.sql`).
- [x] Backend NestJS: error `LIMITE_PROFESIONALES_ALCANZADO` (`409`), `plan`, `enPeriodoGracia`, `horasGraciaRestantes` y `uso` en `/auth/me`.
- [x] Frontend Angular: banners preventivos / gracia en `PanelLayoutComponent`, medidor de cupo en `ProfesionalesPage`, ahorro anual + nota de acumulación + comprobante imprimible en `SuscripcionPage`.

## Fase 2 — Utilidad diaria (Clientes + Reportes + Retención)
- [x] RPC pública `reprogramar_cita_por_token` + UI de reprogramación en `/cita/:token`.
- [x] RPC `reporte_panel(negocio, desde, hasta)` + vista `/panel/reportes` con exportación CSV.
- [x] Filtro de clientes inactivos (`> 30 días`) con enlace WhatsApp prellenado en `/panel/clientes`.
- [x] Póster imprimible con marca + QR sobre el generador actual de `/panel/negocio`.
- [x] Reserva rápida ("Repetir esta cita") con preselección de servicio y profesional.

## Fase 3 — Equipo real y automatizaciones anti no-show
- [x] Invitaciones por token (`invitaciones_miembro`) y login con `rol = 'profesional'` restringido a su agenda.
- [x] Recordatorios automáticos 24 h / 2 h antes (`notificaciones_cita` + Email + plantillas WhatsApp).
- [x] Lista de espera automática (`lista_espera`) disparada al liberarse un espacio.
- [x] Reseñas verificadas post-cita (`resenas`) visibles en `/b/:slug`.

## Fase 4 — Monetización avanzada (Estudio Pro)
- [x] Adelantos/señas por servicio vía ONVO Pay (`pagos_cita` + reserva temporal `pendiente_pago` con liberación por `pg_cron`).
- [x] Soporte multi-sucursal para `owner` con selector de sucursal en `PanelLayoutComponent`.
- [x] Marca blanca (`ocultar_branding` en `PortalLayoutComponent`).

## Fase 5 — Matriz final de 3 planes

| Característica | **Básico** (~₡7 900/mes · ₡79 000/año) | **Profesional** *(Más elegido)* (~₡14 900/mes · ₡149 000/año) | **Estudio Pro** (~₡24 900/mes · ₡249 000/año) |
| :--- | :---: | :---: | :---: |
| **Profesionales activos** | **Hasta 3** | **Hasta 7** | **Hasta 15** |
| Portal `/b/:slug`, citas ilimitadas, QR y anti-doble-reserva | ✓ | ✓ | ✓ |
| Ver, cancelar y reprogramar desde `/cita/:token` | ✓ | ✓ | ✓ |
| Directorio de clientes y resumen del día | ✓ | ✓ | ✓ |
| Login individual por profesional (`rol = profesional`) | — | ✓ | ✓ |
| Recordatorios automáticos (Email + plantillas WA) | — | ✓ | ✓ *(+ WA API)* |
| Reportes mensuales, comisiones, inactivos y CSV | — | ✓ | ✓ |
| Lista de espera y reseñas verificadas | — | ✓ | ✓ |
| Cobro de adelantos / señas en citas (ONVO Pay) | — | — | ✓ |
| Multi-sucursal y marca blanca | — | — | ✓ |
