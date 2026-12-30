import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { ReportePanel } from '../../core/models/api.models';
import {
  formatPrecio,
  getApiErrorMessage,
  hoyEnZona,
  sumarDiasYyyyMmDd,
} from '../../shared/utils/format.util';
import { AfIconComponent } from '../../shared/components/af-icon.component';

type RangoPreset = '7d' | '30d' | 'mes';

function csvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

@Component({
  selector: 'app-reportes-page',
  standalone: true,
  imports: [FormsModule, RouterLink, AfIconComponent],
  template: `
    <div class="space-y-6">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold text-[#1B1113]">Reportes</h1>
          <p class="text-sm text-[#524245]">
            Ingresos reales, tasa de inasistencia y rendimiento por profesional y servicio.
          </p>
        </div>

        @if (auth.tieneFeature('reportes_completos')) {
          <button
            type="button"
            [disabled]="!reporte() || loading()"
            (click)="exportarCsv()"
            class="af-btn-secondary inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-50"
          >
            <app-icon name="download" sizeClass="h-4 w-4 text-[#8F0417]" />
            <span>Exportar CSV</span>
          </button>
        }
      </div>

      @if (!auth.tieneFeature('reportes_completos')) {
        <div class="af-card space-y-3 rounded-2xl border-[#FFA3AE] bg-[#FFE8EB] p-8 text-center">
          <span class="inline-flex rounded-full bg-[#5B0A14] px-3 py-1 text-[11px] font-bold uppercase text-[#FFE8EB]">
            Plan Profesional
          </span>
          <h2 class="text-xl font-bold text-[#1B1113]">Reportes mensuales y exportación CSV</h2>
          <p class="mx-auto max-w-md text-sm text-[#524245]">
            Medí ingresos reales, tasa de inasistencia y rendimiento por profesional desde el plan Profesional (hasta 7 profesionales activos).
          </p>
          <a
            routerLink="/panel/suscripcion"
            class="af-btn-primary mt-2 inline-flex h-10 items-center justify-center rounded-xl px-5 text-sm font-semibold"
          >
            Mejorar plan en Suscripción
          </a>
        </div>
      } @else {
      <!-- Filtros de rango -->
      <div class="af-card flex flex-col gap-4 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            (click)="aplicarPreset('7d')"
            class="h-9 rounded-lg border px-3 text-xs font-semibold transition-colors"
            [class]="
              preset() === '7d'
                ? 'border-[#E11D3A] bg-[#FFE8EB] text-[#8F0417]'
                : 'border-[var(--af-border-strong)] bg-white text-[#524245] hover:border-[#8F0417]'
            "
          >
            Últimos 7 días
          </button>
          <button
            type="button"
            (click)="aplicarPreset('30d')"
            class="h-9 rounded-lg border px-3 text-xs font-semibold transition-colors"
            [class]="
              preset() === '30d'
                ? 'border-[#E11D3A] bg-[#FFE8EB] text-[#8F0417]'
                : 'border-[var(--af-border-strong)] bg-white text-[#524245] hover:border-[#8F0417]'
            "
          >
            Últimos 30 días
          </button>
          <button
            type="button"
            (click)="aplicarPreset('mes')"
            class="h-9 rounded-lg border px-3 text-xs font-semibold transition-colors"
            [class]="
              preset() === 'mes'
                ? 'border-[#E11D3A] bg-[#FFE8EB] text-[#8F0417]'
                : 'border-[var(--af-border-strong)] bg-white text-[#524245] hover:border-[#8F0417]'
            "
          >
            Mes actual
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <label for="rep-desde" class="sr-only">Desde</label>
          <input
            id="rep-desde"
            type="date"
            [(ngModel)]="desde"
            class="af-input h-9 rounded-lg px-3 font-mono text-xs"
          />
          <span class="text-xs text-[#6E5B5F]">→</span>
          <label for="rep-hasta" class="sr-only">Hasta</label>
          <input
            id="rep-hasta"
            type="date"
            [(ngModel)]="hasta"
            class="af-input h-9 rounded-lg px-3 font-mono text-xs"
          />
          <button
            type="button"
            [disabled]="loading()"
            (click)="cargarPersonalizado()"
            class="af-btn-primary h-9 rounded-lg px-3.5 text-xs font-semibold disabled:opacity-50"
          >
            Aplicar
          </button>
        </div>
      </div>

      @if (loading()) {
        <div class="py-12 text-center text-sm text-[#6E5B5F]">Calculando reportes...</div>
      } @else if (reporte()) {
        @let rep = reporte()!;
        <!-- KPIs -->
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div class="af-card rounded-2xl p-5">
            <p class="text-xs font-medium text-[#6E5B5F]">Ingreso real</p>
            <p class="mt-1.5 font-mono text-2xl font-bold text-[#0F6B4B]">
              {{ formatPrecio(rep.resumen.ingreso_real, auth.negocio()?.moneda) }}
            </p>
            <p class="mt-1 text-[11px] text-[#6E5B5F]">
              Estimado: {{ formatPrecio(rep.resumen.ingreso_estimado, auth.negocio()?.moneda) }}
            </p>
          </div>

          <div class="af-card rounded-2xl p-5">
            <p class="text-xs font-medium text-[#6E5B5F]">Citas completadas</p>
            <p class="mt-1.5 font-mono text-2xl font-bold text-[#1B1113]">
              {{ rep.resumen.completadas }}
            </p>
            <p class="mt-1 text-[11px] text-[#6E5B5F]">
              De {{ rep.resumen.total }} citas ({{ rep.resumen.canceladas }} canceladas)
            </p>
          </div>

          <div class="af-card rounded-2xl p-5">
            <p class="text-xs font-medium text-[#6E5B5F]">Ticket promedio</p>
            <p class="mt-1.5 font-mono text-2xl font-bold text-[#8F0417]">
              {{ formatPrecio(rep.resumen.ticket_promedio, auth.negocio()?.moneda) }}
            </p>
            <p class="mt-1 text-[11px] text-[#6E5B5F]">Por cita completada</p>
          </div>

          <div class="af-card rounded-2xl p-5">
            <p class="text-xs font-medium text-[#6E5B5F]">Tasa de inasistencia</p>
            <p class="mt-1.5 font-mono text-2xl font-bold text-[#1B1113]">
              {{ rep.resumen.tasa_no_asistio }}%
            </p>
            <p class="mt-1 text-[11px] text-[#6E5B5F]">
              {{ rep.resumen.no_asistio }} {{ rep.resumen.no_asistio === 1 ? 'ausencia' : 'ausencias' }}
            </p>
          </div>
        </div>

        <!-- Desgloses -->
        <div class="grid gap-6 lg:grid-cols-2">
          <!-- Por profesional -->
          <section class="af-card overflow-hidden rounded-2xl">
            <div class="border-b border-[var(--af-border)] px-5 py-4">
              <h2 class="text-base font-bold text-[#1B1113]">Por profesional</h2>
            </div>
            @if (rep.por_profesional.length === 0) {
              <p class="px-5 py-8 text-center text-sm text-[#6E5B5F]">
                Sin citas registradas en este periodo.
              </p>
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full min-w-[360px] text-left text-sm">
                  <thead class="border-b border-[var(--af-border)] bg-[#FAF7F6] text-[11px] font-semibold uppercase tracking-wider text-[#6E5B5F]">
                    <tr>
                      <th class="px-5 py-3">Profesional</th>
                      <th class="px-3 py-3 text-right">Completadas</th>
                      <th class="px-3 py-3 text-right">No asistió</th>
                      <th class="px-5 py-3 text-right">Ingreso</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[var(--af-border)]">
                    @for (item of rep.por_profesional; track item.profesional_id) {
                      <tr>
                        <td class="px-5 py-3 font-semibold text-[#1B1113]">{{ item.nombre }}</td>
                        <td class="px-3 py-3 text-right font-mono text-[#524245]">
                          {{ item.completadas }}/{{ item.total_citas }}
                        </td>
                        <td class="px-3 py-3 text-right font-mono text-[#8F0417]">
                          {{ item.no_asistio }}
                        </td>
                        <td class="px-5 py-3 text-right font-mono font-semibold text-[#0F6B4B]">
                          {{ formatPrecio(item.ingreso_real, auth.negocio()?.moneda) }}
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>

          <!-- Por servicio -->
          <section class="af-card overflow-hidden rounded-2xl">
            <div class="border-b border-[var(--af-border)] px-5 py-4">
              <h2 class="text-base font-bold text-[#1B1113]">Por servicio</h2>
            </div>
            @if (rep.por_servicio.length === 0) {
              <p class="px-5 py-8 text-center text-sm text-[#6E5B5F]">
                Sin servicios facturados en este periodo.
              </p>
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full min-w-[340px] text-left text-sm">
                  <thead class="border-b border-[var(--af-border)] bg-[#FAF7F6] text-[11px] font-semibold uppercase tracking-wider text-[#6E5B5F]">
                    <tr>
                      <th class="px-5 py-3">Servicio</th>
                      <th class="px-3 py-3 text-right">Completadas</th>
                      <th class="px-5 py-3 text-right">Ingreso</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[var(--af-border)]">
                    @for (item of rep.por_servicio; track item.servicio_nombre) {
                      <tr>
                        <td class="px-5 py-3 font-semibold text-[#1B1113]">
                          {{ item.servicio_nombre }}
                        </td>
                        <td class="px-3 py-3 text-right font-mono text-[#524245]">
                          {{ item.completadas }}/{{ item.total_citas }}
                        </td>
                        <td class="px-5 py-3 text-right font-mono font-semibold text-[#0F6B4B]">
                          {{ formatPrecio(item.ingreso_real, auth.negocio()?.moneda) }}
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>
        </div>

        <!-- Actividad diaria -->
        @if (rep.por_dia.length > 0) {
          <section class="af-card overflow-hidden rounded-2xl">
            <div class="border-b border-[var(--af-border)] px-5 py-4">
              <h2 class="text-base font-bold text-[#1B1113]">Actividad por día</h2>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full min-w-[360px] text-left text-sm">
                <thead class="border-b border-[var(--af-border)] bg-[#FAF7F6] text-[11px] font-semibold uppercase tracking-wider text-[#6E5B5F]">
                  <tr>
                    <th class="px-5 py-3">Fecha</th>
                    <th class="px-3 py-3 text-right">Citas</th>
                    <th class="px-3 py-3 text-right">Completadas</th>
                    <th class="px-5 py-3 text-right">Ingreso real</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[var(--af-border)]">
                  @for (d of rep.por_dia; track d.fecha) {
                    <tr>
                      <td class="px-5 py-2.5 font-mono text-xs font-medium text-[#1B1113]">
                        {{ d.fecha }}
                      </td>
                      <td class="px-3 py-2.5 text-right font-mono text-[#524245]">
                        {{ d.total_citas }}
                      </td>
                      <td class="px-3 py-2.5 text-right font-mono text-[#524245]">
                        {{ d.completadas }}
                      </td>
                      <td class="px-5 py-2.5 text-right font-mono font-semibold text-[#0F6B4B]">
                        {{ formatPrecio(d.ingreso_real, auth.negocio()?.moneda) }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        }
      }
      }
    </div>
  `,
})
export class ReportesPage implements OnInit {
  private readonly api = inject(PanelApiService);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly preset = signal<RangoPreset | null>('30d');
  readonly reporte = signal<ReportePanel | null>(null);

