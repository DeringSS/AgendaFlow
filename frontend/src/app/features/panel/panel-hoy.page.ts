import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { CitaPanel, EstadoCitaAccion, ResumenPanel } from '../../core/models/api.models';
import {
  formatHoraLocal,
  formatPrecio,
  getApiErrorMessage,
  hoyEnZona,
} from '../../shared/utils/format.util';

@Component({
  selector: 'app-panel-hoy-page',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="space-y-6">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="font-display text-2xl font-bold text-white">Agenda de hoy</h1>
          <p class="font-mono text-xs text-slate-400">{{ hoy() }} · {{ auth.negocio()?.nombre }}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <a
            routerLink="/panel/agenda"
            class="af-btn-secondary inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm font-medium"
          >
            Ver agenda completa
          </a>
          @if (auth.negocioOperativo()) {
            <a
              routerLink="/panel/citas/nueva"
              class="af-btn-primary inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm"
            >
              + Nueva cita
            </a>
          }
        </div>
      </div>

      @if (loading()) {
        <div class="py-12 text-center text-sm text-slate-400">Cargando agenda...</div>
      } @else {
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div class="af-glass rounded-2xl p-4">
            <p class="text-xs font-medium text-slate-400">Citas hoy</p>
            <p class="mt-1 font-mono text-2xl font-semibold text-white">{{ resumen()?.total ?? 0 }}</p>
          </div>
          <div class="af-glass rounded-2xl p-4">
            <p class="text-xs font-medium text-slate-400">Confirmadas</p>
            <p class="mt-1 font-mono text-2xl font-semibold text-cyan-300">{{ resumen()?.confirmadas ?? 0 }}</p>
          </div>
          <div class="af-glass rounded-2xl p-4">
            <p class="text-xs font-medium text-slate-400">Completadas</p>
            <p class="mt-1 font-mono text-2xl font-semibold text-emerald-300">{{ resumen()?.completadas ?? 0 }}</p>
          </div>
          <div class="af-glass rounded-2xl p-4">
            <p class="text-xs font-medium text-slate-400">Ingreso estimado</p>
            <p class="mt-1 font-mono text-xl font-semibold text-white">
              {{ formatPrecio(resumen()?.ingreso_estimado ?? 0, auth.negocio()?.moneda) }}
            </p>
          </div>
        </div>

        <section class="space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="font-display text-lg font-semibold text-white">Próximas citas</h2>
            <a routerLink="/panel/agenda" class="text-xs font-semibold text-cyan-300 hover:text-cyan-200 hover:underline">
              Ver día / semana →
            </a>
          </div>

          @if (citas().length === 0) {
            <div class="af-glass rounded-2xl border-dashed border-white/15 px-6 py-12 text-center">
              <p class="font-display font-semibold text-white">Sin citas próximas</p>
              <p class="mt-1 text-sm text-slate-400">
                Compartí el enlace de tu portal público para recibir reservas.
              </p>
            </div>
          } @else {
            <div class="space-y-2.5">
              @for (cita of citas(); track cita.id) {
                <div class="af-glass af-glass-hover flex flex-col justify-between gap-3 rounded-2xl p-4 lg:flex-row lg:items-center">
                  <div class="space-y-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="font-mono text-sm font-semibold text-cyan-300">
                        {{ formatHoraLocal(cita.inicio_ts, auth.negocio()?.zona_horaria) }}
                      </span>
                      <span class="text-slate-600">·</span>
                      <span class="text-sm font-semibold text-white">
                        {{ cita.clientes?.nombre ?? 'Cliente' }}
                      </span>
                      <span
                        class="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                        [class]="estadoBadgeClass(cita.estado)"
                      >
                        {{ estadoLabel(cita.estado) }}
                      </span>
                    </div>
                    <p class="text-sm text-slate-400">
                      {{ cita.servicio_nombre_snapshot }} · con {{ cita.profesionales?.nombre ?? 'Profesional' }} ·
                      <strong class="font-mono text-slate-100">{{ formatPrecio(cita.precio_congelado, auth.negocio()?.moneda) }}</strong>
                    </p>
                    @if (cita.clientes?.whatsapp) {
                      <a
                        [href]="waLink(cita.clientes!.whatsapp)"
                        target="_blank"
                        rel="noreferrer"
                        class="inline-block font-mono text-xs font-medium text-emerald-300 hover:text-emerald-200 hover:underline"
                      >
                        WhatsApp: {{ cita.clientes!.whatsapp }}
                      </a>
                    }
                  </div>

                  @if (auth.negocioOperativo() && (cita.estado === 'pendiente' || cita.estado === 'confirmada')) {
                    <div class="flex flex-wrap items-center gap-1.5">
                      @if (cita.estado === 'pendiente') {
                        <button
                          type="button"
                          [disabled]="updatingId() === cita.id"
                          (click)="cambiarEstado(cita, 'confirmada')"
                          class="h-8 rounded-lg border border-cyan-400/35 bg-cyan-400/15 px-3 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/25 disabled:opacity-50"
                        >
                          Confirmar
                        </button>
                      }
                      @if (cita.estado === 'confirmada') {
                        <button
                          type="button"
                          [disabled]="updatingId() === cita.id"
                          (click)="cambiarEstado(cita, 'completada')"
                          class="h-8 rounded-lg border border-emerald-400/35 bg-emerald-400/15 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-400/25 disabled:opacity-50"
                        >
                          Completar
                        </button>
                        <button
                          type="button"
                          [disabled]="updatingId() === cita.id"
                          (click)="cambiarEstado(cita, 'no_asistio')"
                          class="h-8 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
                        >
                          No asistió
                        </button>
                      }
                      <button
                        type="button"
                        [disabled]="updatingId() === cita.id"
                        (click)="cambiarEstado(cita, 'cancelada_negocio')"
                        class="h-8 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                      >
                        Cancelar
                      </button>
                    </div>
                  }
                </div>
              }
            </div>
          }
        </section>
      }
    </div>
  `,
})
export class PanelHoyPage implements OnInit {
  private readonly api = inject(PanelApiService);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly updatingId = signal<string | null>(null);
  readonly hoy = signal(hoyEnZona());
  readonly resumen = signal<ResumenPanel | null>(null);
  readonly citas = signal<CitaPanel[]>([]);

  readonly formatPrecio = formatPrecio;
  readonly formatHoraLocal = formatHoraLocal;

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg) {
      this.loading.set(false);
      return;
    }

    const fecha = hoyEnZona(neg.zona_horaria);
    this.hoy.set(fecha);

    try {
      const [resumen, citas] = await Promise.all([
        this.api.obtenerResumen(neg.id, fecha),
        this.api.listarCitas(neg.id, {
          desde: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
        }),
      ]);
      this.resumen.set(resumen);
      this.citas.set(citas.slice(0, 10));
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  async cambiarEstado(cita: CitaPanel, estado: EstadoCitaAccion): Promise<void> {
    if (estado === 'cancelada_negocio' && !confirm('¿Cancelar esta cita?')) return;
    this.updatingId.set(cita.id);
    try {
      await this.api.cambiarEstadoCita(cita.id, estado);
      this.toast.success('Estado actualizado');
      await this.load();
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.updatingId.set(null);
    }
  }

  waLink(whatsapp: string): string {
    return `https://wa.me/${whatsapp.replace(/[^0-9]/g, '')}`;
  }

  estadoLabel(estado: string): string {
    const labels: Record<string, string> = {
      pendiente: 'Pendiente',
      confirmada: 'Confirmada',
      completada: 'Completada',
      no_asistio: 'No asistió',
      cancelada_cliente: 'Cancelada (cliente)',
      cancelada_negocio: 'Cancelada',
    };
    return labels[estado] ?? estado;
  }

  estadoBadgeClass(estado: string): string {
    switch (estado) {
      case 'confirmada':
        return 'bg-cyan-400/10 text-cyan-300 ring-1 ring-inset ring-cyan-400/30';
      case 'pendiente':
        return 'bg-amber-400/10 text-amber-300 ring-1 ring-inset ring-amber-400/30';
      case 'completada':
        return 'bg-emerald-400/10 text-emerald-300 ring-1 ring-inset ring-emerald-400/30';
      case 'no_asistio':
        return 'bg-rose-400/10 text-rose-300 ring-1 ring-inset ring-rose-400/30';
      default:
        return 'bg-white/[0.06] text-slate-300 ring-1 ring-inset ring-white/10';
    }
  }
}
