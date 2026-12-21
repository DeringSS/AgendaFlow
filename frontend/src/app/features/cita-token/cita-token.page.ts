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
      <div class="py-16 text-center text-sm font-medium text-slate-400">Buscando tu cita...</div>
    } @else if (!cita()) {
      <div class="af-glass rounded-2xl border-dashed border-white/15 px-6 py-12 text-center">
        <h1 class="font-display text-lg font-semibold text-white">Cita no encontrada</h1>
        <p class="mt-1 text-sm text-slate-400">
          Revisá que el enlace esté completo o comunicate directamente con el negocio.
        </p>
      </div>
    } @else {
      @let c = cita()!;
      <div class="space-y-5">
        <div
          class="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-6 py-5 text-white shadow-xl"
          [style.backgroundColor]="c.negocio.color_primario || '#0d1220'"
        >
          <div>
            <p class="text-xs font-medium text-white/80">{{ c.negocio.nombre }}</p>
            <h1 class="font-display text-xl font-bold">Detalle de tu cita</h1>
          </div>
          <span
            class="rounded-full px-3 py-1 text-xs font-semibold backdrop-blur"
            [class]="estadoBadgeClass(c.estado)"
          >
            {{ estadoLabel(c.estado) }}
          </span>
        </div>

        <div class="af-glass space-y-4 rounded-2xl p-6">
          <div class="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-3">
            <div>
              <p class="text-xs text-slate-400">Servicio</p>
              <p class="font-display text-lg font-bold text-white">{{ c.servicio }}</p>
            </div>
            <p class="font-mono text-lg font-semibold text-cyan-300">
              {{ formatPrecio(c.precio, c.negocio.moneda) }}
            </p>
          </div>

          <div class="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <p class="text-xs text-slate-400">Fecha</p>
              <p class="font-medium capitalize text-white">
                {{ formatFechaLargaLocal(c.inicio, c.negocio.zona_horaria) }}
              </p>
            </div>
            <div>
              <p class="text-xs text-slate-400">Horario</p>
              <p class="font-mono font-medium text-white">
                {{ formatHoraLocal(c.inicio, c.negocio.zona_horaria) }} –
                {{ formatHoraLocal(c.fin, c.negocio.zona_horaria) }}
                <span class="text-slate-400">({{ formatDuracion(c.duracion_min) }})</span>
              </p>
            </div>
            <div>
              <p class="text-xs text-slate-400">Profesional</p>
              <p class="font-medium text-white">{{ c.profesional }}</p>
            </div>
            <div>
              <p class="text-xs text-slate-400">Cliente</p>
              <p class="font-medium text-white">{{ c.cliente_nombre }}</p>
            </div>
          </div>

          @if (c.negocio.direccion) {
            <div class="border-t border-white/[0.08] pt-3 text-sm">
              <p class="text-xs text-slate-400">Dirección</p>
              <p class="font-medium text-slate-200">{{ c.negocio.direccion }}</p>
              @if (c.negocio.google_maps_url) {
                <a
                  [href]="c.negocio.google_maps_url"
                  target="_blank"
                  rel="noreferrer"
                  class="mt-1 inline-block text-xs font-semibold text-cyan-300 hover:text-cyan-200 hover:underline"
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
              class="af-btn-secondary inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium"
            >
              <app-icon name="calendar" sizeClass="h-4 w-4 text-cyan-400" />
              Google Calendar
            </a>
            <button
              type="button"
              (click)="descargarIcs()"
              class="af-btn-secondary inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium"
            >
              <app-icon name="download" sizeClass="h-4 w-4 text-cyan-400" />
              Descargar .ics
            </button>
          </div>
        }

        <!-- Cancelación -->
        @if (c.puede_cancelar) {
          <div class="af-glass rounded-2xl p-5">
            @if (!showCancelForm()) {
              <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p class="text-sm font-semibold text-white">¿No podés asistir?</p>
                  <p class="text-xs text-slate-400">
                    Podés cancelar hasta {{ c.negocio.cancelacion_limite_horas }} horas antes.
                  </p>
                </div>
                <button
                  type="button"
                  (click)="showCancelForm.set(true)"
                  class="h-9 rounded-lg border border-rose-400/30 bg-rose-500/10 px-4 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                >
                  Cancelar cita
                </button>
              </div>
            } @else {
              <div class="space-y-3">
                <p class="text-sm font-semibold text-rose-300">Confirmar cancelación</p>
                <textarea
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
                    class="af-btn-secondary h-9 rounded-lg px-4 text-xs font-medium"
                  >
                    Mantener cita
                  </button>
                  <button
                    type="button"
                    [disabled]="canceling()"
                    (click)="cancelarCita()"
                    class="h-9 rounded-lg border border-rose-400/40 bg-rose-500/25 px-4 text-xs font-semibold text-rose-100 hover:bg-rose-500/35 disabled:opacity-50"
                  >
                    {{ canceling() ? 'Cancelando...' : 'Sí, cancelar mi cita' }}
                  </button>
                </div>
              </div>
            }
          </div>
        } @else if (esActiva()) {
          <div class="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm text-amber-100 backdrop-blur">
            <p class="font-semibold text-amber-200">El plazo para cancelar en línea ya pasó</p>
            <p class="mt-0.5 text-xs text-amber-100/80">
              Las cancelaciones se aceptan hasta {{ c.negocio.cancelacion_limite_horas }} horas antes.
              Comunicate directamente con el negocio si necesitás reprogramar.
            </p>
            @if (whatsappUrl()) {
              <a
                [href]="whatsappUrl()"
                target="_blank"
                rel="noreferrer"
                class="mt-3 inline-flex h-9 items-center rounded-lg bg-amber-400 px-3 text-xs font-semibold text-slate-950 hover:bg-amber-300"
              >
                Escribir por WhatsApp
              </a>
            }
          </div>
        }

        <div class="flex justify-center pt-1">
          <a
            [routerLink]="['/b', c.negocio.slug]"
            class="text-sm font-semibold text-cyan-300 hover:text-cyan-200 hover:underline"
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
        return 'bg-emerald-950/60 text-emerald-200 ring-1 ring-emerald-300/40';
      case 'pendiente':
        return 'bg-amber-950/60 text-amber-200 ring-1 ring-amber-300/40';
      case 'completada':
        return 'bg-cyan-950/60 text-cyan-200 ring-1 ring-cyan-300/40';
      default:
        return 'bg-rose-950/60 text-rose-200 ring-1 ring-rose-300/40';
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
