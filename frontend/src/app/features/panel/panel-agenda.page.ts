import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { CitaPanel, EstadoCitaAccion, Profesional } from '../../core/models/api.models';
import {
  formatFechaLargaLocal,
  formatHoraLocal,
  formatPrecio,
  getApiErrorMessage,
  hoyEnZona,
  sumarDiasYyyyMmDd,
} from '../../shared/utils/format.util';

type ViewMode = 'dia' | 'semana';
type StatusFilter = 'todas' | 'activas' | 'completadas' | 'canceladas';

interface GrupoFecha {
  fecha: string;
  titulo: string;
  citas: CitaPanel[];
}

function localYyyyMmDd(iso: string, zona: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zona,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(iso));
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

@Component({
  selector: 'app-panel-agenda-page',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="space-y-5">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold text-[#1B1113]">Agenda</h1>
          <p class="text-sm text-[#524245]">Vista por día o semana con actualización automática.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            (click)="toggleAutoRefresh()"
            class="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors"
            [class]="
              autoRefresh()
                ? 'border-[#B6DFD0] bg-[#EAF6F1] text-[#0F6B4B]'
                : 'border-[var(--af-border-strong)] bg-white text-[#524245]'
            "
          >
            <span class="h-2 w-2 rounded-full" [class]="autoRefresh() ? 'bg-[#0F6B4B]' : 'bg-[#CEBDBC]'"></span>
            {{ autoRefresh() ? 'En vivo (30s)' : 'Auto pausado' }}
          </button>
          <button
            type="button"
            (click)="loadCitas()"
            class="af-btn-secondary h-9 rounded-lg px-3 text-xs font-semibold"
          >
            Actualizar
          </button>
          @if (auth.negocioOperativo()) {
            <a
              routerLink="/panel/citas/nueva"
              class="af-btn-primary inline-flex h-9 items-center rounded-lg px-3.5 text-xs"
            >
              + Nueva cita
            </a>
          }
        </div>
      </div>

      <!-- Filtros y navegación -->
      <div class="af-card space-y-3 rounded-2xl p-4">
        <div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div class="flex flex-wrap items-center gap-2">
            <div class="inline-flex rounded-lg border border-[var(--af-border)] bg-[#F4EEED] p-0.5">
              <button
                type="button"
                (click)="setMode('dia')"
                class="rounded-md px-3 py-1.5 text-xs font-semibold transition-colors"
                [class]="mode() === 'dia' ? 'bg-[#E11D3A] text-white' : 'text-[#524245] hover:text-[#1B1113]'"
              >
                Día
              </button>
              <button
                type="button"
                (click)="setMode('semana')"
                class="rounded-md px-3 py-1.5 text-xs font-semibold transition-colors"
                [class]="mode() === 'semana' ? 'bg-[#E11D3A] text-white' : 'text-[#524245] hover:text-[#1B1113]'"
              >
                Semana
              </button>
            </div>

            <div class="flex items-center gap-1">
              <button
                type="button"
                (click)="moverFecha(-1)"
                aria-label="Fecha anterior"
                class="af-btn-secondary h-9 w-9 rounded-lg text-sm"
              >
                ←
              </button>
              <button
                type="button"
                (click)="irHoy()"
                class="af-btn-secondary h-9 rounded-lg px-3 text-xs font-semibold"
              >
                Hoy
              </button>
              <button
                type="button"
                (click)="moverFecha(1)"
                aria-label="Fecha siguiente"
                class="af-btn-secondary h-9 w-9 rounded-lg text-sm"
              >
                →
              </button>
            </div>

            <label for="agenda-fecha" class="sr-only">Fecha</label>
            <input
              id="agenda-fecha"
              type="date"
              [ngModel]="fechaBase()"
              (ngModelChange)="onDateChange($event)"
              class="af-input h-9 rounded-lg px-2.5 font-mono text-xs"
            />
          </div>

          @if (auth.esAdmin()) {
            <label for="agenda-prof" class="sr-only">Filtrar por profesional</label>
            <select
              id="agenda-prof"
              [ngModel]="profesionalFilter()"
              (ngModelChange)="profesionalFilter.set($event)"
              class="af-input h-9 rounded-lg px-3 text-xs font-medium"
            >
              <option value="">Todos los profesionales</option>
              @for (p of profesionales(); track p.id) {
                <option [value]="p.id">{{ p.nombre }}</option>
              }
            </select>
          }
        </div>

        <div class="flex flex-wrap gap-1.5 border-t border-[var(--af-border)] pt-3">
          @for (f of statusFilters; track f.id) {
            <button
              type="button"
              (click)="statusFilter.set(f.id)"
              class="rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
              [class]="
                statusFilter() === f.id
                  ? 'border-[#E11D3A] bg-[#E11D3A] text-white'
                  : 'border-[var(--af-border)] bg-[#FAF7F6] text-[#524245] hover:border-[#8F0417] hover:text-[#1B1113]'
              "
            >
              {{ f.label }}
            </button>
          }
        </div>
      </div>

      <!-- Listado agrupado por fecha -->
      @if (loading()) {
        <div class="py-12 text-center text-sm text-[#6E5B5F]">Cargando citas...</div>
      } @else if (grupos().length === 0) {
        <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-12 text-center">
          <p class="font-bold text-[#1B1113]">No hay citas para mostrar</p>
          <p class="mt-1 text-sm text-[#524245]">Probá cambiando el rango de fechas o los filtros.</p>
        </div>
      } @else {
        <div class="space-y-5">
          @for (g of grupos(); track g.fecha) {
            <section class="space-y-2.5">
              <div class="flex items-center justify-between">
                <h2 class="text-sm font-bold capitalize text-[#1B1113]">{{ g.titulo }}</h2>
                <span class="font-mono text-xs text-[#6E5B5F]">
                  {{ g.citas.length }} {{ g.citas.length === 1 ? 'cita' : 'citas' }}
                </span>
              </div>

              <div class="space-y-2.5">
                @for (cita of g.citas; track cita.id) {
                  <div class="af-card af-card-interactive flex flex-col justify-between gap-3 rounded-2xl p-4 lg:flex-row lg:items-center">
                    <div class="space-y-1">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="font-mono text-sm font-semibold text-[#8F0417]">
                          {{ formatHoraLocal(cita.inicio_ts, zona()) }} –
                          {{ formatHoraLocal(cita.fin_ts, zona()) }}
                        </span>
                        <span
                          class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                          [class]="estadoBadgeClass(cita.estado)"
                        >
                          {{ estadoLabel(cita.estado) }}
                        </span>
                        @if (cita.origen === 'panel') {
                          <span class="rounded-full border border-[var(--af-border)] bg-[#F4EEED] px-2 py-0.5 text-[11px] font-semibold text-[#524245]">
                            Manual
                          </span>
                        }
                        @if ((cita.adelanto_pagado ?? 0) > 0) {
                          <span class="rounded-full border border-[#B6DFD0] bg-[#EAF6F1] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0F6B4B]">
                            Seña: {{ formatPrecio(cita.adelanto_pagado!, auth.negocio()?.moneda) }}
                          </span>
                        }
                      </div>

                      <p class="text-sm text-[#524245]">
                        <strong class="text-[#1B1113]">{{ cita.clientes?.nombre ?? 'Cliente' }}</strong> ·
                        {{ cita.servicio_nombre_snapshot }} ·
                        {{ cita.profesionales?.nombre ?? 'Profesional' }} ·
                        <span class="font-mono font-semibold text-[#1B1113]">{{ formatPrecio(cita.precio_congelado, auth.negocio()?.moneda) }}</span>
                      </p>

                      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6E5B5F]">
                        @if (cita.clientes?.whatsapp) {
                          <a
                            [href]="waLink(cita.clientes!.whatsapp)"
                            target="_blank"
                            rel="noreferrer"
                            class="font-mono font-semibold text-[#0F6B4B] underline-offset-4 hover:underline"
                          >
                            WhatsApp: {{ cita.clientes!.whatsapp }}
                          </a>
                        }
                        @if (cita.notas_cliente) {
                          <span>• Cliente: {{ cita.notas_cliente }}</span>
                        }
                        @if (cita.notas_internas) {
                          <span>• Nota: {{ cita.notas_internas }}</span>
                        }
                      </div>
                    </div>

                    @if (auth.negocioOperativo() && (cita.estado === 'pendiente' || cita.estado === 'pendiente_pago' || cita.estado === 'confirmada')) {
                      <div class="flex flex-wrap items-center gap-1.5">
                        @if (cita.estado === 'pendiente' || cita.estado === 'pendiente_pago') {
                          <button
                            type="button"
                            [disabled]="updatingId() === cita.id"
                            (click)="cambiarEstado(cita, 'confirmada')"
                            class="h-8 rounded-lg border border-[#FFA3AE] bg-[#FFE8EB] px-3 text-xs font-semibold text-[#8F0417] transition-colors hover:bg-[#fad4da] disabled:opacity-50"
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
            </section>
          }
        </div>
      }
    </div>
  `,
})
export class PanelAgendaPage implements OnInit, OnDestroy {
  private readonly api = inject(PanelApiService);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);

  readonly statusFilters: Array<{ id: StatusFilter; label: string }> = [
    { id: 'todas', label: 'Todas' },
    { id: 'activas', label: 'Activas' },
    { id: 'completadas', label: 'Completadas' },
    { id: 'canceladas', label: 'Canceladas / No asistió' },
  ];

  readonly mode = signal<ViewMode>('dia');
  readonly fechaBase = signal(hoyEnZona());
  readonly profesionalFilter = signal('');
  readonly statusFilter = signal<StatusFilter>('todas');
  readonly autoRefresh = signal(true);

  readonly loading = signal(true);
  readonly updatingId = signal<string | null>(null);
  readonly profesionales = signal<Profesional[]>([]);
  readonly citas = signal<CitaPanel[]>([]);

  readonly formatHoraLocal = formatHoraLocal;
  readonly formatPrecio = formatPrecio;

  private refreshTimer: ReturnType<typeof setInterval> | null = null;

  readonly zona = computed(() => this.auth.negocio()?.zona_horaria ?? 'America/Costa_Rica');

  readonly grupos = computed<GrupoFecha[]>(() => {
    const zona = this.zona();
    const base = this.fechaBase();
    const end = this.mode() === 'dia' ? base : sumarDiasYyyyMmDd(base, 6);
    const profFilter = this.profesionalFilter();
    const status = this.statusFilter();

    const map = new Map<string, CitaPanel[]>();
    for (const cita of this.citas()) {
      const fecha = localYyyyMmDd(cita.inicio_ts, zona);
      if (fecha < base || fecha > end) continue;
      if (profFilter && cita.profesionales?.id !== profFilter) continue;

      if (status === 'activas' && !['pendiente', 'pendiente_pago', 'confirmada'].includes(cita.estado)) continue;
      if (status === 'completadas' && cita.estado !== 'completada') continue;
      if (
        status === 'canceladas' &&
        !['cancelada_cliente', 'cancelada_negocio', 'no_asistio'].includes(cita.estado)
      ) {
        continue;
      }

      const list = map.get(fecha) ?? [];
      list.push(cita);
      map.set(fecha, list);
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([fecha, list]) => ({
        fecha,
        titulo: formatFechaLargaLocal(list[0].inicio_ts, zona),
        citas: list,
      }));
  });

  async ngOnInit(): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg) {
      this.loading.set(false);
      return;
    }

    this.fechaBase.set(hoyEnZona(neg.zona_horaria));
    try {
      this.profesionales.set(await this.api.listarProfesionales(neg.id));
    } catch {
      // ignore
    }
    await this.loadCitas();
    this.startTimer();
  }

  ngOnDestroy(): void {
    this.stopTimer();
  }

  private startTimer(): void {
    this.stopTimer();
    if (!this.autoRefresh()) return;
    this.refreshTimer = setInterval(() => {
      void this.loadCitas(true);
    }, 30_000);
  }

  private stopTimer(): void {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  toggleAutoRefresh(): void {
    this.autoRefresh.update((v) => !v);
    if (this.autoRefresh()) this.startTimer();
    else this.stopTimer();
  }

  async setMode(next: ViewMode): Promise<void> {
    this.mode.set(next);
    await this.loadCitas();
  }

  async moverFecha(delta: number): Promise<void> {
    const step = this.mode() === 'dia' ? delta : delta * 7;
    this.fechaBase.set(sumarDiasYyyyMmDd(this.fechaBase(), step));
    await this.loadCitas();
  }

  async irHoy(): Promise<void> {
    this.fechaBase.set(hoyEnZona(this.zona()));
    await this.loadCitas();
  }

  async onDateChange(fecha: string): Promise<void> {
    if (!fecha) return;
    this.fechaBase.set(fecha);
    await this.loadCitas();
  }

  async loadCitas(silent = false): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg) return;
    if (!silent) this.loading.set(true);

    const desde = `${sumarDiasYyyyMmDd(this.fechaBase(), -1)}T00:00:00Z`;
    const hastaDays = this.mode() === 'dia' ? 2 : 8;
    const hasta = `${sumarDiasYyyyMmDd(this.fechaBase(), hastaDays)}T23:59:59Z`;

    try {
      this.citas.set(await this.api.listarCitas(neg.id, { desde, hasta }));
    } catch (err) {
      if (!silent) this.toast.error(getApiErrorMessage(err));
    } finally {
      if (!silent) this.loading.set(false);
    }
  }

  async cambiarEstado(cita: CitaPanel, estado: EstadoCitaAccion): Promise<void> {
    if (estado === 'cancelada_negocio' && !confirm('¿Cancelar esta cita?')) return;
    this.updatingId.set(cita.id);
    try {
      await this.api.cambiarEstadoCita(cita.id, estado);
      this.toast.success('Estado actualizado');
      await this.loadCitas(true);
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
        return 'bg-[#FFE8EB] text-[#8F0417] border border-[#FFA3AE]';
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
