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
          <h1 class="text-2xl font-bold text-slate-900">Agenda</h1>
          <p class="text-sm text-slate-600">Vista por día o semana con actualización automática.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            (click)="toggleAutoRefresh()"
            class="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium"
            [class]="
              autoRefresh()
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-slate-300 bg-white text-slate-600'
            "
          >
            <span class="h-2 w-2 rounded-full" [class]="autoRefresh() ? 'bg-emerald-500' : 'bg-slate-300'"></span>
            {{ autoRefresh() ? 'En vivo (30s)' : 'Auto pausado' }}
          </button>
          <button
            type="button"
            (click)="loadCitas()"
            class="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Actualizar
          </button>
          @if (auth.negocioOperativo()) {
            <a
              routerLink="/panel/citas/nueva"
              class="inline-flex h-9 items-center rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              + Nueva cita
            </a>
          }
        </div>
      </div>

      <!-- Filtros y navegación -->
      <div class="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div class="flex flex-wrap items-center gap-2">
            <div class="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                (click)="setMode('dia')"
                class="rounded-md px-3 py-1.5 text-xs font-semibold"
                [class]="mode() === 'dia' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'"
              >
                Día
              </button>
              <button
                type="button"
                (click)="setMode('semana')"
                class="rounded-md px-3 py-1.5 text-xs font-semibold"
                [class]="mode() === 'semana' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'"
              >
                Semana
              </button>
            </div>

            <div class="flex items-center gap-1">
              <button
                type="button"
                (click)="moverFecha(-1)"
                class="h-9 w-9 rounded-lg border border-slate-300 bg-white text-sm hover:bg-slate-50"
              >
                ←
              </button>
              <button
                type="button"
                (click)="irHoy()"
                class="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Hoy
              </button>
              <button
                type="button"
                (click)="moverFecha(1)"
                class="h-9 w-9 rounded-lg border border-slate-300 bg-white text-sm hover:bg-slate-50"
              >
                →
              </button>
            </div>

            <input
              type="date"
              [ngModel]="fechaBase()"
              (ngModelChange)="onDateChange($event)"
              class="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800"
            />
          </div>

          <select
            [ngModel]="profesionalFilter()"
            (ngModelChange)="profesionalFilter.set($event)"
            class="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800"
          >
            <option value="">Todos los profesionales</option>
            @for (p of profesionales(); track p.id) {
              <option [value]="p.id">{{ p.nombre }}</option>
            }
          </select>
        </div>

        <div class="flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
          @for (f of statusFilters; track f.id) {
            <button
              type="button"
              (click)="statusFilter.set(f.id)"
              class="rounded-full px-3 py-1 text-xs font-medium transition"
              [class]="
                statusFilter() === f.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              "
            >
              {{ f.label }}
            </button>
          }
        </div>
      </div>

      <!-- Listado agrupado por fecha -->
      @if (loading()) {
        <div class="py-12 text-center text-sm text-slate-500">Cargando citas...</div>
      } @else if (grupos().length === 0) {
        <div class="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <p class="font-semibold text-slate-900">No hay citas para mostrar</p>
          <p class="mt-1 text-sm text-slate-500">Probá cambiando el rango de fechas o los filtros.</p>
        </div>
      } @else {
        <div class="space-y-5">
          @for (g of grupos(); track g.fecha) {
            <section class="space-y-2.5">
              <div class="flex items-center justify-between">
                <h2 class="text-sm font-bold capitalize text-slate-800">{{ g.titulo }}</h2>
                <span class="text-xs font-medium text-slate-500">
                  {{ g.citas.length }} {{ g.citas.length === 1 ? 'cita' : 'citas' }}
                </span>
              </div>

              <div class="space-y-2">
                @for (cita of g.citas; track cita.id) {
                  <div class="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center">
                    <div class="space-y-1">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="text-sm font-bold text-slate-900">
                          {{ formatHoraLocal(cita.inicio_ts, zona()) }} –
                          {{ formatHoraLocal(cita.fin_ts, zona()) }}
                        </span>
                        <span
                          class="rounded-full px-2.5 py-0.5 text-xs font-medium"
                          [class]="estadoBadgeClass(cita.estado)"
                        >
                          {{ estadoLabel(cita.estado) }}
                        </span>
                        @if (cita.origen === 'panel') {
                          <span class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            Manual
                          </span>
                        }
                      </div>

                      <p class="text-sm text-slate-800">
                        <strong>{{ cita.clientes?.nombre ?? 'Cliente' }}</strong> ·
                        {{ cita.servicio_nombre_snapshot }} ·
                        {{ cita.profesionales?.nombre ?? 'Profesional' }} ·
                        <span class="font-semibold">{{ formatPrecio(cita.precio_congelado, auth.negocio()?.moneda) }}</span>
                      </p>

                      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        @if (cita.clientes?.whatsapp) {
                          <a
                            [href]="waLink(cita.clientes!.whatsapp)"
                            target="_blank"
                            rel="noreferrer"
                            class="font-medium text-emerald-700 hover:underline"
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

                    @if (auth.negocioOperativo() && (cita.estado === 'pendiente' || cita.estado === 'confirmada')) {
                      <div class="flex flex-wrap items-center gap-1.5">
                        @if (cita.estado === 'pendiente') {
                          <button
                            type="button"
                            [disabled]="updatingId() === cita.id"
                            (click)="cambiarEstado(cita, 'confirmada')"
                            class="h-8 rounded-lg bg-sky-600 px-3 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                          >
                            Confirmar
                          </button>
                        }
                        @if (cita.estado === 'confirmada') {
                          <button
                            type="button"
                            [disabled]="updatingId() === cita.id"
                            (click)="cambiarEstado(cita, 'completada')"
                            class="h-8 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Completar
                          </button>
                          <button
                            type="button"
                            [disabled]="updatingId() === cita.id"
                            (click)="cambiarEstado(cita, 'no_asistio')"
                            class="h-8 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                          >
                            No asistió
                          </button>
                        }
                        <button
                          type="button"
                          [disabled]="updatingId() === cita.id"
                          (click)="cambiarEstado(cita, 'cancelada_negocio')"
                          class="h-8 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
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

      if (status === 'activas' && !['pendiente', 'confirmada'].includes(cita.estado)) continue;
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

    // Margen de ±1 día UTC para no cortar citas nocturnas en UTC-6.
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
        return 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200';
      case 'pendiente':
        return 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200';
      case 'completada':
        return 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200';
      case 'no_asistio':
        return 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200';
      default:
        return 'bg-slate-100 text-slate-600';
    }
  }
}
