import { HttpClient } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../core/config/environment';
import { AuthService } from '../../core/services/auth.service';
import type { CitaPanel, ResumenPanel } from '../../core/models/api.models';
import { formatHoraLocal, formatPrecio, hoyEnZona } from '../../shared/utils/format.util';

@Component({
  selector: 'app-panel-hoy-page',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="space-y-6">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Agenda de hoy</h1>
          <p class="text-sm text-slate-600">{{ hoy() }} · {{ auth.negocio()?.nombre }}</p>
        </div>
        @if (auth.negocioOperativo()) {
          <a
            routerLink="/panel/citas/nueva"
            class="inline-flex h-10 items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800"
          >
            + Nueva cita
          </a>
        }
      </div>

      @if (loading()) {
        <div class="py-12 text-center text-sm text-slate-500">Cargando agenda...</div>
      } @else {
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div class="rounded-2xl border border-slate-200 bg-white p-4">
            <p class="text-xs font-medium text-slate-500">Citas hoy</p>
            <p class="mt-1 text-2xl font-bold text-slate-900">{{ resumen()?.total ?? 0 }}</p>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-4">
            <p class="text-xs font-medium text-slate-500">Confirmadas</p>
            <p class="mt-1 text-2xl font-bold text-sky-700">{{ resumen()?.confirmadas ?? 0 }}</p>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-4">
            <p class="text-xs font-medium text-slate-500">Completadas</p>
            <p class="mt-1 text-2xl font-bold text-emerald-700">{{ resumen()?.completadas ?? 0 }}</p>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-4">
            <p class="text-xs font-medium text-slate-500">Ingreso estimado</p>
            <p class="mt-1 text-xl font-bold text-slate-900">
              {{ formatPrecio(resumen()?.ingreso_estimado ?? 0, auth.negocio()?.moneda) }}
            </p>
          </div>
        </div>

        <section class="space-y-3">
          <h2 class="text-lg font-semibold text-slate-900">Próximas citas</h2>
          @if (citas().length === 0) {
            <div class="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
              <p class="font-semibold text-slate-900">Sin citas próximas</p>
              <p class="mt-1 text-sm text-slate-500">
                Compartí el enlace de tu portal público para recibir reservas.
              </p>
            </div>
          } @else {
            <div class="space-y-2.5">
              @for (cita of citas(); track cita.id) {
                <div class="flex flex-col justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
                  <div>
                    <p class="text-sm font-semibold text-slate-900">
                      {{ formatHoraLocal(cita.inicio_ts, auth.negocio()?.zona_horaria) }} ·
                      {{ cita.clientes?.nombre ?? 'Cliente' }}
                      <span class="ml-1 rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">
                        {{ cita.estado }}
                      </span>
                    </p>
                    <p class="text-sm text-slate-600">
                      {{ cita.servicio_nombre_snapshot }} · con {{ cita.profesionales?.nombre ?? 'Profesional' }}
                    </p>
                  </div>
                  <p class="text-sm font-semibold text-slate-900">
                    {{ formatPrecio(cita.precio_congelado, auth.negocio()?.moneda) }}
                  </p>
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
  private readonly http = inject(HttpClient);
  readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly hoy = signal(hoyEnZona());
  readonly resumen = signal<ResumenPanel | null>(null);
  readonly citas = signal<CitaPanel[]>([]);

  readonly formatPrecio = formatPrecio;
  readonly formatHoraLocal = formatHoraLocal;

  async ngOnInit(): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg) {
      this.loading.set(false);
      return;
    }

    const fecha = hoyEnZona(neg.zona_horaria);
    this.hoy.set(fecha);

    try {
      const [resumen, citas] = await Promise.all([
        firstValueFrom(
          this.http.get<ResumenPanel>(`${environment.apiUrl}/panel/resumen`, {
            params: { negocioId: neg.id, fecha },
          }),
        ),
        firstValueFrom(
          this.http.get<CitaPanel[]>(`${environment.apiUrl}/panel/citas`, {
            params: {
              negocioId: neg.id,
              desde: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
            },
          }),
        ),
      ]);
      this.resumen.set(resumen);
      this.citas.set(citas);
    } finally {
      this.loading.set(false);
    }
  }
}
