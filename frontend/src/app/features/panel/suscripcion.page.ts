import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { PagoSuscripcion, Plan } from '../../core/models/api.models';
import { formatFechaCorta, formatPrecio, getApiErrorMessage } from '../../shared/utils/format.util';

@Component({
  selector: 'app-suscripcion-page',
  standalone: true,
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Mi suscripción</h1>
        <p class="text-sm text-slate-600">Estado de tu plan, vencimiento e historial de pagos.</p>
      </div>

      @if (auth.suscripcion(); as sub) {
        <div class="grid gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:grid-cols-3">
          <div>
            <p class="text-xs font-medium text-slate-500">Estado actual</p>
            <span
              class="mt-1 inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase"
              [class]="estadoBadgeClass(sub.estado)"
            >
              {{ sub.estado }}
            </span>
          </div>
          <div>
            <p class="text-xs font-medium text-slate-500">Vence el</p>
            <p class="mt-1 text-lg font-bold text-slate-900">
              {{ formatFechaCorta(sub.fecha_fin, auth.negocio()?.zona_horaria) }}
            </p>
          </div>
          <div>
            <p class="text-xs font-medium text-slate-500">Días restantes</p>
            <p class="mt-1 text-lg font-bold text-slate-900">
              {{ diasRestantes() }} {{ diasRestantes() === 1 ? 'día' : 'días' }}
            </p>
          </div>
        </div>
      }

      <!-- Instrucciones SINPE -->
      <div class="rounded-2xl border border-sky-200 bg-sky-50 p-5 text-sky-950">
        <h2 class="text-base font-bold">Renovación por SINPE Móvil</h2>
        <p class="mt-1 text-sm text-sky-900">
          Para activar o renovar tu suscripción, realizá el pago por SINPE Móvil y enviá el comprobante
          indicando el enlace de tu negocio:
          <strong class="font-mono">{{ auth.negocio()?.slug }}</strong>.
        </p>
        <p class="mt-2 text-xs text-sky-800">
          Una vez verificado el pago, tu cuenta se activa de inmediato sin perder ninguna cita ni configuración.
        </p>
      </div>

      <!-- Planes -->
      @if (planes().length > 0) {
        <section class="space-y-3">
          <h2 class="text-lg font-semibold text-slate-900">Planes disponibles</h2>
          <div class="grid gap-4 sm:grid-cols-2">
            @for (plan of planes(); track plan.id) {
              <div class="rounded-2xl border border-slate-200 bg-white p-5">
                <div class="flex items-center justify-between">
                  <h3 class="font-bold text-slate-900">{{ plan.nombre }}</h3>
                  @if (auth.suscripcion()?.plan_id === plan.id) {
                    <span class="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-medium text-white">
                      Actual
                    </span>
                  }
                </div>
                <p class="mt-2 text-2xl font-extrabold text-slate-900">
                  {{ formatPrecio(plan.precio, plan.moneda) }}
                  <span class="text-sm font-normal text-slate-500">
                    / {{ plan.duracion_dias >= 360 ? 'año' : 'mes' }}
                  </span>
                </p>
                <p class="mt-2 text-xs text-slate-600">
                  Hasta {{ plan.max_profesionales ?? 'múltiples' }} profesionales y citas ilimitadas.
                </p>
              </div>
            }
          </div>
        </section>
      }

      <!-- Historial de pagos -->
      <section class="space-y-3">
        <h2 class="text-lg font-semibold text-slate-900">Historial de pagos</h2>
        @if (loading()) {
          <div class="py-8 text-center text-sm text-slate-500">Cargando pagos...</div>
        } @else if (pagos().length === 0) {
          <div class="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-sm text-slate-500">
            No hay pagos registrados todavía.
          </div>
        } @else {
          <div class="space-y-2.5">
            @for (pago of pagos(); track pago.id) {
              <div class="flex flex-col justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
                <div>
                  <p class="text-sm font-semibold text-slate-900">
                    {{ pago.planes?.nombre ?? 'Suscripción' }} · {{ pago.metodo.toUpperCase() }}
                  </p>
                  <p class="text-xs text-slate-500">
                    Periodo: {{ formatFechaCorta(pago.periodo_desde) }} → {{ formatFechaCorta(pago.periodo_hasta) }}
                    @if (pago.referencia) {
                      • Ref: {{ pago.referencia }}
                    }
                  </p>
                </div>
                <p class="text-sm font-bold text-slate-900">
                  {{ formatPrecio(pago.monto, auth.negocio()?.moneda) }}
                </p>
              </div>
            }
          </div>
        }
      </section>
    </div>
  `,
})
export class SuscripcionPage implements OnInit {
  private readonly api = inject(PanelApiService);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly planes = signal<Plan[]>([]);
  readonly pagos = signal<PagoSuscripcion[]>([]);

  readonly formatPrecio = formatPrecio;
  readonly formatFechaCorta = formatFechaCorta;

  readonly diasRestantes = computed(() => {
    const fin = this.auth.suscripcion()?.fecha_fin;
    if (!fin) return 0;
    const diff = new Date(fin).getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  });

  async ngOnInit(): Promise<void> {
    try {
      const subId = this.auth.suscripcion()?.id;
      const [planes, pagos] = await Promise.all([
        this.api.listarPlanes(),
        subId ? this.api.listarPagos(subId) : Promise.resolve([]),
      ]);
      this.planes.set(planes);
      this.pagos.set(pagos);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  estadoBadgeClass(estado: string): string {
    switch (estado) {
      case 'activa':
        return 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200';
      case 'trial':
        return 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200';
      case 'vencida':
      case 'suspendida':
        return 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  }
}