  desde = '';
  hasta = '';

  readonly formatPrecio = formatPrecio;

  async ngOnInit(): Promise<void> {
    if (!this.auth.tieneFeature('reportes_completos')) {
      this.loading.set(false);
      return;
    }
    await this.aplicarPreset('30d');
  }

  async aplicarPreset(tipo: RangoPreset): Promise<void> {
    const hoy = hoyEnZona(this.auth.negocio()?.zona_horaria);
    this.preset.set(tipo);
    this.hasta = hoy;
    if (tipo === '7d') {
      this.desde = sumarDiasYyyyMmDd(hoy, -6);
    } else if (tipo === '30d') {
      this.desde = sumarDiasYyyyMmDd(hoy, -29);
    } else {
      this.desde = `${hoy.slice(0, 7)}-01`;
    }
    await this.load();
  }

  async cargarPersonalizado(): Promise<void> {
    this.preset.set(null);
    await this.load();
  }

  async load(): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg || !this.desde || !this.hasta) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    try {
      this.reporte.set(await this.api.obtenerReporte(neg.id, this.desde, this.hasta));
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  exportarCsv(): void {
    const rep = this.reporte();
    if (!rep) return;

    const rows: string[] = [
      `Reporte AgendaFlow (${this.desde} a ${this.hasta})`,
      '',
      'RESUMEN',
      'Métrica,Valor',
      `Total citas,${rep.resumen.total}`,
      `Completadas,${rep.resumen.completadas}`,
      `Canceladas,${rep.resumen.canceladas}`,
      `No asistió,${rep.resumen.no_asistio}`,
      `Tasa no asistió (%),${rep.resumen.tasa_no_asistio}`,
      `Ingreso estimado,${rep.resumen.ingreso_estimado}`,
      `Ingreso real,${rep.resumen.ingreso_real}`,
      `Ticket promedio,${rep.resumen.ticket_promedio}`,
      '',
      'POR PROFESIONAL',
      'Profesional,Total citas,Completadas,No asistió,Ingreso real',
      ...rep.por_profesional.map((p) =>
        [p.nombre, p.total_citas, p.completadas, p.no_asistio, p.ingreso_real].map(csvCell).join(','),
      ),
      '',
      'POR SERVICIO',
      'Servicio,Total citas,Completadas,Ingreso real',
      ...rep.por_servicio.map((s) =>
        [s.servicio_nombre, s.total_citas, s.completadas, s.ingreso_real].map(csvCell).join(','),
      ),
      '',
      'POR DIA',
      'Fecha,Total citas,Completadas,Ingreso real',
      ...rep.por_dia.map((d) =>
        [d.fecha, d.total_citas, d.completadas, d.ingreso_real].map(csvCell).join(','),
      ),
    ];

    // BOM UTF-8 para que Excel abra acentos correctamente
    const blob = new Blob([`\uFEFF${rows.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reporte-${this.auth.negocio()?.slug ?? 'agendaflow'}-${this.desde}-a-${this.hasta}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    this.toast.success('Reporte CSV descargado');
  }
}
