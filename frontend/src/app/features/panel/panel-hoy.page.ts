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
          <h1 class="text-2xl font-bold text-[#1B1113]">Agenda de hoy</h1>
          <p class="font-mono text-xs text-[#6E5B5F]">{{ hoy() }} · {{ auth.negocio()?.nombre }}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <a
            routerLink="/panel/agenda"
            class="af-btn-secondary inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm font-semibold"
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
        <div class="py-12 text-center text-sm text-[#6E5B5F]">Cargando agenda...</div>
      } @else {
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div class="af-card rounded-2xl p-4">
            <p class="text-xs font-medium text-[#6E5B5F]">Citas hoy</p>
            <p class="mt-1 font-mono text-2xl font-semibold text-[#1B1113]">{{ resumen()?.total ?? 0 }}</p>
          </div>
          <div class="af-card rounded-2xl p-4">
            <p class="text-xs font-medium text-[#64748B]">Confirmadas</p>
            <p class="mt-1 font-mono text-2xl font-semibold text-[#1C242B]">{{ resumen()?.confirmadas ?? 0 }}</p>
          </div>
          <div class="af-card rounded-2xl p-4">
            <p class="text-xs font-medium text-[#6E5B5F]">Completadas</p>
            <p class="mt-1 font-mono text-2xl font-semibold text-[#0F6B4B]">{{ resumen()?.completadas ?? 0 }}</p>
          </div>
          <div class="af-card rounded-2xl p-4">
            <p class="text-xs font-medium text-[#6E5B5F]">Ingreso estimado</p>
            <p class="mt-1 font-mono text-xl font-semibold text-[#1B1113]">
              {{ formatPrecio(resumen()?.ingreso_estimado ?? 0, auth.negocio()?.moneda) }}
            </p>
          </div>
        </div>

        <section class="space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="text-lg font-bold text-[#1B1113]">Próximas citas</h2>
            <a routerLink="/panel/agenda" class="text-xs font-semibold text-[#334155] underline-offset-4 hover:text-[#1C242B] hover:underline">
              Ver día / semana →
            </a>
          </div>

          @if (citas().length === 0) {
            <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-12 text-center">
              <p class="font-bold text-[#1B1113]">Sin citas próximas</p>
              <p class="mt-1 text-sm text-[#524245]">
                Compartí el enlace de tu portal público para recibir reservas.
              </p>
            </div>
          } @else {
            <div class="space-y-2.5">
              @for (cita of citas(); track cita.id) {
                <div class="af-card af-card-interactive flex flex-col justify-between gap-3 rounded-2xl p-4 lg:flex-row lg:items-center">
                  <div class="space-y-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="font-mono text-sm font-semibold text-[#1C242B]">
                        {{ formatHoraLocal(cita.inicio_ts, auth.negocio()?.zona_horaria) }}
                      </span>
                      <span class="text-[#CEBDBC]">·</span>
                      <span class="text-sm font-bold text-[#1B1113]">
                        {{ cita.clientes?.nombre ?? 'Cliente' }}
                      </span>
                      <span
                        class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                        [class]="estadoBadgeClass(cita.estado)"
                      >
                        {{ estadoLabel(cita.estado) }}
                      </span>
                      @if ((cita.adelanto_pagado ?? 0) > 0) {
                        <span class="rounded-full border border-[#B6DFD0] bg-[#EAF6F1] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0F6B4B]">
                          Seña: {{ formatPrecio(cita.adelanto_pagado!, auth.negocio()?.moneda) }}
                        </span>
                      }
                    </div>
                    <p class="text-sm text-[#524245]">
                      {{ cita.servicio_nombre_snapshot }} · con {{ cita.profesionales?.nombre ?? 'Profesional' }} ·
                      <strong class="font-mono text-[#1B1113]">{{ formatPrecio(cita.precio_congelado, auth.negocio()?.moneda) }}</strong>
                    </p>
                    @if (cita.clientes?.whatsapp) {
                      <a
                        [href]="waLink(cita.clientes!.whatsapp)"
                        target="_blank"
                        rel="noreferrer"
                        class="inline-block font-mono text-xs font-semibold text-[#0F6B4B] underline-offset-4 hover:underline"
                      >
                        WhatsApp: {{ cita.clientes!.whatsapp }}
                      </a>
                    }
                  </div>

                  @if (auth.negocioOperativo() && (cita.estado === 'pendiente' || cita.estado === 'pendiente_pago' || cita.estado === 'confirmada')) {
                    <div class="flex flex-wrap items-center gap-1.5">
                      @if (cita.estado === 'pendiente' || cita.estado === 'pendiente_pago') {
                        <button
                          type="button"
                          [disabled]="updatingId() === cita.id"
                          (click)="cambiarEstado(cita, 'confirmada')"
                          class="h-8 rounded-lg border border-[#CBD5E1] bg-[#EEF2F5] px-3 text-xs font-semibold text-[#1C242B] transition-colors hover:bg-[#E2E8F0] disabled:opacity-50"
                        >
                          Confirmar
                        </button>
                      }
                      @if (cita.estado === 'confirmada') {
                        <button
                          type="button"
                          [disabled]="updatingId() === cita.id"
                          (click)="cambiarEstado(cita, 'completada')"
                          class="h-8 rounded-lg border border-[#B6DFD0] bg-[#EAF6F1] px-3 text-xs font-semibold text-[#0F6B4B] transition-colors hover:bg-[#d7efe5] disabled:opacity-50"
                        >
                          Completar
                        </button>
                        <button
                          type="button"
                          [disabled]="updatingId() === cita.id"
                          (click)="cambiarEstado(cita, 'no_asistio')"
                          class="h-8 rounded-lg border border-[#F2D39C] bg-[#FEF6E7] px-3 text-xs font-semibold text-[#92400E] transition-colors hover:bg-[#fdeccb] disabled:opacity-50"
                        >
                          No asistió
                        </button>
                      }
                      <button
                        type="button"
                        [disabled]="updatingId() === cita.id"
                        (click)="cambiarEstado(cita, 'cancelada_negocio')"
                        class="af-btn-danger h-8 rounded-lg px-3 text-xs disabled:opacity-50"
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
      pendiente_pago: 'Esperando seña',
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
        return 'bg-[#EEF2F5] text-[#1C242B] border border-[#CBD5E1]';
      case 'pendiente':
      case 'pendiente_pago':
        return 'bg-[#FEF6E7] text-[#92400E] border border-[#F2D39C]';
      case 'completada':
        return 'bg-[#EAF6F1] text-[#0F6B4B] border border-[#B6DFD0]';
      case 'no_asistio':
        return 'bg-[#F4EEED] text-[#5B0A14] border border-[#CEBDBC]';
      default:
        return 'bg-[#F4EEED] text-[#524245] border border-[var(--af-border)]';
    }
  }
}
