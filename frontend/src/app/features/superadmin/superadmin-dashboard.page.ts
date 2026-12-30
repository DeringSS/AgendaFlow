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
        <h1 class="text-2xl font-bold text-[#1B1113]">Panel Super-Admin</h1>
        <p class="text-sm text-[#524245]">
          Supervisión global de negocios, cuentas, suscripciones y auditoría.
        </p>
      </div>

      @if (loading()) {
        <div class="py-12 text-center text-sm text-[#6E5B5F]">Cargando métricas...</div>
      } @else {
        <!-- KPIs -->
        @if (metricas(); as m) {
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div class="af-card rounded-2xl p-4">
              <p class="text-xs font-medium text-[#6E5B5F]">Negocios</p>
              <p class="mt-1 font-mono text-2xl font-semibold text-[#1B1113]">{{ m.negocios_total }}</p>
            </div>
            <div class="af-card rounded-2xl p-4">
              <p class="text-xs font-medium text-[#6E5B5F]">Activos</p>
              <p class="mt-1 font-mono text-2xl font-semibold text-[#0F6B4B]">{{ m.negocios_activos }}</p>
            </div>
            <div class="af-card rounded-2xl p-4">
              <p class="text-xs font-medium text-[#64748B]">En trial</p>
              <p class="mt-1 font-mono text-2xl font-semibold text-[#1C242B]">{{ m.negocios_trial }}</p>
            </div>
            <div class="af-card rounded-2xl p-4">
              <p class="text-xs font-medium text-[#6E5B5F]">Vencidos</p>
              <p class="mt-1 font-mono text-2xl font-semibold text-[#E11D3A]">{{ m.negocios_vencidos }}</p>
            </div>
            <div class="af-card rounded-2xl p-4">
              <p class="text-xs font-medium text-[#6E5B5F]">Citas (mes / total)</p>
              <p class="mt-1 font-mono text-xl font-semibold text-[#1B1113]">{{ m.citas_mes }} / {{ m.citas_total }}</p>
            </div>
            <div class="af-card rounded-2xl p-4">
              <p class="text-xs font-medium text-[#64748B]">Ingresos del mes</p>
              <p class="mt-1 font-mono text-lg font-semibold text-[#0F6B4B]">{{ formatPrecio(m.ingresos_mes, 'CRC') }}</p>
            </div>
          </div>
        }

        <!-- Filtros -->
        <div class="af-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex flex-wrap gap-1.5">
            @for (f of filters; track f.id) {
              <button
                type="button"
                (click)="estadoFilter.set(f.id)"
                class="rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
                [class]="
                  estadoFilter() === f.id
                    ? 'border-[#1C242B] bg-[#1C242B] text-white'
                    : 'border-[var(--af-border)] bg-[#F8FAFC] text-[#475569] hover:border-[#1C242B] hover:text-[#1C242B]'
                "
              >
                {{ f.label }}
              </button>
            }
          </div>

          <label for="sa-search" class="sr-only">Buscar negocio</label>
          <input
            id="sa-search"
            type="search"
            [value]="search()"
            (input)="onSearch($event)"
            placeholder="Buscar negocio, slug o correo..."
            class="af-input h-9 w-full rounded-xl px-3 text-sm sm:w-72"
          />
        </div>

        <!-- Negocios -->
        @if (negociosFiltrados().length === 0) {
          <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-12 text-center text-sm text-[#524245]">
            No se encontraron negocios con esos filtros.
          </div>
        } @else {
          <div class="space-y-2.5">
            @for (n of negociosFiltrados(); track n.negocio_id) {
              <div class="af-card af-card-interactive flex flex-col justify-between gap-3 rounded-2xl p-5 sm:flex-row sm:items-center">
                <div class="min-w-0 space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <h2 class="font-bold text-[#1B1113]">{{ n.nombre }}</h2>
                    <span
                      class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase"
                      [class]="estadoBadgeClass(n.estado)"
                    >
                      {{ n.estado ?? 'sin plan' }}
                    </span>
                    @if (!n.activo) {
                      <span class="rounded-full border border-[#FFA3AE] bg-[#5B0A14] px-2 py-0.5 text-[11px] font-semibold text-[#FFE8EB]">
                        Desactivado
                      </span>
                    }
                  </div>
                  <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6E5B5F]">
                    <a
                      [href]="'/b/' + n.slug"
                      target="_blank"
                      rel="noreferrer"
                      class="font-mono font-medium text-[#334155] underline-offset-4 hover:text-[#1C242B] hover:underline"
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
                    <span class="font-mono">• {{ n.total_citas }} citas</span>
                  </div>
                </div>

                <a
                  [routerLink]="['/superadmin/negocios', n.negocio_id]"
                  class="af-btn-primary inline-flex h-9 shrink-0 items-center justify-center rounded-lg px-4 text-xs"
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
        return 'bg-[#EAF6F1] text-[#0F6B4B] border border-[#B6DFD0]';
      case 'trial':
        return 'bg-[#EEF2F5] text-[#1C242B] border border-[#CBD5E1]';
      case 'vencida':
      case 'suspendida':
        return 'bg-[#5B0A14] text-[#FFE8EB]';
      default:
        return 'bg-[#F4EEED] text-[#524245] border border-[var(--af-border)]';
    }
  }
}
