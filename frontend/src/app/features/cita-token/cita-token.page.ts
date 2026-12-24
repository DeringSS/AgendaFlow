import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PortalApiService } from '../../core/services/portal-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { CitaToken } from '../../core/models/api.models';
import {
  formatDuracion,
  formatFechaLargaLocal,
  formatHoraLocal,
  formatPrecio,
  getApiErrorMessage,
} from '../../shared/utils/format.util';
import {
  buildGoogleCalendarUrl,
  buildWhatsappUrl,
  downloadIcsFile,
} from '../../shared/utils/calendar.util';
import { AfIconComponent } from '../../shared/components/af-icon.component';

@Component({
  selector: 'app-cita-token-page',
  standalone: true,
  imports: [FormsModule, RouterLink, AfIconComponent],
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

        <div class="af-card space-y-4 rounded-2xl p-6">
          <div class="flex items-start justify-between gap-4 border-b border-[var(--af-border)] pb-3">
            <div>
              <p class="text-xs text-[#6E5B5F]">Servicio</p>
              <p class="text-lg font-bold text-[#1B1113]">{{ c.servicio }}</p>
            </div>
            <p class="font-mono text-lg font-semibold text-[#8F0417]">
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
                  class="mt-1 inline-block text-xs font-semibold text-[#8F0417] underline-offset-4 hover:underline"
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
              <app-icon name="calendar" sizeClass="h-4 w-4 text-[#8F0417]" />
              Google Calendar
            </a>
            <button
              type="button"
              (click)="descargarIcs()"
              class="af-btn-secondary inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <app-icon name="download" sizeClass="h-4 w-4 text-[#8F0417]" />
              Descargar .ics
            </button>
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

        <div class="flex justify-center pt-1">
          <a
            [routerLink]="['/b', c.negocio.slug]"
            class="text-sm font-semibold text-[#8F0417] underline-offset-4 hover:underline"
          >
            {{ esActiva() ? '← Volver a ' + c.negocio.nombre : 'Agendar nueva cita en ' + c.negocio.nombre }}
          </a>
        </div>
      </div>
    }
  `,
})
export class CitaTokenPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(PortalApiService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly canceling = signal(false);
  readonly showCancelForm = signal(false);
  readonly token = signal('');
  readonly cita = signal<CitaToken | null>(null);
  motivo = '';

  readonly formatPrecio = formatPrecio;
  readonly formatDuracion = formatDuracion;
  readonly formatHoraLocal = formatHoraLocal;
  readonly formatFechaLargaLocal = formatFechaLargaLocal;

  readonly esActiva = computed(() => {
    const estado = this.cita()?.estado;
    return estado === 'pendiente' || estado === 'confirmada';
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
      this.cita.set(await this.api.obtenerCitaPorToken(this.token()));
    } catch {
      this.cita.set(null);
    } finally {
      this.loading.set(false);
    }
  }

  estadoLabel(estado: string): string {
    const labels: Record<string, string> = {
      pendiente: 'Pendiente',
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
}
