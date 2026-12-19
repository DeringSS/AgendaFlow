import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SuperAdminApiService } from '../../core/services/superadmin-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { SuperAdminMetricas, SuperAdminNegocioItem } from '../../core/models/api.models';
import {
  formatFechaCorta,
  formatPrecio,
  getApiErrorMessage,
} from '../../shared/utils/format.util';

type EstadoFilter = 'todos' | 'activa' | 'trial' | 'vencida' | 'suspendida';

@Component({
  selector: 'app-superadmin-dashboard-page',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Panel Super-Admin</h1>
        <p class="text-sm text-slate-600">
          Supervisión global de negocios, suscripciones y pagos manuales (SINPE / transferencia).
        </p>
      </div>

      @if (loading()) {
        <div class="py-12 text-center text-sm text-slate-500">Cargando métricas...</div>
      } @else {
        <!-- KPIs -->
        @if (metricas(); as m) {
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div class="rounded-2xl border border-slate-200 bg-white p-4">
              <p class="text-xs font-medium text-slate-500">Negocios</p>
              <p class="mt-1 text-2xl font-bold text-slate-900">{{ m.negocios_total }}</p>
            </div>
            <div class="rounded-2xl border border-slate-200 bg-white p-4">
              <p class="text-xs font-medium text-slate-500">Activos</p>
              <p class="mt-1 text-2xl font-bold text-emerald-700">{{ m.negocios_activos }}</p>
            </div>
            <div class="rounded-2xl border border-slate-200 bg-white p-4">
              <p class="text-xs font-medium text-slate-500">En trial</p>
              <p class="mt-1 text-2xl font-bold text-sky-700">{{ m.negocios_trial }}</p>
            </div>
            <div class="rounded-2xl border border-slate-200 bg-white p-4">
              <p class="text-xs font-medium text-slate-500">Vencidos</p>
              <p class="mt-1 text-2xl font-bold text-rose-700">{{ m.negocios_vencidos }}</p>
            </div>
            <div class="rounded-2xl border border-slate-200 bg-white p-4">
              <p class="text-xs font-medium text-slate-500">Citas (mes / total)</p>
              <p class="mt-1 text-xl font-bold text-slate-900">{{ m.citas_mes }} / {{ m.citas_total }}</p>
            </div>
            <div class="rounded-2xl border border-slate-200 bg-white p-4">
              <p class="text-xs font-medium text-slate-500">Ingresos del mes</p>
              <p class="mt-1 text-lg font-bold text-slate-900">{{ formatPrecio(m.ingresos_mes, 'CRC') }}</p>
            </div>
          </div>
        }

        <!-- Filtros -->
        <div class="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex flex-wrap gap-1.5">
            @for (f of filters; track f.id) {
              <button
                type="button"
                (click)="estadoFilter.set(f.id)"
                class="rounded-full px-3 py-1 text-xs font-medium transition"
                [class]="
                  estadoFilter() === f.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                "
              >
                {{ f.label }}
              </button>
            }
          </div>

          <input
            type="search"
            [value]="search()"
            (input)="onSearch($event)"
            placeholder="Buscar negocio, slug o correo..."
            class="h-9 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none sm:w-72"
          />
        </div>

        <!-- Negocios -->
        @if (negociosFiltrados().length === 0) {
          <div class="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500">
            No se encontraron negocios con esos filtros.
          </div>
        } @else {
          <div class="space-y-2.5">
            @for (n of negociosFiltrados(); track n.negocio_id) {
              <div class="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center">
                <div class="min-w-0 space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <h2 class="font-bold text-slate-900">{{ n.nombre }}</h2>
                    <span
                      class="rounded-full px-2.5 py-0.5 text-xs font-medium uppercase"
                      [class]="estadoBadgeClass(n.estado)"
                    >
                      {{ n.estado ?? 'sin plan' }}
                    </span>
                    @if (!n.activo) {
                      <span class="rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                        Desactivado
                      </span>
                    }
                  </div>
                  <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <a
                      [href]="'/b/' + n.slug"
                      target="_blank"
                      rel="noreferrer"
                      class="font-mono text-sky-700 hover:underline"
                    >
                      /b/{{ n.slug }} ↗
                    </a>
                    @if (n.owner_email) {
                      <span>• {{ n.owner_email }}</span>
                    }
                    <span>• Plan: {{ n.plan_codigo ?? 'trial' }}</span>
                    @if (n.fecha_fin) {
                      <span>• Vence: {{ formatFechaCorta(n.fecha_fin) }}</span>
                    }
                    <span>• {{ n.total_citas }} citas</span>
                  </div>
                </div>

                <a
                  [routerLink]="['/superadmin/negocios', n.negocio_id]"
                  class="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Gestionar →
                </a>
              </div>
            }
          </div>
        }
      }
    </div>
  `,
})
export class SuperAdminDashboardPage implements OnInit {
  private readonly api = inject(SuperAdminApiService);
  private readonly toast = inject(ToastService);

  readonly filters: Array<{ id: EstadoFilter; label: string }> = [
    { id: 'todos', label: 'Todos' },
    { id: 'activa', label: 'Activos' },
    { id: 'trial', label: 'Trial' },
    { id: 'vencida', label: 'Vencidos' },
    { id: 'suspendida', label: 'Suspendidos' },
  ];

  readonly loading = signal(true);
  readonly metricas = signal<SuperAdminMetricas | null>(null);
  readonly negocios = signal<SuperAdminNegocioItem[]>([]);
  readonly search = signal('');
  readonly estadoFilter = signal<EstadoFilter>('todos');

  readonly formatPrecio = formatPrecio;
  readonly formatFechaCorta = formatFechaCorta;

  readonly negociosFiltrados = computed(() => {
    const q = this.search().trim().toLowerCase();
    const estado = this.estadoFilter();
    return this.negocios().filter((n) => {
      if (estado !== 'todos' && n.estado !== estado) return false;
      if (!q) return true;
      return (
        n.nombre.toLowerCase().includes(q) ||
        n.slug.toLowerCase().includes(q) ||
        (n.owner_email ?? '').toLowerCase().includes(q)
      );
    });
  });

  async ngOnInit(): Promise<void> {
    try {
      const [metricas, negocios] = await Promise.all([
        this.api.obtenerMetricas(),
        this.api.listarNegocios(),
      ]);
      this.metricas.set(metricas);
      this.negocios.set(negocios);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  estadoBadgeClass(estado: string | null): string {
    switch (estado) {
      case 'activa':
        return 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200';
      case 'trial':
        return 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200';
      case 'vencida':
      case 'suspendida':
        return 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200';
      default:
        return 'bg-slate-100 text-slate-600';
    }
  }
}
