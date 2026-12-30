import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import type {
  BillingStatus,
  PagoSuscripcion,
  Plan,
} from '../../core/models/api.models';
import { formatFechaCorta, formatPrecio, getApiErrorMessage } from '../../shared/utils/format.util';
import { AfIconComponent } from '../../shared/components/af-icon.component';

interface OnvoPayInstance {
  render(selector: string): void;
}

interface OnvoGlobal {
  pay(config: {
    publicKey: string;
    paymentIntentId: string;
    paymentType: 'one_time' | 'subscription';
    customerId?: string;
    onSuccess?: (data: unknown) => void;
    onError?: (data: { message?: string; details?: { card?: string } }) => void;
  }): OnvoPayInstance;
}

declare global {
  interface Window {
    onvo?: OnvoGlobal;
  }
}

let onvoSdkLoadPromise: Promise<void> | null = null;

function ensureOnvoSdkLoaded(): Promise<void> {
  if (typeof window !== 'undefined' && window.onvo) {
    return Promise.resolve();
  }
  if (onvoSdkLoadPromise) {
    return onvoSdkLoadPromise;
  }
  onvoSdkLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://sdk.onvopay.com/sdk.js"]',
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('No se pudo cargar el SDK de ONVO Pay.')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://sdk.onvopay.com/sdk.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      onvoSdkLoadPromise = null;
      reject(new Error('No se pudo cargar el SDK seguro de ONVO Pay.'));
    };
    document.head.appendChild(script);
  });
  return onvoSdkLoadPromise;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

