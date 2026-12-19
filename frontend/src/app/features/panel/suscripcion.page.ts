import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { BillingStatus, PagoSuscripcion, Plan } from '../../core/models/api.models';
import { formatFechaCorta, formatPrecio, getApiErrorMessage } from '../../shared/utils/format.util';

@Component({
  selector: 'app-suscripcion-page',
  standalone: true,
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Mi suscripción</h1>
          <p class="text-sm text-slate-600">
            Pagos seguros tokenizados (PCI-DSS SAQ A · 3D Secure 2) e historial de facturación.
          </p>
        </div>
        <button
          type="button"
          [disabled]="refreshing()"
          (click)="refrescarEstado()"
          class="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {{ refreshing() ? 'Actualizando...' : 'Actualizar estado' }}
        </button>
      </div>

      <!-- Resultado de retorno desde Checkout -->
      @if (checkoutState() === 'success') {
        <div class="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          @if (paymentConfirmed()) {
            <p class="font-bold">¡Pago confirmado y suscripción activada!</p>
            <p class="mt-0.5 text-xs text-emerald-800">
              El webhook firmado de {{ providerLabel() }} confirmó tu cobro y actualizó tu vigencia.
            </p>
          } @else if (pollingWebhook()) {
            <p class="font-bold">¡Pago enviado a verificación segura!</p>
            <p class="mt-0.5 text-xs text-emerald-800">
              Confirmando automáticamente con {{ providerLabel() }}... esto suele tardar unos segundos.
            </p>
          } @else {
            <p class="font-bold">¡Pago enviado a verificación segura!</p>
            <p class="mt-0.5 text-xs text-emerald-800">
              Tu suscripción se activa automáticamente en cuanto el webhook firmado de {{ providerLabel() }} confirma el cobro.
              Podés pulsar «Actualizar estado» en unos segundos.
            </p>
          }
        </div>
      } @else if (checkoutState() === 'cancel') {
        <div class="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
          El proceso de pago fue cancelado. No se realizó ningún cobro.
        </div>
      }

      @if (auth.suscripcion(); as sub) {
        <div class="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
          <div class="grid gap-4 sm:grid-cols-3">
            <div>
              <p class="text-xs font-medium text-slate-500">Estado actual</p>
              <span
                class="mt-1 inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase"
                [class]="estadoBadgeClass(sub.estado)"
              >
                {{ sub.estado }}
              </span>
              @if (sub.cancel_at_period_end) {
                <p class="mt-1 text-xs text-amber-700">Se cancelará al finalizar el periodo.</p>
              }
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

          @if (sub.card_last4 || (billingStatus()?.supportsPortal && sub.provider === 'stripe' && sub.provider_customer_id)) {
            <div class="flex flex-col justify-between gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
              <div class="text-sm text-slate-700">
                <p class="text-xs font-medium text-slate-500">Método de pago guardado (tokenizado)</p>
                <p class="font-semibold uppercase">
                  {{ sub.card_brand ?? 'Tarjeta' }}
                  @if (sub.card_last4) {
                    •••• {{ sub.card_last4 }}
                  }
                </p>
              </div>
              @if (billingStatus()?.supportsPortal && sub.provider === 'stripe' && sub.provider_customer_id) {
                <button
                  type="button"
                  [disabled]="openingPortal()"
                  (click)="abrirPortal()"
                  class="h-10 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  {{ openingPortal() ? 'Abriendo portal...' : 'Administrar tarjeta / facturas' }}
                </button>
              }
            </div>
          }
        </div>
      }

      <!-- Planes -->
      @if (planes().length > 0) {
        <section class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-lg font-semibold text-slate-900">Planes disponibles</h2>
            <div class="flex flex-wrap items-center gap-2">
              @if (billingStatus()?.mode === 'test') {
                <span class="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                  Modo Sandbox
                </span>
              }
              <span class="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                🔒 3D Secure 2 · 0 datos de tarjeta en AgendaFlow
              </span>
            </div>
          </div>

          @if (billingStatusError()) {
            <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <span>
                No se pudo consultar el estado de pagos en el servidor (puede estar iniciando en Render).
              </span>
              <button
                type="button"
                (click)="loadData()"
                class="rounded-md bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-700"
              >
                Reintentar
              </button>
            </div>
          } @else if (billingStatus() && !billingStatus()!.configured) {
            <div class="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              @if (billingStatus()!.provider === 'onvo' && !billingStatus()!.providers.onvo && !billingStatus()!.webhookReady) {
                Faltan <strong>ONVO_SECRET_KEY</strong> y <strong>SUPABASE_SERVICE_ROLE_KEY</strong> en Render para habilitar el cobro con {{ providerLabel() }}.
              } @else if (billingStatus()!.provider === 'onvo' && !billingStatus()!.providers.onvo) {
                Falta configurar <strong>ONVO_SECRET_KEY</strong> en Render para habilitar el cobro con {{ providerLabel() }}.
              } @else if (!billingStatus()!.webhookReady) {
                Falta configurar <strong>SUPABASE_SERVICE_ROLE_KEY</strong> en Render para procesar los webhooks de {{ providerLabel() }}.
              } @else {
                El cobro en línea estará activo apenas se configuren las llaves de {{ providerLabel() }} en Render.
              }
              Mientras tanto, podés usar renovación manual por SINPE Móvil.
            </div>
          }

          <div class="grid gap-4 sm:grid-cols-2">
            @for (plan of planes(); track plan.id) {
              <div class="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5">
                <div>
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

                <button
                  type="button"
                  [disabled]="!billingStatus()?.configured || checkoutPlanId() !== null"
                  (click)="iniciarPago(plan)"
                  class="h-10 w-full rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {{
                    checkoutPlanId() === plan.id
                      ? 'Redirigiendo a pago seguro...'
                      : billingStatus()?.provider === 'stripe'
                        ? 'Pagar con tarjeta (Stripe)'
                        : 'Pagar con tarjeta / SINPE (ONVO Pay)'
                  }}
                </button>
              </div>
            }
          </div>
        </section>
      }

      <!-- Alternativa SINPE manual -->
      <div class="rounded-2xl border border-sky-200 bg-sky-50 p-5 text-sky-950">
        <h2 class="text-base font-bold">Alternativa: SINPE Móvil / transferencia manual</h2>
        <p class="mt-1 text-sm text-sky-900">
          Si preferís pagar sin usar el checkout en línea, realizá la transferencia e indicá el enlace de tu negocio:
          <strong class="font-mono">{{ auth.negocio()?.slug }}</strong>.
        </p>
      </div>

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
                  <p class="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                    <span>{{ pago.planes?.nombre ?? 'Suscripción' }} · {{ pago.metodo.toUpperCase() }}</span>
                    @if (pago.provider && pago.provider !== 'manual') {
                      <span class="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                        {{ pago.provider }}
                      </span>
                    }
                  </p>
                  <p class="text-xs text-slate-500">
                    Periodo: {{ formatFechaCorta(pago.periodo_desde) }} → {{ formatFechaCorta(pago.periodo_hasta) }}
                    @if (pago.referencia) {
                      • Ref: {{ pago.referencia }}
                    }
                  </p>
                </div>
                <p class="text-sm font-bold text-slate-900">
                  {{ formatPrecio(pago.monto, pago.moneda ?? auth.negocio()?.moneda) }}
                </p>
              </div>
            }
          </div>
        }
      </section>
    </div>
  `,
})
export class SuscripcionPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(PanelApiService);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly refreshing = signal(false);
  readonly checkoutPlanId = signal<string | null>(null);
  readonly openingPortal = signal(false);
  readonly checkoutState = signal<'success' | 'cancel' | null>(null);
  readonly billingStatusError = signal(false);
  readonly pollingWebhook = signal(false);
  readonly paymentConfirmed = signal(false);

  readonly billingStatus = signal<BillingStatus | null>(null);
  readonly planes = signal<Plan[]>([]);
  readonly pagos = signal<PagoSuscripcion[]>([]);

  readonly formatPrecio = formatPrecio;
  readonly formatFechaCorta = formatFechaCorta;

  private pollTimer: ReturnType<typeof setTimeout> | null = null;

  readonly providerLabel = computed(() =>
    this.billingStatus()?.provider === 'stripe' ? 'Stripe' : 'ONVO Pay',
  );

  readonly diasRestantes = computed(() => {
    const fin = this.auth.suscripcion()?.fecha_fin;
    if (!fin) return 0;
    const diff = new Date(fin).getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  });

  async ngOnInit(): Promise<void> {
    const state = this.route.snapshot.queryParamMap.get('checkout');
    const prevFechaFin = this.auth.suscripcion()?.fecha_fin ?? null;

    if (state === 'success' || state === 'cancel') {
      this.checkoutState.set(state);
    }

    if (state === 'success') {
      await this.auth.loadMe();
    }

    await this.loadData();

    if (state === 'success') {
      const updatedFechaFin = this.auth.suscripcion()?.fecha_fin ?? null;
      if (prevFechaFin && updatedFechaFin && updatedFechaFin !== prevFechaFin) {
        this.paymentConfirmed.set(true);
      } else {
        this.startWebhookPolling(this.pagos().length, prevFechaFin);
      }
    }
  }

  ngOnDestroy(): void {
    this.clearPollTimer();
  }

  private clearPollTimer(): void {
    if (this.pollTimer !== null) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  async loadData(silent = false): Promise<void> {
    if (!silent) this.loading.set(true);
    try {
      const subId = this.auth.suscripcion()?.id;
      let statusFailed = false;
      const [planes, pagos, status] = await Promise.all([
        this.api.listarPlanes(),
        subId ? this.api.listarPagos(subId) : Promise.resolve([]),
        this.api.obtenerEstadoBilling().catch(() => {
          statusFailed = true;
          return null;
        }),
      ]);
      this.planes.set(planes);
      this.pagos.set(pagos);
      this.billingStatus.set(status);
      this.billingStatusError.set(statusFailed);
    } catch (err) {
      if (!silent) {
        this.toast.error(getApiErrorMessage(err));
      }
    } finally {
      if (!silent) this.loading.set(false);
    }
  }

  async refrescarEstado(): Promise<void> {
    this.refreshing.set(true);
    try {
      await this.auth.loadMe();
      await this.loadData(true);
    } finally {
      this.refreshing.set(false);
    }
  }

  private startWebhookPolling(baselinePagosCount: number, baselineFechaFin: string | null): void {
    this.clearPollTimer();
    this.pollingWebhook.set(true);
    let attempts = 0;
    const maxAttempts = 8;

    const tick = async () => {
      attempts += 1;
      try {
        await this.auth.loadMe();
        const subId = this.auth.suscripcion()?.id;
        if (subId) {
          const pagos = await this.api.listarPagos(subId);
          this.pagos.set(pagos);
        }
        const newFechaFin = this.auth.suscripcion()?.fecha_fin ?? null;
        if (
          this.pagos().length > baselinePagosCount ||
          (baselineFechaFin !== null && newFechaFin !== baselineFechaFin)
        ) {
          this.paymentConfirmed.set(true);
          this.pollingWebhook.set(false);
          this.toast.success('¡Suscripción activada correctamente!');
          return;
        }
      } catch {
        // continuar intentando en caso de error transitorio
      }

      if (attempts >= maxAttempts) {
        this.pollingWebhook.set(false);
        return;
      }
      this.pollTimer = setTimeout(() => {
        void tick();
      }, 3000);
    };

    this.pollTimer = setTimeout(() => {
      void tick();
    }, 3000);
  }

  async iniciarPago(plan: Plan): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg) return;
    this.checkoutPlanId.set(plan.id);
    try {
      const res = await this.api.iniciarCheckout(neg.id, plan.id);
      window.location.href = res.checkoutUrl;
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
      this.checkoutPlanId.set(null);
    }
  }

  async abrirPortal(): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg) return;
    this.openingPortal.set(true);
    try {
      const res = await this.api.abrirPortalBilling(neg.id);
      window.location.href = res.portalUrl;
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
      this.openingPortal.set(false);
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
