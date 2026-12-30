import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import type {
  BillingStatus,
  OnvoSinpeInstructionResponse,
  OnvoTransferInstructionResponse,
  PagoSuscripcion,
  Plan,
} from '../../core/models/api.models';
import { formatFechaCorta, formatPrecio, getApiErrorMessage } from '../../shared/utils/format.util';
import { AfIconComponent } from '../../shared/components/af-icon.component';

type MetodoPagoTab = 'tarjeta' | 'sinpe' | 'transferencia';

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

const IDENTIFICATION_TYPES = [
  { value: 0, label: 'Cédula física nacional (0#-####-####)' },
  { value: 1, label: 'DIMEX / Residente (1###########)' },
  { value: 3, label: 'Cédula jurídica (3-###-######)' },
  { value: 9, label: 'Extranjero / Pasaporte (9...)' },
] as const;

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
  imports: [ReactiveFormsModule, RouterLink, AfIconComponent],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-[#1B1113]">Mi suscripción</h1>
          <p class="text-sm text-[#524245]">
            Pagos seguros tokenizados (PCI-DSS · 3D Secure 2) con tarjeta, SINPE Móvil o transferencia.
          </p>
        </div>
        <button
          type="button"
          [disabled]="refreshing()"
          (click)="refrescarEstado()"
          class="af-btn-secondary inline-flex h-9 items-center justify-center rounded-lg px-3 text-xs font-semibold disabled:opacity-50"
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
        <div class="rounded-2xl border border-[#FFA3AE] bg-[#FFE8EB] p-4 text-sm text-[#5B0A14]">
          <p class="font-bold">¡Pago enviado a verificación segura!</p>
          <p class="mt-0.5 text-xs text-[#8F0417]">
            @if (pollingWebhook()) {
              Confirmando automáticamente con {{ providerLabel() }}...
              @if (lastIntentStatus()) {
                <span>Estado actual en {{ providerLabel() }}: <strong class="font-mono text-[#5B0A14]">{{ lastIntentStatus() }}</strong>.</span>
              } @else {
                <span>Esto suele tardar entre 5 y 20 segundos.</span>
              }
            } @else {
              Tu suscripción se activa automáticamente en cuanto {{ providerLabel() }} confirma el cobro.
              @if (lastIntentStatus()) {
                <span>Último estado: <strong class="font-mono text-[#5B0A14]">{{ lastIntentStatus() }}</strong>.</span>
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

      <!-- Resumen de suscripción actual -->
      @if (auth.suscripcion(); as sub) {
        <div class="af-card space-y-4 rounded-2xl p-6">
          <div class="grid gap-4 sm:grid-cols-3">
            <div>
              <p class="text-xs font-medium text-[#6E5B5F]">Estado actual</p>
              <span
                class="mt-1.5 inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase"
                [class]="estadoBadgeClass(sub.estado)"
              >
                {{ sub.estado }}
              </span>
              @if (sub.cancel_at_period_end) {
                <p class="mt-1 text-xs font-medium text-[#92400E]">Se cancelará al finalizar el periodo.</p>
              }
            </div>
            <div>
              <p class="text-xs font-medium text-[#6E5B5F]">Vence el</p>
              <p class="mt-1 font-mono text-lg font-semibold text-[#1B1113]">
                {{ formatFechaCorta(sub.fecha_fin, auth.negocio()?.zona_horaria) }}
              </p>
            </div>
            <div>
              <p class="text-xs font-medium text-[#6E5B5F]">Días restantes</p>
              <p class="mt-1 font-mono text-lg font-semibold text-[#8F0417]">
                {{ diasRestantes() }} {{ diasRestantes() === 1 ? 'día' : 'días' }}
              </p>
            </div>
          </div>

          @if (sub.card_last4 || (billingStatus()?.supportsPortal && sub.provider === 'stripe' && sub.provider_customer_id)) {
            <div class="flex flex-col justify-between gap-3 border-t border-[var(--af-border)] pt-4 sm:flex-row sm:items-center">
              <div class="text-sm text-[#524245]">
                <p class="text-xs font-medium text-[#6E5B5F]">Último método de pago guardado (tokenizado)</p>
                <p class="font-mono font-semibold uppercase text-[#1B1113]">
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
                  class="af-btn-secondary h-10 rounded-lg px-4 text-xs font-semibold disabled:opacity-50"
                >
                  {{ openingPortal() ? 'Abriendo portal...' : 'Administrar tarjeta / facturas' }}
                </button>
              }
            </div>
          }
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

      <!-- Paso 1: Selección de plan -->
      @if (planes().length > 0) {
        <section class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-lg font-bold text-[#1B1113]">1. Elegí tu plan</h2>
            <div class="flex flex-wrap items-center gap-2">
              @if (billingStatus()?.mode === 'test') {
                <span class="rounded-full border border-[#F2D39C] bg-[#FEF6E7] px-2.5 py-1 text-xs font-semibold text-[#92400E]">
                  Modo Sandbox
                </span>
              }
              <span class="inline-flex items-center gap-1.5 rounded-full border border-[#B6DFD0] bg-[#EAF6F1] px-3 py-1 text-xs font-semibold text-[#0F6B4B]">
                <app-icon name="lock" sizeClass="h-3.5 w-3.5" />
                3D Secure 2 · 0 datos de tarjeta en AgendaFlow
              </span>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3">
            <p class="text-xs text-[#524245]">
              Si renovás antes de vencer (o durante tu prueba gratis), tus días restantes se acumulan automáticamente.
            </p>
            <div class="inline-flex rounded-lg border border-[var(--af-border)] bg-[#F4EEED] p-0.5 text-xs font-semibold">
              <button
                type="button"
                (click)="cambiarCiclo('mensual')"
                class="rounded-md px-3 py-1.5 transition-colors"
                [class]="cicloSeleccionado() === 'mensual' ? 'bg-[#8F0417] text-white' : 'text-[#524245] hover:text-[#1B1113]'"
              >
                Mensual
              </button>
              <button
                type="button"
                (click)="cambiarCiclo('anual')"
                class="rounded-md px-3 py-1.5 transition-colors"
                [class]="cicloSeleccionado() === 'anual' ? 'bg-[#8F0417] text-white' : 'text-[#524245] hover:text-[#1B1113]'"
              >
                Anual (2 meses gratis)
              </button>
            </div>
          </div>

          <div class="grid gap-4 lg:grid-cols-3">
            @for (plan of planesVisibles(); track plan.id) {
              <button
                type="button"
                (click)="seleccionarPlan(plan)"
                class="af-card flex flex-col justify-between gap-3 rounded-2xl p-5 text-left transition-colors"
                [class]="
                  selectedPlanId() === plan.id
                    ? 'border-[#E11D3A] bg-[#FFE8EB]'
                    : 'hover:border-[#8F0417]'
                "
              >
                <div>
                  <div class="flex items-center justify-between gap-2">
                    <h3 class="font-bold text-[#1B1113]">{{ plan.nombre }}</h3>
                    <div class="flex items-center gap-1.5">
                      @if (plan.tier === 'profesional') {
                        <span class="rounded-full bg-[#5B0A14] px-2 py-0.5 text-[10px] font-bold text-[#FFE8EB]">
                          Más elegido
                        </span>
                      }
                      @if (auth.suscripcion()?.plan_id === plan.id) {
                        <span class="rounded-full border border-[var(--af-border-strong)] bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-[#524245]">
                          Actual
                        </span>
                      }
                    </div>
                  </div>
                  <p class="mt-2 font-mono text-2xl font-semibold text-[#1B1113]">
                    {{ formatPrecio(plan.precio, plan.moneda) }}
                    <span class="font-sans text-sm font-normal text-[#6E5B5F]">
                      / {{ plan.duracion_dias >= 360 ? 'año' : 'mes' }}
                    </span>
                  </p>
                  @if (ahorroAnual(plan); as ahorro) {
                    <p class="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[#B6DFD0] bg-[#EAF6F1] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F6B4B]">
                      <span>Ahorrás {{ formatPrecio(ahorro.monto, plan.moneda) }}</span>
                      @if (ahorro.mesesGratis > 0) {
                        <span>· {{ ahorro.mesesGratis }} {{ ahorro.mesesGratis === 1 ? 'mes gratis' : 'meses gratis' }}</span>
                      }
                    </p>
                  }
                  <p class="mt-1.5 text-xs text-[#524245]">
                    Hasta <strong class="font-mono">{{ plan.max_profesionales ?? 'múltiples' }}</strong> profesionales activos.
                  </p>
                  @if (downgradeExcedente(plan) > 0) {
                    <p class="mt-2 rounded-lg border border-[#F2D39C] bg-[#FEF6E7] px-2.5 py-1.5 text-[11px] font-semibold text-[#92400E]">
                      Excede tu equipo actual por {{ downgradeExcedente(plan) }}
                      {{ downgradeExcedente(plan) === 1 ? 'profesional' : 'profesionales' }}
                    </p>
                  }
                </div>
              </button>
            }
          </div>
        </section>

        <!-- Paso 2: Selección de método de pago y formulario -->
        @if (selectedPlan(); as plan) {
          @if (downgradeExcedente(plan) > 0) {
            <div class="flex flex-col gap-3 rounded-2xl border border-[#FFA3AE] bg-[#FFE8EB] p-4 text-sm text-[#5B0A14] sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p class="font-bold">No podés bajar a {{ plan.nombre }} todavía</p>
                <p class="mt-0.5 text-xs text-[#8F0417]">
                  Tenés <strong class="font-mono">{{ auth.uso().profesionalesActivos }}</strong> profesionales activos y este plan permite hasta
                  <strong class="font-mono">{{ plan.max_profesionales }}</strong>.
                  Desactivá <strong class="font-mono">{{ downgradeExcedente(plan) }}</strong> en Equipo antes de pagar este plan.
                </p>
              </div>
              <a
                routerLink="/panel/profesionales"
                class="af-btn-secondary inline-flex h-9 shrink-0 items-center justify-center rounded-lg px-3.5 text-xs font-semibold"
              >
                Ir a Profesionales
              </a>
            </div>
          }
          <section
            class="af-card space-y-4 rounded-2xl p-6"
            [class]="downgradeExcedente(plan) > 0 ? 'pointer-events-none opacity-60' : ''"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--af-border)] pb-4">
              <div>
                <h2 class="text-lg font-bold text-[#1B1113]">2. Elegí tu método de pago</h2>
                <p class="text-xs text-[#524245]">
                  Total a pagar por <strong class="text-[#1B1113]">{{ plan.nombre }}</strong>:
                  <strong class="font-mono text-[#8F0417]">{{ formatPrecio(plan.precio, plan.moneda) }}</strong>
                </p>
              </div>
              <span class="font-mono text-[11px] text-[#6E5B5F]">Procesado por {{ providerLabel() }}</span>
            </div>

            <!-- Tabs de métodos -->
            <div class="grid gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                (click)="seleccionarMetodo('tarjeta')"
                class="flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors"
                [class]="
                  selectedMethod() === 'tarjeta'
                    ? 'border-[#E11D3A] bg-[#E11D3A] text-white'
                    : 'border-[var(--af-border-strong)] bg-[#FAF7F6] text-[#524245] hover:border-[#8F0417] hover:text-[#1B1113]'
                "
              >
                <app-icon name="card" sizeClass="h-4 w-4" />
                <span>Tarjeta</span>
              </button>

              <button
                type="button"
                (click)="seleccionarMetodo('sinpe')"
                class="flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors"
                [class]="
                  selectedMethod() === 'sinpe'
                    ? 'border-[#E11D3A] bg-[#E11D3A] text-white'
                    : 'border-[var(--af-border-strong)] bg-[#FAF7F6] text-[#524245] hover:border-[#8F0417] hover:text-[#1B1113]'
                "
              >
                <app-icon name="phone" sizeClass="h-4 w-4" />
                <span>SINPE Móvil</span>
              </button>

              <button
                type="button"
                (click)="seleccionarMetodo('transferencia')"
                class="flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors"
                [class]="
                  selectedMethod() === 'transferencia'
                    ? 'border-[#E11D3A] bg-[#E11D3A] text-white'
                    : 'border-[var(--af-border-strong)] bg-[#FAF7F6] text-[#524245] hover:border-[#8F0417] hover:text-[#1B1113]'
                "
              >
                <app-icon name="bank" sizeClass="h-4 w-4" />
                <span>Transferencia</span>
              </button>
            </div>

            <!-- Panel: TARJETA -->
            @if (selectedMethod() === 'tarjeta') {
              <div class="space-y-4 pt-2">
                @if (billingStatus()?.mode === 'test') {
                  <div class="rounded-xl border border-[#F2D39C] bg-[#FEF6E7] p-3 text-xs text-[#92400E]">
                    <strong>Tarjetas de prueba (Sandbox):</strong>
                    Aprobada Visa <code class="rounded bg-white px-1.5 py-0.5 font-mono text-[#78350F]">4242 4242 4242 4242</code> ·
                    3DS <code class="rounded bg-white px-1.5 py-0.5 font-mono text-[#78350F]">4000 0000 0000 3220</code> ·
                    Cualquier fecha futura y CVC de 3 dígitos.
                  </div>
                }

                @if (billingStatus()?.onvoPublishableKeyReady && billingStatus()?.configured) {
                  <div class="space-y-3">
                    @if (!cardWidgetMounted()) {
                      <button
                        type="button"
                        [disabled]="loadingCardWidget()"
                        (click)="cargarFormularioTarjeta()"
                        class="af-btn-primary h-11 w-full rounded-xl text-sm"
                      >
                        {{
                          loadingCardWidget()
                            ? 'Cargando formulario seguro de tarjeta...'
                            : 'Mostrar formulario de tarjeta (' + formatPrecio(plan.precio, plan.moneda) + ')'
                        }}
                      </button>
                    }
                    <div
                      id="onvo-card-container"
                      class="rounded-xl border border-[var(--af-border-strong)] bg-white p-4 text-[#1B1113]"
                      [class.hidden]="!cardWidgetMounted()"
                    ></div>
                    @if (cardWidgetMounted()) {
                      <p class="flex items-start gap-1.5 text-[11px] text-[#6E5B5F]">
                        <app-icon name="lock" sizeClass="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8F0417]" />
                        <span>Los campos de número de tarjeta, titular, vencimiento y CVC se renderizan dentro del iframe seguro PCI-DSS de ONVO Pay. AgendaFlow nunca lee ni almacena tu tarjeta.</span>
                      </p>
                    }
                  </div>
                } @else {
                  <div class="space-y-3 rounded-xl border border-[var(--af-border)] bg-[#FAF7F6] p-4">
                    <p class="text-xs text-[#524245]">
                      Para mostrar los campos de <strong class="text-[#1B1113]">número de tarjeta, titular, vencimiento y CVC</strong> incrustados aquí mismo, agregá
                      <code class="rounded border border-[var(--af-border)] bg-white px-1.5 py-0.5 font-mono text-[#8F0417]">ONVO_PUBLISHABLE_KEY</code>
                      (tu llave pública <code class="font-mono text-[#524245]">onvo_test_publishable_key_...</code>) en Render.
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
                          : 'Pagar con tarjeta en Checkout seguro de ' + providerLabel()
                      }}
                    </button>
                  </div>
                }
              </div>
            }

            <!-- Panel: SINPE MÓVIL -->
            @if (selectedMethod() === 'sinpe') {
              <div class="space-y-4 pt-2">
                @if (billingStatus()?.mode === 'test') {
                  <div class="rounded-xl border border-[#F2D39C] bg-[#FEF6E7] p-3 text-xs text-[#92400E]">
                    <strong>SINPE Móvil de prueba (Sandbox):</strong>
                    Teléfono exitoso <code class="rounded bg-white px-1.5 py-0.5 font-mono text-[#78350F]">+50688888888</code> (se acredita solo ~15 s después) ·
                    Fallido <code class="rounded bg-white px-1.5 py-0.5 font-mono text-[#78350F]">+50688889521</code>.
                  </div>
                }

                @if (sinpeInstructions(); as info) {
                  <div class="space-y-3 rounded-xl border border-[#B6DFD0] bg-[#EAF6F1] p-5 text-sm text-[#0F6B4B]">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <p class="font-bold">Orden SINPE Móvil creada</p>
                      <span class="rounded-full border border-[#B6DFD0] bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0F6B4B]">
                        {{ info.status }}
                      </span>
                    </div>
                    <p class="text-xs">
                      Realizá el SINPE Móvil exacto desde el teléfono y cédula que indicaste para que se acredite automáticamente:
                    </p>
                    <div class="grid gap-3 rounded-xl border border-[#B6DFD0] bg-white p-4 sm:grid-cols-2">
                      <div>
                        <p class="text-[11px] text-[#6E5B5F]">Número SINPE destino</p>
                        <p class="font-mono text-lg font-bold text-[#8F0417]">{{ info.destinationPhone }}</p>
                      </div>
                      <div>
                        <p class="text-[11px] text-[#6E5B5F]">Monto exacto</p>
                        <p class="font-mono text-lg font-bold text-[#1B1113]">{{ formatPrecio(info.amount, info.currency) }}</p>
                      </div>
                    </div>
                    <p class="text-[11px]">
                      ID de orden: <span class="font-mono font-semibold text-[#1B1113]">{{ info.paymentIntentId }}</span>
                    </p>
                    <button
                      type="button"
                      (click)="sinpeInstructions.set(null)"
                      class="text-xs font-semibold text-[#8F0417] underline underline-offset-4"
                    >
                      Generar otra orden SINPE
                    </button>
                  </div>
                } @else {
                  <form [formGroup]="sinpeForm" (ngSubmit)="enviarSinpe()" class="space-y-4">
                    <div class="grid gap-3 sm:grid-cols-2">
                      <div class="space-y-1.5">
                        <label for="sinpe-tel" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">
                          Número de teléfono SINPE *
                        </label>
                        <input
                          id="sinpe-tel"
                          type="tel"
                          formControlName="phoneNumber"
                          placeholder="+50688888888 o 88888888"
                          class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
                        />
                      </div>

                      <div class="space-y-1.5">
                        <label for="sinpe-id-type" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">
                          Tipo de identificación *
                        </label>
                        <select
                          id="sinpe-id-type"
                          formControlName="identificationType"
                          class="af-input h-10 w-full rounded-xl px-3 text-sm"
                        >
                          @for (t of identificationTypes; track t.value) {
                            <option [ngValue]="t.value">{{ t.label }}</option>
                          }
                        </select>
                      </div>

                      <div class="space-y-1.5">
                        <label for="sinpe-id" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">
                          Número de identificación (con guiones) *
                        </label>
                        <input
                          id="sinpe-id"
                          type="text"
                          formControlName="identification"
                          placeholder="01-1393-1919"
                          class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
                        />
                      </div>

                      <div class="space-y-1.5">
                        <label for="sinpe-holder" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">
                          Nombre del titular de la cuenta *
                        </label>
                        <input
                          id="sinpe-holder"
                          type="text"
                          formControlName="holderName"
                          placeholder="Juan Pérez"
                          class="af-input h-10 w-full rounded-xl px-3 text-sm"
                        />
                      </div>
                    </div>

                    <div class="space-y-1.5">
                      <label for="sinpe-email" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">
                        Correo para comprobante *
                      </label>
                      <input
                        id="sinpe-email"
                        type="email"
                        formControlName="email"
                        placeholder="tu@correo.com"
                        class="af-input h-10 w-full rounded-xl px-3 text-sm"
                      />
                    </div>

                    <button
                      type="submit"
                      [disabled]="sinpeForm.invalid || !billingStatus()?.configured || submittingSinpe()"
                      class="af-btn-primary h-11 w-full rounded-xl text-sm"
                    >
                      {{
                        submittingSinpe()
                          ? 'Generando orden SINPE Móvil...'
                          : 'Generar orden SINPE Móvil (' + formatPrecio(plan.precio, plan.moneda) + ')'
                      }}
                    </button>
                  </form>
                }
              </div>
            }

            <!-- Panel: TRANSFERENCIA BANCARIA (SINPE PIN) -->
            @if (selectedMethod() === 'transferencia') {
              <div class="space-y-4 pt-2">
                @if (billingStatus()?.mode === 'test') {
                  <div class="rounded-xl border border-[#F2D39C] bg-[#FEF6E7] p-3 text-xs text-[#92400E]">
                    <strong>Transferencia de prueba (Sandbox):</strong>
                    Identificación exitosa <code class="rounded bg-white px-1.5 py-0.5 font-mono text-[#78350F]">00-0000-8888</code> (se acredita solo ~15 s después) ·
                    Fallida <code class="rounded bg-white px-1.5 py-0.5 font-mono text-[#78350F]">00-0000-9521</code>.
                  </div>
                }

                @if (transferInstructions(); as info) {
                  <div class="space-y-3 rounded-xl border border-[#B6DFD0] bg-[#EAF6F1] p-5 text-sm text-[#0F6B4B]">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <p class="font-bold">Orden de transferencia bancaria creada</p>
                      <span class="rounded-full border border-[#B6DFD0] bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0F6B4B]">
                        {{ info.status }}
                      </span>
                    </div>
                    <p class="text-xs">
                      Realizá la transferencia en tiempo real (SINPE PIN) por el monto exacto desde la cuenta registrada a tu identificación:
                    </p>
                    <div class="grid gap-3 rounded-xl border border-[#B6DFD0] bg-white p-4 sm:grid-cols-2">
                      <div>
                        <p class="text-[11px] text-[#6E5B5F]">Monto exacto</p>
                        <p class="font-mono text-lg font-bold text-[#1B1113]">{{ formatPrecio(info.amount, info.currency) }}</p>
                      </div>
                      <div>
                        <p class="text-[11px] text-[#6E5B5F]">Cuenta IBAN destino</p>
                        <p class="font-mono text-sm font-bold text-[#8F0417]">
                          {{ info.iban ?? 'Ver instrucciones en tu correo / banco' }}
                        </p>
                      </div>
                    </div>
                    <p class="text-[11px]">
                      ID de orden: <span class="font-mono font-semibold text-[#1B1113]">{{ info.paymentIntentId }}</span>
                    </p>
                    <button
                      type="button"
                      (click)="transferInstructions.set(null)"
                      class="text-xs font-semibold text-[#8F0417] underline underline-offset-4"
                    >
                      Generar otra orden de transferencia
                    </button>
                  </div>
                } @else {
                  <form [formGroup]="transferForm" (ngSubmit)="enviarTransferencia()" class="space-y-4">
                    <div class="grid gap-3 sm:grid-cols-2">
                      <div class="space-y-1.5">
                        <label for="tr-id-type" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">
                          Tipo de identificación *
                        </label>
                        <select
                          id="tr-id-type"
                          formControlName="identificationType"
                          class="af-input h-10 w-full rounded-xl px-3 text-sm"
                        >
                          @for (t of identificationTypes; track t.value) {
                            <option [ngValue]="t.value">{{ t.label }}</option>
                          }
                        </select>
                      </div>

                      <div class="space-y-1.5">
                        <label for="tr-id" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">
                          Número de identificación (con guiones) *
                        </label>
                        <input
                          id="tr-id"
                          type="text"
                          formControlName="identification"
                          placeholder="01-1393-1919"
                          class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
                        />
                      </div>

                      <div class="space-y-1.5">
                        <label for="tr-holder" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">
                          Nombre del titular de la cuenta bancaria *
                        </label>
                        <input
                          id="tr-holder"
                          type="text"
                          formControlName="holderName"
                          placeholder="María Rodríguez"
                          class="af-input h-10 w-full rounded-xl px-3 text-sm"
                        />
                      </div>

                      <div class="space-y-1.5">
                        <label for="tr-email" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">
                          Correo para comprobante *
                        </label>
                        <input
                          id="tr-email"
                          type="email"
                          formControlName="email"
                          placeholder="tu@correo.com"
                          class="af-input h-10 w-full rounded-xl px-3 text-sm"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      [disabled]="transferForm.invalid || !billingStatus()?.configured || submittingTransfer()"
                      class="af-btn-primary h-11 w-full rounded-xl text-sm"
                    >
                      {{
                        submittingTransfer()
                          ? 'Generando orden de transferencia...'
                          : 'Generar orden de transferencia (' + formatPrecio(plan.precio, plan.moneda) + ')'
                      }}
                    </button>
                  </form>
                }
              </div>
            }
          </section>
        }
      }

      <!-- Historial de pagos -->
      <section class="space-y-3">
        <h2 class="text-lg font-bold text-[#1B1113]">Historial de pagos</h2>
        @if (loading()) {
          <div class="py-8 text-center text-sm text-[#6E5B5F]">Cargando pagos...</div>
        } @else if (pagos().length === 0) {
          <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-10 text-center text-sm text-[#524245]">
            No hay pagos registrados todavía.
          </div>
        } @else {
          <div class="space-y-2.5">
            @for (pago of pagos(); track pago.id) {
              <div class="af-card flex flex-col justify-between gap-2 rounded-2xl p-4 sm:flex-row sm:items-center">
                <div>
                  <p class="flex flex-wrap items-center gap-2 text-sm font-bold text-[#1B1113]">
                    <span>{{ pago.planes?.nombre ?? 'Suscripción' }} · {{ pago.metodo.toUpperCase() }}</span>
                    @if (pago.provider && pago.provider !== 'manual') {
                      <span class="rounded border border-[#FFA3AE] bg-[#FFE8EB] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#8F0417]">
                        {{ pago.provider }}
                      </span>
                    }
                  </p>
                  <p class="font-mono text-xs text-[#6E5B5F]">
                    Periodo: {{ formatFechaCorta(pago.periodo_desde) }} → {{ formatFechaCorta(pago.periodo_hasta) }}
                    @if (pago.referencia) {
                      • Ref: {{ pago.referencia }}
                    }
                  </p>
                </div>
                <div class="flex items-center gap-3 sm:justify-end">
                  <p class="font-mono text-sm font-semibold text-[#8F0417]">
                    {{ formatPrecio(pago.monto, pago.moneda ?? auth.negocio()?.moneda) }}
                  </p>
                  <button
                    type="button"
                    (click)="imprimirComprobante(pago)"
                    class="af-btn-secondary inline-flex h-8 items-center rounded-lg px-2.5 text-xs font-semibold"
                  >
                    Comprobante
                  </button>
                </div>
              </div>
            }
          </div>
        }
      </section>
    </div>
  `,
})
export class SuscripcionPage implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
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
  readonly submittingSinpe = signal(false);
  readonly submittingTransfer = signal(false);
  readonly activePaymentIntentId = signal<string | null>(null);
  readonly lastIntentStatus = signal<string | null>(null);

  readonly billingStatus = signal<BillingStatus | null>(null);
  readonly planes = signal<Plan[]>([]);
  readonly pagos = signal<PagoSuscripcion[]>([]);

  readonly selectedPlanId = signal<string | null>(null);
  readonly cicloSeleccionado = signal<'mensual' | 'anual'>('mensual');
  readonly selectedMethod = signal<MetodoPagoTab>('tarjeta');
  readonly sinpeInstructions = signal<OnvoSinpeInstructionResponse | null>(null);
  readonly transferInstructions = signal<OnvoTransferInstructionResponse | null>(null);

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

  readonly identificationTypes = IDENTIFICATION_TYPES;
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

  readonly sinpeForm = this.fb.nonNullable.group({
    phoneNumber: ['', [Validators.required, Validators.minLength(8)]],
    identificationType: [0, Validators.required],
    identification: ['', [Validators.required, Validators.minLength(5)]],
    holderName: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
  });

  readonly transferForm = this.fb.nonNullable.group({
    identificationType: [0, Validators.required],
    identification: ['', [Validators.required, Validators.minLength(5)]],
    holderName: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
  });

  async ngOnInit(): Promise<void> {
    const userEmail = this.auth.user()?.email ?? '';
    if (userEmail) {
      this.sinpeForm.controls.email.setValue(userEmail);
      this.transferForm.controls.email.setValue(userEmail);
    }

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
    this.sinpeInstructions.set(null);
    this.transferInstructions.set(null);
  }

  seleccionarMetodo(metodo: MetodoPagoTab): void {
    this.selectedMethod.set(metodo);
    if (metodo !== 'tarjeta') {
      this.resetCardWidget();
    }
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

  async enviarSinpe(): Promise<void> {
    const neg = this.auth.negocio();
    const plan = this.selectedPlan();
    if (!neg || !plan || this.sinpeForm.invalid) return;

    const baselinePagos = this.pagos().length;
    const baselineFechaFin = this.auth.suscripcion()?.fecha_fin ?? null;
    const raw = this.sinpeForm.getRawValue();

    this.submittingSinpe.set(true);
    try {
      const res = await this.api.iniciarSinpeOnvo({
        negocioId: neg.id,
        planId: plan.id,
        phoneNumber: raw.phoneNumber.trim(),
        identificationType: Number(raw.identificationType),
        identification: raw.identification.trim(),
        holderName: raw.holderName.trim(),
        email: raw.email.trim(),
      });
      this.saveStoredIntentId(res.paymentIntentId);
      this.lastIntentStatus.set(res.status);
      this.paymentConfirmed.set(false);
      this.sinpeInstructions.set(res);
      this.toast.success('Orden SINPE Móvil creada. Seguí las instrucciones para completar el pago.');
      this.startWebhookPolling(baselinePagos, baselineFechaFin, 12);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.submittingSinpe.set(false);
    }
  }

  async enviarTransferencia(): Promise<void> {
    const neg = this.auth.negocio();
    const plan = this.selectedPlan();
    if (!neg || !plan || this.transferForm.invalid) return;

    const baselinePagos = this.pagos().length;
    const baselineFechaFin = this.auth.suscripcion()?.fecha_fin ?? null;
    const raw = this.transferForm.getRawValue();

    this.submittingTransfer.set(true);
    try {
      const res = await this.api.iniciarTransferenciaOnvo({
        negocioId: neg.id,
        planId: plan.id,
        identificationType: Number(raw.identificationType),
        identification: raw.identification.trim(),
        holderName: raw.holderName.trim(),
        email: raw.email.trim(),
      });
      this.saveStoredIntentId(res.paymentIntentId);
      this.lastIntentStatus.set(res.status);
      this.paymentConfirmed.set(false);
      this.transferInstructions.set(res);
      this.toast.success('Orden de transferencia creada. Esperando confirmación del banco.');
      this.startWebhookPolling(baselinePagos, baselineFechaFin, 12);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.submittingTransfer.set(false);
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