@Component({
  selector: 'app-suscripcion-page',
  standalone: true,
  imports: [RouterLink, AfIconComponent],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-[#1B1113]">Mi suscripción</h1>
          <p class="text-sm text-[#524245]">
            Gestioná tu plan, renovaciones e historial de pagos en un solo lugar.
          </p>
        </div>
        <button
          type="button"
          [disabled]="refreshing()"
          (click)="refrescarEstado()"
          class="af-btn-secondary inline-flex h-9 items-center justify-center rounded-lg px-3.5 text-xs font-semibold disabled:opacity-50"
        >
          {{ refreshing() ? 'Actualizando...' : 'Actualizar estado' }}
        </button>
      </div>

      <!-- Resultado de retorno / confirmación de webhook -->
      @if (paymentConfirmed()) {
        <div class="rounded-2xl border border-[#B6DFD0] bg-[#EAF6F1] p-4 text-sm text-[#0F6B4B]">
          <p class="font-bold">¡Pago confirmado y suscripción activada!</p>
          <p class="mt-0.5 text-xs">
            El webhook firmado de {{ providerLabel() }} confirmó tu cobro y actualizó tu vigencia.
          </p>
        </div>
      } @else if (checkoutState() === 'success' || pollingWebhook()) {
        <div class="rounded-2xl border border-[#CBD5E1] bg-[#F1F5F9] p-4 text-sm text-[#1C242B]">
          <p class="font-bold">¡Pago enviado a verificación segura!</p>
          <p class="mt-0.5 text-xs text-[#475569]">
            @if (pollingWebhook()) {
              Confirmando automáticamente con {{ providerLabel() }}...
              @if (lastIntentStatus()) {
                <span>Estado actual en {{ providerLabel() }}: <strong class="font-mono text-[#1C242B]">{{ lastIntentStatus() }}</strong>.</span>
              } @else {
                <span>Esto suele tardar entre 5 y 20 segundos.</span>
              }
            } @else {
              Tu suscripción se activa automáticamente en cuanto {{ providerLabel() }} confirma el cobro.
              @if (lastIntentStatus()) {
                <span>Último estado: <strong class="font-mono text-[#1C242B]">{{ lastIntentStatus() }}</strong>.</span>
              }
              Podés pulsar «Actualizar estado» en unos segundos.
            }
          </p>
        </div>
      } @else if (checkoutState() === 'cancel') {
        <div class="af-card rounded-2xl p-4 text-sm text-[#524245]">
          El proceso de pago fue cancelado. No se realizó ningún cobro.
        </div>
      }

      <!-- Alertas de configuración de backend -->
      @if (billingStatusError()) {
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F2D39C] bg-[#FEF6E7] p-3 text-xs text-[#92400E]">
          <span>
            No se pudo consultar el estado de pagos en el servidor (puede estar iniciando en Render).
          </span>
          <button
            type="button"
            (click)="loadData()"
            class="rounded-md bg-[#92400E] px-2.5 py-1 font-semibold text-white transition-colors hover:bg-[#78350F]"
          >
            Reintentar
          </button>
        </div>
      } @else if (billingStatus() && !billingStatus()!.configured) {
        <div class="rounded-xl border border-[#F2D39C] bg-[#FEF6E7] p-3 text-xs text-[#92400E]">
          @if (billingStatus()!.provider === 'onvo' && !billingStatus()!.providers.onvo && !billingStatus()!.webhookReady) {
            Faltan <strong class="font-mono text-[#78350F]">ONVO_SECRET_KEY</strong> y <strong class="font-mono text-[#78350F]">SUPABASE_SERVICE_ROLE_KEY</strong> en Render para habilitar el cobro con {{ providerLabel() }}.
          } @else if (billingStatus()!.provider === 'onvo' && !billingStatus()!.providers.onvo) {
            Falta configurar <strong class="font-mono text-[#78350F]">ONVO_SECRET_KEY</strong> en Render para habilitar el cobro con {{ providerLabel() }}.
          } @else if (!billingStatus()!.webhookReady) {
            Falta configurar <strong class="font-mono text-[#78350F]">SUPABASE_SERVICE_ROLE_KEY</strong> en Render para procesar los webhooks de {{ providerLabel() }}.
          } @else {
            El cobro en línea estará activo apenas se configuren las llaves de {{ providerLabel() }} en Render.
          }
        </div>
      }

      <!-- Split Billing Layout (Opción 1 · Grafito Azulado + Esmeralda + Rubí solo en CTA) -->
      <div class="grid gap-6 xl:grid-cols-12 xl:items-start">
        <!-- Columna izquierda: Membresía, Planes e Historial -->
        <div class="min-w-0 space-y-6 xl:col-span-7">
          @if (auth.suscripcion(); as sub) {
            <section class="rounded-2xl bg-gradient-to-br from-[#1C242B] to-[#28343F] p-5 text-white shadow-sm sm:p-6">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-xs font-medium text-[#9FB0C0]">Plan actual</p>
                  <h2 class="mt-0.5 truncate text-xl font-bold tracking-tight text-white">
                    {{ auth.plan()?.nombre ?? 'Suscripción activa' }}
                  </h2>
                  @if (sub.cancel_at_period_end) {
                    <p class="mt-1 text-xs font-medium text-amber-200">
                      Se cancelará al finalizar el periodo.
                    </p>
                  }
                </div>
                <span
                  class="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide"
                  [class]="estadoBadgeOnDarkClass(sub.estado)"
                >
                  <span class="h-1.5 w-1.5 rounded-full bg-current"></span>
                  {{ sub.estado }}
                </span>
              </div>

              <div class="mt-5 grid grid-cols-2 gap-4 border-t border-white/10 pt-4 sm:grid-cols-3">
                <div>
                  <p class="text-[11px] text-[#9FB0C0]">Próxima renovación</p>
                  <p class="mt-0.5 font-mono text-sm font-semibold text-white sm:text-[15px]">
                    {{ formatFechaCorta(sub.fecha_fin, auth.negocio()?.zona_horaria) }}
                  </p>
                </div>
                <div>
                  <p class="text-[11px] text-[#9FB0C0]">Días restantes</p>
                  <p class="mt-0.5 font-mono text-sm font-semibold text-white sm:text-[15px]">
                    {{ diasRestantes() }} {{ diasRestantes() === 1 ? 'día' : 'días' }}
                  </p>
                </div>
                <div class="col-span-2 sm:col-span-1">
                  <p class="text-[11px] text-[#9FB0C0]">Último método</p>
                  <p class="mt-0.5 font-mono text-sm font-semibold uppercase text-white sm:text-[15px]">
                    @if (sub.card_last4) {
                      {{ sub.card_brand ?? 'Tarjeta' }} •••• {{ sub.card_last4 }}
                    } @else {
                      {{ providerLabel() }}
                    }
                  </p>
                </div>
              </div>

              <div class="mt-4 space-y-1.5">
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span class="text-[#CBD5E1]">Uso del equipo</span>
                  <span class="font-mono font-semibold text-white">
                    {{ auth.uso().profesionalesActivos }}
                    @if (auth.uso().maxProfesionales !== null) {
                      / {{ auth.uso().maxProfesionales }}
                    }
                    profesionales activos
                  </span>
                </div>
                @if (auth.uso().maxProfesionales !== null) {
                  <div class="h-1.5 overflow-hidden rounded-full bg-white/15">
                    <div
                      class="h-full rounded-full transition-[width] duration-300"
                      [class]="porcentajeUsoEquipo() >= 100 ? 'bg-[#F59E0B]' : 'bg-[#34D399]'"
                      [style.width.%]="porcentajeUsoEquipo()"
                    ></div>
                  </div>
                }
              </div>

              @if (billingStatus()?.supportsPortal && sub.provider === 'stripe' && sub.provider_customer_id) {
                <div class="mt-4 border-t border-white/10 pt-3.5 text-right">
                  <button
                    type="button"
                    [disabled]="openingPortal()"
                    (click)="abrirPortal()"
                    class="inline-flex h-9 items-center justify-center rounded-lg border border-white/25 bg-white/10 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/15 disabled:opacity-50"
                  >
                    {{ openingPortal() ? 'Abriendo portal...' : 'Administrar tarjeta / facturas' }}
                  </button>
                </div>
              }
            </section>
          }

          <!-- Planes como radio-cards horizontales -->
          @if (planes().length > 0) {
            <section class="space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <h2 class="text-base font-bold text-[#1B1113]">Cambiar o renovar plan</h2>
                <div class="inline-flex rounded-xl border border-[#D8E1E8] bg-[#EBF0F4] p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    (click)="cambiarCiclo('mensual')"
                    class="rounded-lg px-3 py-1.5 transition-colors"
                    [class]="
                      cicloSeleccionado() === 'mensual'
                        ? 'bg-white text-[#1C242B] shadow-xs'
                        : 'text-[#4A5B6B] hover:text-[#1C242B]'
                    "
                  >
                    Mensual
                  </button>
                  <button
                    type="button"
                    (click)="cambiarCiclo('anual')"
                    class="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 transition-colors"
                    [class]="
                      cicloSeleccionado() === 'anual'
                        ? 'bg-white text-[#1C242B] shadow-xs'
                        : 'text-[#4A5B6B] hover:text-[#1C242B]'
                    "
                  >
                    <span>Anual</span>
                    <span class="font-bold text-[#0F6B4B]">-17%</span>
                  </button>
                </div>
              </div>

              <div class="space-y-2.5">
                @for (plan of planesVisibles(); track plan.id) {
                  @let selected = selectedPlanId() === plan.id;
                  @let excedente = downgradeExcedente(plan);
                  @let ahorro = ahorroAnual(plan);
                  <button
                    type="button"
                    (click)="seleccionarPlan(plan)"
                    class="flex w-full items-center gap-3.5 rounded-2xl border p-4 text-left transition-colors sm:gap-4 sm:px-5"
                    [class]="
                      selected
                        ? 'border-[#1C242B] bg-white ring-2 ring-[#1C242B]/10'
                        : excedente > 0
                          ? 'border-[var(--af-border)] bg-[#FCFAF9] hover:border-[#94A3B8]'
                          : 'border-[var(--af-border)] bg-white hover:border-[#64748B]'
                    "
                  >
                    <span
                      class="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border-2 transition-colors"
                      [class]="selected ? 'border-[#1C242B]' : 'border-[#CBD5E1]'"
                      aria-hidden="true"
                    >
                      @if (selected) {
                        <span class="h-2 w-2 rounded-full bg-[#1C242B]"></span>
                      }
                    </span>

                    <div class="min-w-0 flex-1">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="text-sm font-bold text-[#1B1113] sm:text-[15px]">
                          {{ nombreCortoPlan(plan) }}
                        </span>
                        @if (plan.tier === 'profesional') {
                          <span class="rounded-full bg-[#EEF2F5] px-2 py-0.5 text-[10px] font-bold text-[#1C242B]">
                            Más elegido
                          </span>
                        }
                        @if (auth.suscripcion()?.plan_id === plan.id) {
                          <span class="rounded-full border border-[#B6DFD0] bg-[#EAF6F1] px-2 py-0.5 text-[10px] font-semibold text-[#0F6B4B]">
                            Actual
                          </span>
                        }
                        @if (ahorro) {
                          <span class="rounded-full bg-[#EAF6F1] px-2 py-0.5 text-[10px] font-semibold text-[#0F6B4B]">
                            Ahorrás {{ formatPrecio(ahorro.monto, plan.moneda) }}
                          </span>
                        }
                      </div>

                      <p class="mt-1 text-xs leading-relaxed text-[#524245]">
                        Hasta <strong class="font-mono text-[#1C242B]">{{ plan.max_profesionales ?? 'múltiples' }}</strong> prof. · {{ resumenPlan(plan) }}
                      </p>

                      @if (excedente > 0) {
                        <p class="mt-1.5 inline-flex items-center rounded-md border border-[#F2D39C] bg-[#FEF6E7] px-2 py-0.5 text-[11px] font-semibold text-[#92400E]">
                          Excede tu equipo actual por {{ excedente }}
                          {{ excedente === 1 ? 'profesional' : 'profesionales' }}
                        </p>
                      }
                    </div>

                    <div class="shrink-0 text-right">
                      <p class="font-mono text-base font-bold text-[#1C242B] sm:text-lg">
                        {{ formatPrecio(plan.precio, plan.moneda) }}
                      </p>
                      <p class="text-[11px] text-[#6E5B5F]">
                        {{ plan.duracion_dias >= 360 ? 'por año' : 'por mes' }}
                      </p>
                    </div>
                  </button>
                }
              </div>
            </section>
          }

          <!-- Historial de pagos -->
          <section class="af-card overflow-hidden rounded-2xl">
            <div class="flex items-center justify-between border-b border-[var(--af-border)] px-5 py-3.5">
              <h2 class="text-sm font-bold text-[#1B1113]">Historial de pagos</h2>
              @if (pagos().length > 0) {
                <span class="font-mono text-xs text-[#6E5B5F]">
                  {{ pagos().length }} {{ pagos().length === 1 ? 'registro' : 'registros' }}
                </span>
              }
            </div>

            @if (loading()) {
              <div class="py-8 text-center text-sm text-[#6E5B5F]">Cargando pagos...</div>
            } @else if (pagos().length === 0) {
              <div class="px-5 py-8 text-center text-sm text-[#524245]">
                No hay pagos registrados todavía.
              </div>
            } @else {
              <div class="divide-y divide-[var(--af-border)]">
                @for (pago of pagos(); track pago.id) {
                  <div class="flex flex-col justify-between gap-2.5 px-5 py-3.5 sm:flex-row sm:items-center">
                    <div class="min-w-0">
                      <p class="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#1B1113]">
                        <span>{{ pago.planes?.nombre ?? 'Suscripción' }}</span>
                        @if (pago.provider && pago.provider !== 'manual') {
                          <span class="rounded border border-[#DCE4EC] bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#334155]">
                            {{ pago.provider }}
                          </span>
                        }
                      </p>
                      <p class="truncate font-mono text-[11px] text-[#64748B]">
                        {{ formatFechaCorta(pago.created_at) }} · {{ pago.metodo.toUpperCase() }}
                        @if (pago.referencia) {
                          · {{ pago.referencia }}
                        }
                      </p>
                    </div>
                    <div class="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                      <p class="font-mono text-sm font-bold text-[#1C242B]">
                        {{ formatPrecio(pago.monto, pago.moneda ?? auth.negocio()?.moneda) }}
                      </p>
                      <button
                        type="button"
                        (click)="imprimirComprobante(pago)"
                        class="af-btn-secondary inline-flex h-8 items-center rounded-lg px-2.5 text-xs font-semibold"
                      >
                        Recibo
                      </button>
                    </div>
                  </div>
                }
              </div>
            }
          </section>
        </div>

        <!-- Columna derecha: Resumen y pago (sticky en escritorio) -->
        @if (selectedPlan(); as plan) {
          @let ahorroPlan = ahorroAnual(plan);
          @let excedentePlan = downgradeExcedente(plan);
          <aside class="af-card space-y-5 rounded-2xl p-5 sm:p-6 xl:sticky xl:top-6 xl:col-span-5">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 class="text-base font-bold text-[#1B1113]">Resumen y pago</h2>
                <p class="mt-0.5 text-xs text-[#524245]">
                  Los días vigentes se suman automáticamente al renovar.
                </p>
              </div>
              @if (billingStatus()?.mode === 'test') {
                <span class="rounded-full border border-[#F2D39C] bg-[#FEF6E7] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
                  Modo Sandbox
                </span>
              }
            </div>

            @if (excedentePlan > 0) {
              <div class="space-y-2.5 rounded-xl border border-[#F2D39C] bg-[#FEF6E7] p-3.5 text-xs text-[#92400E]">
                <p class="font-bold text-[#78350F]">No podés bajar a {{ plan.nombre }} todavía</p>
                <p class="leading-relaxed">
                  Tenés <strong class="font-mono">{{ auth.uso().profesionalesActivos }}</strong> profesionales activos y este plan permite hasta
                  <strong class="font-mono">{{ plan.max_profesionales }}</strong>.
                  Desactivá <strong class="font-mono">{{ excedentePlan }}</strong> antes de pagar.
                </p>
                <a
                  routerLink="/panel/profesionales"
                  class="inline-flex h-8 items-center justify-center rounded-lg border border-[#D97706]/30 bg-white px-3 font-semibold text-[#92400E] transition-colors hover:bg-[#FFFBEB]"
                >
                  Ir a Profesionales
                </a>
              </div>
            }

            <!-- Desglose -->
            <div class="space-y-2.5 border-y border-[var(--af-border)] py-4 text-sm">
              <div class="flex items-center justify-between gap-3 text-[#524245]">
                <span>Plan elegido</span>
                <strong class="text-right font-semibold text-[#1B1113]">{{ plan.nombre }}</strong>
              </div>
              <div class="flex items-center justify-between gap-3 text-[#524245]">
                <span>Duración</span>
                <strong class="font-mono text-[#1B1113]">{{ plan.duracion_dias }} días</strong>
              </div>
              <div class="flex items-center justify-between gap-3 text-[#524245]">
                <span>Nueva fecha de corte</span>
                <strong class="font-mono text-[#1B1113]">{{ nuevaFechaCorte(plan) }}</strong>
              </div>
              @if (ahorroPlan) {
                <div class="flex items-center justify-between gap-3 text-[#0F6B4B]">
                  <span>Ahorro anual</span>
                  <strong class="font-mono">-{{ formatPrecio(ahorroPlan.monto, plan.moneda) }}</strong>
                </div>
              }
              <div class="flex items-baseline justify-between gap-3 border-t border-dashed border-[var(--af-border-strong)] pt-3">
                <span class="font-bold text-[#1B1113]">Total a pagar</span>
                <span class="font-mono text-xl font-bold text-[#1C242B]">
                  {{ formatPrecio(plan.precio, plan.moneda) }}
                </span>
              </div>
            </div>

            <!-- Pago exclusivo con tarjeta vía ONVO Pay -->
            <div class="space-y-3" [class]="excedentePlan > 0 ? 'pointer-events-none opacity-55' : ''">
              <div class="flex items-center justify-between gap-2">
                <p class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C242B]">
                  <app-icon name="card" sizeClass="h-4 w-4 text-[#475569]" />
                  <span>Tarjeta de crédito o débito (Visa / Mastercard)</span>
                </p>
              </div>

              @if (billingStatus()?.mode === 'test') {
                <div class="rounded-xl border border-[#F2D39C] bg-[#FEF6E7] p-3 text-xs leading-relaxed text-[#92400E]">
                  <strong>Sandbox:</strong> Visa aprobada
                  <code class="rounded bg-white px-1 py-0.5 font-mono text-[#78350F]">4242 4242 4242 4242</code> ·
                  3DS <code class="rounded bg-white px-1 py-0.5 font-mono text-[#78350F]">4000 0000 0000 3220</code>.
                </div>
              }

              @if (billingStatus()?.onvoPublishableKeyReady && billingStatus()?.configured) {
                <div class="space-y-3">
                  @if (!cardWidgetMounted()) {
                    <div class="rounded-xl border border-[#DCE4EC] bg-[#F8FAFC] p-3.5 text-xs leading-relaxed text-[#475569]">
                      Se abrirá el formulario seguro de tarjeta de <strong class="text-[#1C242B]">{{ providerLabel() }}</strong> (número, vencimiento y CVC) sin salir de esta pantalla.
                    </div>
                    <button
                      type="button"
                      [disabled]="loadingCardWidget()"
                      (click)="cargarFormularioTarjeta()"
                      class="af-btn-primary h-11 w-full rounded-xl text-sm"
                    >
                      {{
                        loadingCardWidget()
                          ? 'Cargando formulario seguro...'
                          : 'Pagar ' + formatPrecio(plan.precio, plan.moneda) + ' con tarjeta'
                      }}
                    </button>
                  }
                  <div
                    id="onvo-card-container"
                    class="rounded-xl border border-[var(--af-border-strong)] bg-white p-4 text-[#1C242B]"
                    [class.hidden]="!cardWidgetMounted()"
                  ></div>
                  @if (cardWidgetMounted()) {
                    <p class="flex items-start gap-1.5 text-[11px] text-[#64748B]">
                      <app-icon name="lock" sizeClass="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F6B4B]" />
                      <span>Iframe seguro PCI-DSS de ONVO Pay. AgendaFlow nunca lee ni almacena tu tarjeta.</span>
                    </p>
                  }
                </div>
              } @else {
                <div class="space-y-3 rounded-xl border border-[#DCE4EC] bg-[#F8FAFC] p-3.5">
                  <p class="text-xs leading-relaxed text-[#475569]">
                    Para incrustar el formulario aquí mismo, configurá
                    <code class="rounded border border-[#CBD5E1] bg-white px-1 py-0.5 font-mono text-[#1C242B]">ONVO_PUBLISHABLE_KEY</code>
                    en Render.
                  </p>
                  <button
                    type="button"
                    [disabled]="!billingStatus()?.configured || checkoutLoading()"
                    (click)="irACheckoutAlojado(plan)"
                    class="af-btn-primary h-11 w-full rounded-xl text-sm"
                  >
                    {{
                      checkoutLoading()
                        ? 'Redirigiendo a pago seguro...'
                        : 'Pagar en Checkout de ' + providerLabel()
                    }}
                  </button>
                </div>
              }
            </div>

            <!-- Sello de confianza y nota de acumulación -->
            <div class="space-y-3 border-t border-[var(--af-border)] pt-4">
              <p class="flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#475569]">
                <app-icon name="lock" sizeClass="h-3.5 w-3.5 shrink-0 text-[#0F6B4B]" />
                <span>PCI-DSS · 3D Secure 2 · Procesado por {{ providerLabel() }}</span>
              </p>
              <p class="text-center text-[11px] text-[#64748B]">
                AgendaFlow nunca lee ni almacena datos de tu tarjeta.
              </p>
              @if (diasRestantes() > 0) {
                <div class="rounded-xl border border-[#B6DFD0] bg-[#EAF6F1] px-3.5 py-2.5 text-xs leading-relaxed text-[#0F6B4B]">
                  <strong>Renovación acumulada:</strong> conservás tus <strong>{{ diasRestantes() }} {{ diasRestantes() === 1 ? 'día' : 'días' }}</strong> restantes y tu servicio no se interrumpe.
                </div>
              }
            </div>
          </aside>
        }
      </div>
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
  readonly checkoutLoading = signal(false);
  readonly openingPortal = signal(false);
  readonly checkoutState = signal<'success' | 'cancel' | null>(null);
  readonly billingStatusError = signal(false);
  readonly pollingWebhook = signal(false);
  readonly paymentConfirmed = signal(false);

  readonly loadingCardWidget = signal(false);
  readonly cardWidgetMounted = signal(false);
  readonly activePaymentIntentId = signal<string | null>(null);
  readonly lastIntentStatus = signal<string | null>(null);

  readonly billingStatus = signal<BillingStatus | null>(null);
  readonly planes = signal<Plan[]>([]);
  readonly pagos = signal<PagoSuscripcion[]>([]);

  readonly selectedPlanId = signal<string | null>(null);
  readonly cicloSeleccionado = signal<'mensual' | 'anual'>('mensual');

  readonly planesVisibles = computed(() => {
    const ciclo = this.cicloSeleccionado();
    const filtrados = this.planes().filter((p) => {
      if (p.ciclo) return p.ciclo === ciclo;
      return ciclo === 'anual' ? p.duracion_dias >= 360 : p.duracion_dias < 360;
    });
    const list = filtrados.length > 0 ? filtrados : this.planes();
    const order: Record<string, number> = { basico: 1, profesional: 2, pro: 3 };
    return [...list].sort(
      (a, b) => (order[a.tier ?? ''] ?? 9) - (order[b.tier ?? ''] ?? 9) || a.precio - b.precio,
    );
  });

  downgradeExcedente(plan: Plan): number {
    if (plan.max_profesionales === null) return 0;
    return Math.max(0, this.auth.uso().profesionalesActivos - plan.max_profesionales);
  }

  readonly formatPrecio = formatPrecio;
  readonly formatFechaCorta = formatFechaCorta;

  private pollTimer: ReturnType<typeof setTimeout> | null = null;

  readonly selectedPlan = computed(
    () => this.planes().find((p) => p.id === this.selectedPlanId()) ?? this.planes()[0] ?? null,
  );

  readonly providerLabel = computed(() =>
    this.billingStatus()?.provider === 'stripe' ? 'Stripe' : 'ONVO Pay',
  );

  readonly diasRestantes = computed(() => {
    const fin = this.auth.suscripcion()?.fecha_fin;
    if (!fin) return 0;
    const diff = new Date(fin).getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  });

  readonly porcentajeUsoEquipo = computed(() => {
    const { profesionalesActivos, maxProfesionales } = this.auth.uso();
    if (!maxProfesionales || maxProfesionales <= 0) return 0;
    return Math.min(100, Math.round((profesionalesActivos / maxProfesionales) * 100));
  });

  nombreCortoPlan(plan: Plan): string {
    switch (plan.tier) {
      case 'basico':
        return 'Básico';
      case 'profesional':
        return 'Profesional';
      case 'pro':
        return 'Estudio Pro';
      default:
        return plan.nombre;
    }
  }

  resumenPlan(plan: Plan): string {
    switch (plan.tier) {
      case 'basico':
        return 'Portal público, QR descargable y reprogramación por enlace.';
      case 'profesional':
        return 'Recordatorios 24 h / 2 h, reportes CSV, lista de espera y reseñas.';
      case 'pro':
        return 'Adelantos ONVO Pay, multi-sucursal y marca blanca sin sello.';
      default:
        return 'Agenda en línea, control de equipo y portal de reservas.';
    }
  }

  nuevaFechaCorte(plan: Plan): string {
    const finRaw = this.auth.suscripcion()?.fecha_fin;
    const finMs = finRaw ? new Date(finRaw).getTime() : 0;
    const baseMs = Math.max(Date.now(), Number.isFinite(finMs) ? finMs : 0);
    const targetIso = new Date(baseMs + plan.duracion_dias * 86_400_000).toISOString();
    return formatFechaCorta(targetIso, this.auth.negocio()?.zona_horaria);
  }

  estadoBadgeOnDarkClass(estado: string): string {
    switch (estado) {
      case 'activa':
        return 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-200';
      case 'trial':
        return 'border border-sky-300/35 bg-sky-400/15 text-sky-100';
      case 'vencida':
      case 'suspendida':
        return 'border border-rose-300/45 bg-rose-500/20 text-rose-100';
      default:
        return 'border border-slate-500/40 bg-slate-500/20 text-slate-200';
    }
  }

  async ngOnInit(): Promise<void> {
    const storedPi = this.readStoredIntentId();
    if (storedPi) {
      this.activePaymentIntentId.set(storedPi);
    }

    const state = this.route.snapshot.queryParamMap.get('checkout');
    const prevFechaFin = this.auth.suscripcion()?.fecha_fin ?? null;

    if (state === 'success' || state === 'cancel') {
      this.checkoutState.set(state);
    }

    if (state === 'success') {
      await this.auth.loadMe();
    }

    await this.loadData();

    if (storedPi) {
      await this.tryConfirmActiveIntent();
    }

    if (state === 'success' && !this.paymentConfirmed()) {
      const updatedFechaFin = this.auth.suscripcion()?.fecha_fin ?? null;
      if (prevFechaFin && updatedFechaFin && updatedFechaFin !== prevFechaFin) {
        this.paymentConfirmed.set(true);
      } else {
        this.startWebhookPolling(this.pagos().length, prevFechaFin, 8);
      }
    }
  }

  private readStoredIntentId(): string | null {
    try {
      return sessionStorage.getItem('agendaflow_last_pi');
    } catch {
      return null;
    }
  }

  private saveStoredIntentId(intentId: string | null): void {
    this.activePaymentIntentId.set(intentId);
    try {
      if (intentId) sessionStorage.setItem('agendaflow_last_pi', intentId);
      else sessionStorage.removeItem('agendaflow_last_pi');
    } catch {
      // ignore storage errors
    }
  }

  private async tryConfirmActiveIntent(): Promise<boolean> {
    const neg = this.auth.negocio();
    const piId = this.activePaymentIntentId();
    if (!neg || !piId) return false;

    try {
      const res = await this.api.confirmarIntentOnvo(neg.id, piId);
      this.lastIntentStatus.set(res.status);
      if (res.confirmed) {
        this.saveStoredIntentId(null);
        this.clearPollTimer();
        await this.auth.loadMe();
        await this.loadData(true);
        this.paymentConfirmed.set(true);
        this.pollingWebhook.set(false);
        this.toast.success('¡Pago confirmado y registrado en tu historial!');
        return true;
      }
      return false;
    } catch {
      return false;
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

      if (!this.selectedPlanId() && planes.length > 0) {
        const currentPlanId = this.auth.suscripcion()?.plan_id;
        const found = planes.find((p) => p.id === currentPlanId);
        this.selectedPlanId.set(found?.id ?? planes[0].id);
      }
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
      const confirmed = await this.tryConfirmActiveIntent();
      if (!confirmed) {
        await this.auth.loadMe();
        await this.loadData(true);
      }
    } finally {
      this.refreshing.set(false);
    }
  }

  cambiarCiclo(ciclo: 'mensual' | 'anual'): void {
    const currentTier = this.selectedPlan()?.tier ?? null;
    this.cicloSeleccionado.set(ciclo);
    const visibles = this.planesVisibles();
    if (visibles.length === 0) return;
    const match = (currentTier ? visibles.find((p) => p.tier === currentTier) : null) ?? visibles[0];
    this.seleccionarPlan(match);
  }

  seleccionarPlan(plan: Plan): void {
    if (this.selectedPlanId() === plan.id) return;
    this.selectedPlanId.set(plan.id);
    this.resetCardWidget();
  }

  private resetCardWidget(): void {
    this.cardWidgetMounted.set(false);
    const el = document.getElementById('onvo-card-container');
    if (el) el.innerHTML = '';
  }

  async cargarFormularioTarjeta(): Promise<void> {
    const neg = this.auth.negocio();
    const plan = this.selectedPlan();
    if (!neg || !plan) return;

    const baselinePagos = this.pagos().length;
    const baselineFechaFin = this.auth.suscripcion()?.fecha_fin ?? null;

    this.loadingCardWidget.set(true);
    try {
      const [intent] = await Promise.all([
        this.api.crearIntentTarjetaOnvo(neg.id, plan.id),
        ensureOnvoSdkLoaded(),
      ]);

      this.saveStoredIntentId(intent.paymentIntentId);
      this.lastIntentStatus.set(null);
      this.paymentConfirmed.set(false);
      this.cardWidgetMounted.set(true);

      setTimeout(() => {
        const container = document.getElementById('onvo-card-container');
        if (container) container.innerHTML = '';

        if (!window.onvo) {
          this.toast.error('No se pudo inicializar el formulario seguro de ONVO Pay.');
          this.cardWidgetMounted.set(false);
          return;
        }

        window.onvo
          .pay({
            publicKey: intent.publicKey,
            paymentIntentId: intent.paymentIntentId,
            paymentType: 'one_time',
            onSuccess: () => {
              this.toast.success('Pago procesado. Verificando con ONVO Pay...');
              this.resetCardWidget();
              void (async () => {
                const confirmed = await this.tryConfirmActiveIntent();
                if (!confirmed) {
                  this.startWebhookPolling(baselinePagos, baselineFechaFin, 12);
                }
              })();
            },
            onError: (data) => {
              const cardMsg = data?.details?.card ?? data?.message ?? 'No se pudo procesar la tarjeta.';
              this.toast.error(cardMsg);
            },
          })
          .render('#onvo-card-container');
      }, 0);
    } catch (err) {
      const msg = err instanceof Error ? err.message : getApiErrorMessage(err);
      this.toast.error(msg);
      this.cardWidgetMounted.set(false);
    } finally {
      this.loadingCardWidget.set(false);
    }
  }

  async irACheckoutAlojado(plan: Plan): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg) return;
    this.checkoutLoading.set(true);
    try {
      const res = await this.api.iniciarCheckout(neg.id, plan.id);
      window.location.href = res.checkoutUrl;
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
      this.checkoutLoading.set(false);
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

  private startWebhookPolling(
    baselinePagosCount: number,
    baselineFechaFin: string | null,
    maxAttempts = 10,
  ): void {
    this.clearPollTimer();
    this.pollingWebhook.set(true);
    let attempts = 0;

    const tick = async () => {
      attempts += 1;
      try {
        const confirmed = await this.tryConfirmActiveIntent();
        if (confirmed) return;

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
          this.saveStoredIntentId(null);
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

  ahorroAnual(plan: Plan): { monto: number; mesesGratis: number } | null {
    if (plan.duracion_dias < 360) return null;
    const mensual =
      this.planes().find(
        (p) => p.duracion_dias < 360 && (!plan.tier || !p.tier || p.tier === plan.tier),
      ) ?? null;
    if (!mensual || mensual.precio <= 0) return null;
    const ahorro = mensual.precio * 12 - plan.precio;
    if (ahorro <= 0) return null;
    return { monto: ahorro, mesesGratis: Math.round(ahorro / mensual.precio) };
  }

  imprimirComprobante(pago: PagoSuscripcion): void {
    const win = window.open('', '_blank', 'width=720,height=840');
    if (!win) {
      this.toast.error('Permití ventanas emergentes para imprimir o guardar el comprobante en PDF.');
      return;
    }

    const neg = this.auth.negocio();
    const tz = neg?.zona_horaria;
    const moneda = pago.moneda ?? neg?.moneda ?? 'CRC';
    const ref = pago.referencia || pago.id;
    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Comprobante ${escapeHtml(ref)} — AgendaFlow</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #1b1113; margin: 40px; }
    .box { border: 1.5px solid #d9cbd0; border-radius: 12px; padding: 28px; max-width: 620px; margin: 0 auto; }
    .head { display: flex; justify-content: space-between; align-items: start; border-bottom: 1.5px solid #eee4e6; padding-bottom: 16px; }
    .brand { font-size: 20px; font-weight: 800; color: #5b0a14; margin: 0; }
    .muted { color: #6e5b5f; font-size: 12px; margin: 4px 0 0; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 20px; }
    .label { font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: #6e5b5f; margin: 0; }
    .val { font-size: 14px; font-weight: 600; margin: 4px 0 0; word-break: break-word; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .total { margin-top: 24px; padding-top: 16px; border-top: 1.5px solid #eee4e6; display: flex; justify-content: space-between; align-items: center; }
    .amount { font-size: 22px; font-weight: 800; color: #8f0417; }
    .foot { margin-top: 20px; font-size: 11px; color: #6e5b5f; }
    @media print { body { margin: 16px; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="box">
    <div class="head">
      <div>
        <p class="brand">AgendaFlow</p>
        <p class="muted">Comprobante interno de pago de suscripción</p>
      </div>
      <div style="text-align:right">
        <p class="label">Fecha de registro</p>
        <p class="val mono">${escapeHtml(formatFechaCorta(pago.created_at, tz))}</p>
      </div>
    </div>
    <div class="grid">
      <div>
        <p class="label">Negocio</p>
        <p class="val">${escapeHtml(neg?.nombre ?? '—')}</p>
      </div>
      <div>
        <p class="label">Plan</p>
        <p class="val">${escapeHtml(pago.planes?.nombre ?? 'Suscripción')}</p>
      </div>
      <div>
        <p class="label">Método / Proveedor</p>
        <p class="val">${escapeHtml(pago.metodo.toUpperCase())} · ${escapeHtml((pago.provider ?? 'manual').toUpperCase())}</p>
      </div>
      <div>
        <p class="label">Referencia</p>
        <p class="val mono">${escapeHtml(ref)}</p>
      </div>
      <div>
        <p class="label">Periodo desde</p>
        <p class="val mono">${escapeHtml(formatFechaCorta(pago.periodo_desde, tz))}</p>
      </div>
      <div>
        <p class="label">Periodo hasta</p>
        <p class="val mono">${escapeHtml(formatFechaCorta(pago.periodo_hasta, tz))}</p>
      </div>
    </div>
    <div class="total">
      <span class="label" style="font-size:13px;font-weight:700;color:#1b1113">Total pagado</span>
      <span class="amount mono">${escapeHtml(formatPrecio(pago.monto, moneda))}</span>
    </div>
    <p class="foot">Documento informativo generado por AgendaFlow. No sustituye factura electrónica emitida ante Hacienda.</p>
    <div class="no-print" style="margin-top:20px;text-align:right">
      <button onclick="window.print()" style="padding:8px 16px;border-radius:8px;border:0;background:#5b0a14;color:#fff;font-weight:600;cursor:pointer">Imprimir / Guardar PDF</button>
    </div>
  </div>
</body>
</html>`;

    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
  }

  estadoBadgeClass(estado: string): string {
    switch (estado) {
      case 'activa':
        return 'bg-[#EAF6F1] text-[#0F6B4B] border border-[#B6DFD0]';
      case 'trial':
        return 'bg-[#FFE8EB] text-[#8F0417] border border-[#FFA3AE]';
      case 'vencida':
      case 'suspendida':
        return 'bg-[#5B0A14] text-[#FFE8EB]';
      default:
        return 'bg-[#F4EEED] text-[#524245] border border-[var(--af-border)]';
    }
  }
}
