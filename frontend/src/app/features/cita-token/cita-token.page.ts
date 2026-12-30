import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PortalApiService } from '../../core/services/portal-api.service';
import { PortalBrandingService } from '../../core/services/portal-branding.service';
import { ToastService } from '../../core/services/toast.service';
import type { CitaToken } from '../../core/models/api.models';
import {
  formatDuracion,
  formatFechaDiaCalendario,
  formatFechaLargaLocal,
  formatHoraLocal,
  formatPrecio,
  getApiErrorMessage,
  hoyEnZona,
  sumarDiasYyyyMmDd,
} from '../../shared/utils/format.util';
import {
  buildGoogleCalendarUrl,
  buildWhatsappUrl,
  downloadIcsFile,
} from '../../shared/utils/calendar.util';
import { AfIconComponent } from '../../shared/components/af-icon.component';
import { DepositPaymentCardComponent } from '../../shared/components/deposit-payment-card.component';

@Component({
  selector: 'app-cita-token-page',
  standalone: true,
  imports: [FormsModule, RouterLink, AfIconComponent, DepositPaymentCardComponent],
  template: `
    @if (loading()) {
      <div class="py-16 text-center text-sm font-medium text-[#6E5B5F]">Buscando tu cita...</div>
    } @else if (!cita()) {
      <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-12 text-center">
        <h1 class="font-editorial text-2xl font-bold text-[#1B1113]">Cita no encontrada</h1>
        <p class="mt-1.5 text-sm text-[#524245]">
          Revisá que el enlace esté completo o comunicate directamente con el negocio.
        </p>
      </div>
    } @else {
      @let c = cita()!;
      <div class="space-y-5">
        <div
          class="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-6 py-5 text-white"
          [style.backgroundColor]="c.negocio.color_primario || '#5B0A14'"
        >
          <div>
            <p class="text-xs font-medium text-white/85">{{ c.negocio.nombre }}</p>
            <h1 class="text-xl font-bold">Detalle de tu cita</h1>
          </div>
          <span
            class="rounded-full px-3 py-1 text-xs font-semibold"
            [class]="estadoBadgeClass(c.estado)"
          >
            {{ estadoLabel(c.estado) }}
          </span>
        </div>

        @if (c.estado === 'pendiente_pago') {
          <app-deposit-payment-card
            [token]="token()"
            [cita]="c"
            (paid)="cita.set($event)"
          />
        } @else if ((c.adelanto_pagado ?? 0) > 0) {
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#B6DFD0] bg-[#EAF6F1] px-5 py-3 text-sm text-[#0F6B4B]">
            <span class="font-bold">Adelanto pagado: <span class="font-mono">{{ formatPrecio(c.adelanto_pagado!, c.negocio.moneda) }}</span></span>
            <span class="font-mono text-xs">
              Saldo en el local: {{ formatPrecio(saldoRestante(c), c.negocio.moneda) }}
            </span>
          </div>
        }

        <div class="af-card space-y-4 rounded-2xl p-6">
          <div class="flex items-start justify-between gap-4 border-b border-[var(--af-border)] pb-3">
            <div>
              <p class="text-xs text-[#6E5B5F]">Servicio</p>
              <p class="text-lg font-bold text-[#1B1113]">{{ c.servicio }}</p>
            </div>
            <p class="font-mono text-lg font-semibold text-[#1C242B]">
              {{ formatPrecio(c.precio, c.negocio.moneda) }}
            </p>
          </div>

          <div class="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <p class="text-xs text-[#6E5B5F]">Fecha</p>
              <p class="font-semibold capitalize text-[#1B1113]">
                {{ formatFechaLargaLocal(c.inicio, c.negocio.zona_horaria) }}
              </p>
            </div>
            <div>
              <p class="text-xs text-[#6E5B5F]">Horario</p>
              <p class="font-mono font-semibold text-[#1B1113]">
                {{ formatHoraLocal(c.inicio, c.negocio.zona_horaria) }} –
                {{ formatHoraLocal(c.fin, c.negocio.zona_horaria) }}
                <span class="text-[#6E5B5F]">({{ formatDuracion(c.duracion_min) }})</span>
              </p>
            </div>
            <div>
              <p class="text-xs text-[#6E5B5F]">Profesional</p>
              <p class="font-semibold text-[#1B1113]">{{ c.profesional }}</p>
            </div>
            <div>
              <p class="text-xs text-[#6E5B5F]">Cliente</p>
              <p class="font-semibold text-[#1B1113]">{{ c.cliente_nombre }}</p>
            </div>
          </div>

          @if (c.negocio.direccion) {
            <div class="border-t border-[var(--af-border)] pt-3 text-sm">
              <p class="text-xs text-[#6E5B5F]">Dirección</p>
              <p class="font-medium text-[#1B1113]">{{ c.negocio.direccion }}</p>
              @if (c.negocio.google_maps_url) {
                <a
                  [href]="c.negocio.google_maps_url"
                  target="_blank"
                  rel="noreferrer"
                  class="mt-1 inline-block text-xs font-semibold text-[#334155] underline-offset-4 hover:text-[#1C242B] hover:underline"
                >
                  Abrir en Google Maps ↗
                </a>
              }
            </div>
          }
        </div>

        @if (esActiva()) {
          <div class="grid gap-2.5 sm:grid-cols-2">
            <a
              [href]="googleCalendarUrl()"
              target="_blank"
              rel="noreferrer"
              class="af-btn-secondary inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <app-icon name="calendar" sizeClass="h-4 w-4 text-[#475569]" />
              Google Calendar
            </a>
            <button
              type="button"
              (click)="descargarIcs()"
              class="af-btn-secondary inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <app-icon name="download" sizeClass="h-4 w-4 text-[#475569]" />
              Descargar .ics
            </button>
          </div>
        }

        <!-- Reprogramación en línea -->
        @if (c.puede_reprogramar && c.servicio_id) {
          <div class="af-card rounded-2xl p-5">
            @if (!showRescheduleForm()) {
              <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p class="text-sm font-bold text-[#1B1113]">¿Necesitás cambiar el día o la hora?</p>
                  <p class="text-xs text-[#524245]">
                    Podés reprogramar hasta {{ c.negocio.cancelacion_limite_horas }} horas antes
                    ({{ 3 - (c.reprogramaciones_count ?? 0) }}
                    {{ 3 - (c.reprogramaciones_count ?? 0) === 1 ? 'cambio disponible' : 'cambios disponibles' }}).
                  </p>
                </div>
                <button
                  type="button"
                  (click)="abrirReprogramar()"
                  class="af-btn-secondary h-9 shrink-0 rounded-lg px-4 text-xs font-semibold"
                >
                  Reprogramar cita
                </button>
              </div>
            } @else {
              <div class="space-y-4">
                <div class="flex items-center justify-between gap-2">
                  <p class="text-sm font-bold text-[#1B1113]">Elegí una nueva fecha y hora</p>
                  <button
                    type="button"
                    (click)="showRescheduleForm.set(false)"
                    class="text-xs font-semibold text-[#6E5B5F] hover:text-[#1B1113]"
                  >
                    Cerrar
                  </button>
                </div>

                @if (loadingDias()) {
                  <p class="text-xs text-[#6E5B5F]">Buscando días disponibles...</p>
                } @else if (diasDisponibles().length === 0) {
                  <p class="rounded-xl border border-[#F2D39C] bg-[#FEF6E7] p-3 text-xs text-[#92400E]">
                    No hay días con espacios libres en la ventana de reserva.
                  </p>
                } @else {
                  <div class="space-y-2">
                    <p class="text-[11px] font-semibold uppercase tracking-wider text-[#6E5B5F]">Fecha</p>
                    <div class="flex flex-wrap gap-2">
                      @for (dia of diasDisponibles(); track dia) {
                        @let d = formatFechaDiaCalendario(dia);
                        <button
                          type="button"
                          (click)="elegirDia(dia)"
                          class="rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition-colors"
                          [class]="
                            nuevaFecha() === dia
                              ? 'border-[#E11D3A] bg-[#FFE8EB] text-[#8F0417]'
                              : 'border-[var(--af-border-strong)] bg-white text-[#524245] hover:border-[#8F0417]'
                          "
                        >
                          {{ d.diaSemana }} {{ d.diaNum }} {{ d.mes }}
                        </button>
                      }
                    </div>
                  </div>
                }

                @if (nuevaFecha()) {
                  <div class="space-y-2">
                    <p class="text-[11px] font-semibold uppercase tracking-wider text-[#6E5B5F]">Hora</p>
                    @if (loadingHoras()) {
                      <p class="text-xs text-[#6E5B5F]">Cargando horarios libres...</p>
                    } @else if (horasDisponibles().length === 0) {
                      <p class="text-xs text-[#6E5B5F]">No quedan horas libres para ese día.</p>
                    } @else {
                      <div class="grid grid-cols-3 gap-2 sm:grid-cols-4">
                        @for (hora of horasDisponibles(); track hora) {
                          <button
                            type="button"
                            (click)="nuevaHora.set(hora)"
                            class="rounded-lg border px-2 py-2 font-mono text-xs font-semibold transition-colors"
                            [class]="
                              nuevaHora() === hora
                                ? 'border-[#E11D3A] bg-[#E11D3A] text-white'
                                : 'border-[var(--af-border-strong)] bg-[#FAF7F6] text-[#1B1113] hover:border-[#8F0417]'
                            "
                          >
                            {{ formatHoraLocal(hora, c.negocio.zona_horaria) }}
                          </button>
                        }
                      </div>
                    }
                  </div>
                }

                <div class="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    (click)="showRescheduleForm.set(false)"
                    class="af-btn-secondary h-9 rounded-lg px-4 text-xs font-semibold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    [disabled]="!nuevaHora() || rescheduling()"
                    (click)="confirmarReprogramacion()"
                    class="af-btn-primary h-9 rounded-lg px-4 text-xs disabled:opacity-50"
                  >
                    {{ rescheduling() ? 'Reprogramando...' : 'Confirmar nuevo horario' }}
                  </button>
                </div>
              </div>
            }
          </div>
        }

        <!-- Cancelación -->
        @if (c.puede_cancelar) {
          <div class="af-card rounded-2xl p-5">
            @if (!showCancelForm()) {
              <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p class="text-sm font-bold text-[#1B1113]">¿No podés asistir?</p>
                  <p class="text-xs text-[#524245]">
                    Podés cancelar hasta {{ c.negocio.cancelacion_limite_horas }} horas antes.
                  </p>
                </div>
                <button
                  type="button"
                  (click)="showCancelForm.set(true)"
                  class="af-btn-danger h-9 rounded-lg px-4 text-xs"
                >
                  Cancelar cita
                </button>
              </div>
            } @else {
              <div class="space-y-3">
                <p class="text-sm font-bold text-[#8F0417]">Confirmar cancelación</p>
                <label for="cancel-motivo" class="sr-only">Motivo de cancelación</label>
                <textarea
                  id="cancel-motivo"
                  rows="2"
                  maxlength="200"
                  [(ngModel)]="motivo"
                  placeholder="Motivo (opcional)"
                  class="af-input w-full rounded-xl p-3 text-sm"
                ></textarea>
                <div class="flex justify-end gap-2">
                  <button
                    type="button"
                    (click)="showCancelForm.set(false)"
                    class="af-btn-secondary h-9 rounded-lg px-4 text-xs font-semibold"
                  >
                    Mantener cita
                  </button>
                  <button
                    type="button"
                    [disabled]="canceling()"
                    (click)="cancelarCita()"
                    class="af-btn-primary h-9 rounded-lg px-4 text-xs"
                  >
                    {{ canceling() ? 'Cancelando...' : 'Sí, cancelar mi cita' }}
                  </button>
                </div>
              </div>
            }
          </div>
        } @else if (esActiva()) {
          <div class="rounded-2xl border border-[#F2D39C] bg-[#FEF6E7] p-4 text-sm text-[#92400E]">
            <p class="font-bold text-[#78350F]">El plazo para cancelar en línea ya pasó</p>
            <p class="mt-0.5 text-xs text-[#92400E]">
              Las cancelaciones se aceptan hasta {{ c.negocio.cancelacion_limite_horas }} horas antes.
              Comunicate directamente con el negocio si necesitás reprogramar.
            </p>
            @if (whatsappUrl()) {
              <a
                [href]="whatsappUrl()"
                target="_blank"
                rel="noreferrer"
                class="mt-3 inline-flex h-9 items-center rounded-lg bg-[#92400E] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#78350F]"
              >
                Escribir por WhatsApp
              </a>
            }
          </div>
        }

        <!-- Reseña verificada (citas completadas) -->
        @if (c.resena) {
          <div class="af-card space-y-2 rounded-2xl border-[#B6DFD0] bg-[#EAF6F1] p-5">
            <div class="flex items-center justify-between gap-2">
              <p class="text-sm font-bold text-[#0F6B4B]">Tu reseña verificada</p>
              <span class="font-mono text-sm font-bold text-[#8F0417]" [attr.aria-label]="c.resena.calificacion + ' de 5 estrellas'">
                {{ '★'.repeat(c.resena.calificacion) }}{{ '☆'.repeat(5 - c.resena.calificacion) }}
              </span>
            </div>
            @if (c.resena.comentario) {
              <p class="text-sm text-[#1B1113]">“{{ c.resena.comentario }}”</p>
            }
            <p class="text-xs text-[#0F6B4B]">¡Gracias por compartir tu experiencia!</p>
          </div>
        } @else if (c.puede_resenar) {
          <div class="af-card space-y-4 rounded-2xl p-5">
            <div>
              <h2 class="text-base font-bold text-[#1B1113]">¿Cómo te fue en tu cita?</h2>
              <p class="text-xs text-[#524245]">
                Tu opinión se publica como reseña verificada en {{ c.negocio.nombre }}.
              </p>
            </div>
            <div class="flex items-center gap-1.5" role="radiogroup" aria-label="Calificación de 1 a 5 estrellas">
              @for (n of [1, 2, 3, 4, 5]; track n) {
                <button
                  type="button"
                  role="radio"
                  [attr.aria-checked]="rating() === n"
                  [attr.aria-label]="n + (n === 1 ? ' estrella' : ' estrellas')"
                  (click)="rating.set(n)"
                  class="flex h-10 w-10 items-center justify-center rounded-xl border text-xl transition-colors"
                  [class]="
                    rating() >= n
                      ? 'border-[#E11D3A] bg-[#FFE8EB] text-[#E11D3A]'
                      : 'border-[var(--af-border-strong)] bg-[#FAF7F6] text-[#CEBDBC] hover:border-[#8F0417]'
                  "
                >
                  ★
                </button>
              }
            </div>
            <div class="space-y-1">
              <label for="resena-comentario" class="sr-only">Comentario opcional</label>
              <textarea
                id="resena-comentario"
                rows="3"
                maxlength="400"
                [(ngModel)]="comentarioResena"
                placeholder="Contanos brevemente qué te pareció la atención (opcional)"
                class="af-input w-full rounded-xl p-3 text-sm"
              ></textarea>
            </div>
            <div class="flex justify-end">
              <button
                type="button"
                [disabled]="rating() < 1 || enviandoResena()"
                (click)="enviarResena()"
                class="af-btn-primary h-10 rounded-xl px-5 text-xs font-semibold disabled:opacity-50"
              >
                {{ enviandoResena() ? 'Publicando...' : 'Publicar reseña verificada' }}
              </button>
            </div>
          </div>
        }

        <div class="flex flex-wrap items-center justify-center gap-4 pt-1">
          @if (!esActiva() && c.servicio_id) {
            <a
              [routerLink]="['/b', c.negocio.slug, 'reservar']"
              [queryParams]="{
                servicio: c.servicio_id,
                profesional: c.profesional_id || null,
              }"
              class="af-btn-primary inline-flex h-10 items-center rounded-xl px-5 text-sm font-semibold"
            >
              Repetir esta cita
            </a>
          }
          <a
            [routerLink]="['/b', c.negocio.slug]"
            class="text-sm font-semibold text-[#8F0417] underline-offset-4 hover:underline"
          >
            {{ esActiva() ? '← Volver a ' + c.negocio.nombre : 'Ir al portal de ' + c.negocio.nombre }}
          </a>
        </div>
      </div>
    }
  `,
})
export class CitaTokenPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(PortalApiService);
  private readonly toast = inject(ToastService);
  private readonly branding = inject(PortalBrandingService);

  readonly loading = signal(true);
  readonly canceling = signal(false);
  readonly showCancelForm = signal(false);
  readonly showRescheduleForm = signal(false);
  readonly loadingDias = signal(false);
  readonly loadingHoras = signal(false);
  readonly rescheduling = signal(false);
  readonly diasDisponibles = signal<string[]>([]);
  readonly horasDisponibles = signal<string[]>([]);
  readonly nuevaFecha = signal('');
  readonly nuevaHora = signal('');
  readonly token = signal('');
  readonly cita = signal<CitaToken | null>(null);
  readonly rating = signal(0);
  readonly enviandoResena = signal(false);
  motivo = '';
  comentarioResena = '';

  readonly formatPrecio = formatPrecio;
  readonly formatDuracion = formatDuracion;
  readonly formatHoraLocal = formatHoraLocal;
  readonly formatFechaLargaLocal = formatFechaLargaLocal;
  readonly formatFechaDiaCalendario = formatFechaDiaCalendario;

  readonly esActiva = computed(() => {
    const estado = this.cita()?.estado;
    return estado === 'pendiente' || estado === 'pendiente_pago' || estado === 'confirmada';
  });

  readonly googleCalendarUrl = computed(() => {
    const c = this.cita();
    if (!c) return '';
    return buildGoogleCalendarUrl({
      title: `${c.servicio} — ${c.negocio.nombre}`,
      startIso: c.inicio,
      endIso: c.fin,
      location: c.negocio.direccion,
      details: `Profesional: ${c.profesional}\nGestionar cita: ${window.location.href}`,
    });
  });

  readonly whatsappUrl = computed(() => {
    const c = this.cita();
    if (!c?.negocio.whatsapp) return '';
    const fecha = formatFechaLargaLocal(c.inicio, c.negocio.zona_horaria);
    const hora = formatHoraLocal(c.inicio, c.negocio.zona_horaria);
    return buildWhatsappUrl(
      c.negocio.whatsapp,
      `Hola ${c.negocio.nombre}, necesito ayuda con mi cita de ${c.servicio} el ${fecha} a las ${hora}.`,
    );
  });

  async ngOnInit(): Promise<void> {
    this.token.set(this.route.snapshot.paramMap.get('token') ?? '');
    try {
      const data = await this.api.obtenerCitaPorToken(this.token());
      this.cita.set(data);
      this.branding.hideBranding.set(Boolean(data.negocio.ocultar_branding));
    } catch {
      this.cita.set(null);
      this.branding.hideBranding.set(false);
    } finally {
      this.loading.set(false);
    }
  }

  saldoRestante(c: CitaToken): number {
    return Math.max(0, c.precio - (c.adelanto_pagado ?? 0));
  }

  ngOnDestroy(): void {
    this.branding.hideBranding.set(false);
  }

  estadoLabel(estado: string): string {
    const labels: Record<string, string> = {
      pendiente: 'Pendiente',
      pendiente_pago: 'Esperando seña',
      confirmada: 'Confirmada',
      completada: 'Completada',
      cancelada_cliente: 'Cancelada',
      cancelada_negocio: 'Cancelada por el local',
      no_asistio: 'No asistió',
    };
    return labels[estado] ?? estado;
  }

  estadoBadgeClass(estado: string): string {
    switch (estado) {
      case 'confirmada':
        return 'bg-[#EAF6F1] text-[#0F6B4B] border border-[#B6DFD0]';
      case 'pendiente':
      case 'pendiente_pago':
        return 'bg-[#FEF6E7] text-[#92400E] border border-[#F2D39C]';
      case 'completada':
        return 'bg-[#FFE8EB] text-[#8F0417] border border-[#FFA3AE]';
      default:
        return 'bg-white text-[#5B0A14] border border-[#FFA3AE]';
    }
  }

  descargarIcs(): void {
    const c = this.cita();
    if (!c) return;
    downloadIcsFile({
      filename: `cita-${c.negocio.slug}.ics`,
      title: `${c.servicio} — ${c.negocio.nombre}`,
      startIso: c.inicio,
      endIso: c.fin,
      location: c.negocio.direccion,
      details: `Profesional: ${c.profesional}\nGestionar cita: ${window.location.href}`,
    });
    this.toast.success('Archivo .ics descargado');
  }

  async abrirReprogramar(): Promise<void> {
    const c = this.cita();
    if (!c?.servicio_id) return;
    this.showCancelForm.set(false);
    this.showRescheduleForm.set(true);
    this.nuevaFecha.set('');
    this.nuevaHora.set('');
    this.horasDisponibles.set([]);
    this.loadingDias.set(true);
    try {
      const desde = hoyEnZona(c.negocio.zona_horaria);
      const ventana = Math.min(30, Math.max(7, c.negocio.ventana_reserva_dias ?? 30));
      const hasta = sumarDiasYyyyMmDd(desde, ventana);
      const res = await this.api.obtenerDias(c.negocio.slug, {
        servicioId: c.servicio_id,
        profesionalId: c.profesional_id,
        desde,
        hasta,
      });
      this.diasDisponibles.set(res.map((r) => r.fecha));
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.loadingDias.set(false);
    }
  }

  async elegirDia(fecha: string): Promise<void> {
    const c = this.cita();
    if (!c?.servicio_id) return;
    this.nuevaFecha.set(fecha);
    this.nuevaHora.set('');
    this.loadingHoras.set(true);
    try {
      const res = await this.api.obtenerHoras(c.negocio.slug, {
        servicioId: c.servicio_id,
        profesionalId: c.profesional_id,
        fecha,
      });
      this.horasDisponibles.set(res.map((r) => r.inicio));
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.loadingHoras.set(false);
    }
  }

  async confirmarReprogramacion(): Promise<void> {
    const c = this.cita();
    const inicio = this.nuevaHora();
    if (!c || !inicio) return;
    this.rescheduling.set(true);
    try {
      const updated = await this.api.reprogramarCitaPorToken(
        this.token(),
        inicio,
        c.profesional_id,
      );
      this.cita.set(updated);
      this.showRescheduleForm.set(false);
      this.nuevaFecha.set('');
      this.nuevaHora.set('');
      this.toast.success('Tu cita fue reprogramada');
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
      if (this.nuevaFecha()) {
        await this.elegirDia(this.nuevaFecha());
      }
    } finally {
      this.rescheduling.set(false);
    }
  }

  async cancelarCita(): Promise<void> {
    this.canceling.set(true);
    try {
      const updated = await this.api.cancelarCitaPorToken(this.token(), this.motivo);
      this.cita.set(updated);
      this.showCancelForm.set(false);
      this.toast.success('Tu cita fue cancelada');
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.canceling.set(false);
    }
  }

  async enviarResena(): Promise<void> {
    const score = this.rating();
    if (score < 1 || score > 5) return;
    this.enviandoResena.set(true);
    try {
      const updated = await this.api.crearResenaPorToken(
        this.token(),
        score,
        this.comentarioResena,
      );
      this.cita.set(updated);
      this.toast.success('¡Gracias! Tu reseña verificada fue publicada.');
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.enviandoResena.set(false);
    }
  }
}
