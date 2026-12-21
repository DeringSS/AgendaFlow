import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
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

@Component({
  selector: 'app-suscripcion-page',
  standalone: true,
  imports: [ReactiveFormsModule, AfIconComponent],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 class="font-display text-2xl font-bold text-white">Mi suscripción</h1>
          <p class="text-sm text-slate-400">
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
        <div class="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-4 text-sm text-emerald-100 backdrop-blur">
          <p class="font-display font-bold text-emerald-200">¡Pago confirmado y suscripción activada!</p>
          <p class="mt-0.5 text-xs text-emerald-200/80">
            El webhook firmado de {{ providerLabel() }} confirmó tu cobro y actualizó tu vigencia.
          </p>
        </div>
      } @else if (checkoutState() === 'success' || pollingWebhook()) {
        <div class="rounded-2xl border border-cyan-400/35 bg-cyan-500/10 p-4 text-sm text-cyan-100 backdrop-blur">
          <p class="font-display font-bold text-cyan-200">¡Pago enviado a verificación segura!</p>
          <p class="mt-0.5 text-xs text-cyan-100/80">
            @if (pollingWebhook()) {
              Confirmando automáticamente con {{ providerLabel() }}...
              @if (lastIntentStatus()) {
                <span>Estado actual en {{ providerLabel() }}: <strong class="font-mono text-white">{{ lastIntentStatus() }}</strong>.</span>
              } @else {
                <span>Esto suele tardar entre 5 y 20 segundos.</span>
              }
            } @else {
              Tu suscripción se activa automáticamente en cuanto {{ providerLabel() }} confirma el cobro.
              @if (lastIntentStatus()) {
                <span>Último estado: <strong class="font-mono text-white">{{ lastIntentStatus() }}</strong>.</span>
              }
              Podés pulsar «Actualizar estado» en unos segundos.
            }
          </p>
        </div>
      } @else if (checkoutState() === 'cancel') {
        <div class="af-glass rounded-2xl p-4 text-sm text-slate-300">
          El proceso de pago fue cancelado. No se realizó ningún cobro.
        </div>
      }

      <!-- Resumen de suscripción actual -->
      @if (auth.suscripcion(); as sub) {
        <div class="af-glass space-y-4 rounded-2xl p-6">
          <div class="grid gap-4 sm:grid-cols-3">
            <div>
              <p class="text-xs font-medium text-slate-400">Estado actual</p>
              <span
                class="mt-1.5 inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase"
                [class]="estadoBadgeClass(sub.estado)"
              >
                {{ sub.estado }}
              </span>
              @if (sub.cancel_at_period_end) {
                <p class="mt-1 text-xs text-amber-300">Se cancelará al finalizar el periodo.</p>
              }
            </div>
            <div>
              <p class="text-xs font-medium text-slate-400">Vence el</p>
              <p class="mt-1 font-mono text-lg font-semibold text-white">
                {{ formatFechaCorta(sub.fecha_fin, auth.negocio()?.zona_horaria) }}
              </p>
            </div>
            <div>
              <p class="text-xs font-medium text-slate-400">Días restantes</p>
              <p class="mt-1 font-mono text-lg font-semibold text-cyan-300">
                {{ diasRestantes() }} {{ diasRestantes() === 1 ? 'día' : 'días' }}
              </p>
            </div>
          </div>

          @if (sub.card_last4 || (billingStatus()?.supportsPortal && sub.provider === 'stripe' && sub.provider_customer_id)) {
            <div class="flex flex-col justify-between gap-3 border-t border-white/[0.08] pt-4 sm:flex-row sm:items-center">
              <div class="text-sm text-slate-300">
                <p class="text-xs font-medium text-slate-400">Último método de pago guardado (tokenizado)</p>
                <p class="font-mono font-semibold uppercase text-white">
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
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <span>
            No se pudo consultar el estado de pagos en el servidor (puede estar iniciando en Render).
          </span>
          <button
            type="button"
            (click)="loadData()"
            class="rounded-md bg-amber-400 px-2.5 py-1 font-semibold text-slate-950 hover:bg-amber-300"
          >
            Reintentar
          </button>
        </div>
      } @else if (billingStatus() && !billingStatus()!.configured) {
        <div class="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          @if (billingStatus()!.provider === 'onvo' && !billingStatus()!.providers.onvo && !billingStatus()!.webhookReady) {
            Faltan <strong class="font-mono text-white">ONVO_SECRET_KEY</strong> y <strong class="font-mono text-white">SUPABASE_SERVICE_ROLE_KEY</strong> en Render para habilitar el cobro con {{ providerLabel() }}.
          } @else if (billingStatus()!.provider === 'onvo' && !billingStatus()!.providers.onvo) {
            Falta configurar <strong class="font-mono text-white">ONVO_SECRET_KEY</strong> en Render para habilitar el cobro con {{ providerLabel() }}.
          } @else if (!billingStatus()!.webhookReady) {
            Falta configurar <strong class="font-mono text-white">SUPABASE_SERVICE_ROLE_KEY</strong> en Render para procesar los webhooks de {{ providerLabel() }}.
          } @else {
            El cobro en línea estará activo apenas se configuren las llaves de {{ providerLabel() }} en Render.
          }
        </div>
      }

      <!-- Paso 1: Selección de plan -->
      @if (planes().length > 0) {
        <section class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-display text-lg font-semibold text-white">1. Elegí tu plan</h2>
            <div class="flex flex-wrap items-center gap-2">
              @if (billingStatus()?.mode === 'test') {
                <span class="rounded-full bg-amber-400/10 px-2.5 py-1 text-xs font-semibold text-amber-300 ring-1 ring-inset ring-amber-400/30">
                  Modo Sandbox
                </span>
              }
              <span class="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-inset ring-emerald-400/30">
                <app-icon name="lock" sizeClass="h-3.5 w-3.5" />
                3D Secure 2 · 0 datos de tarjeta en AgendaFlow
              </span>
            </div>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            @for (plan of planes(); track plan.id) {
              <button
                type="button"
                (click)="seleccionarPlan(plan)"
                class="af-glass flex flex-col justify-between gap-3 rounded-2xl p-5 text-left transition-all"
                [class]="
                  selectedPlanId() === plan.id
                    ? 'border-cyan-400/60 bg-cyan-400/[0.08] shadow-[0_0_32px_-12px_rgba(34,211,238,0.4)]'
                    : 'hover:border-white/20'
                "
              >
                <div>
                  <div class="flex items-center justify-between gap-2">
                    <h3 class="font-display font-bold text-white">{{ plan.nombre }}</h3>
                    <div class="flex items-center gap-1.5">
                      @if (auth.suscripcion()?.plan_id === plan.id) {
                        <span class="rounded-full bg-white/[0.1] px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-200">
                          Actual
                        </span>
                      }
                      @if (selectedPlanId() === plan.id) {
                        <span class="rounded-full bg-cyan-400 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                          Elegido
                        </span>
                      }
                    </div>
                  </div>
                  <p class="mt-2 font-mono text-2xl font-semibold text-white">
                    {{ formatPrecio(plan.precio, plan.moneda) }}
                    <span class="font-sans text-sm font-normal text-slate-400">
                      / {{ plan.duracion_dias >= 360 ? 'año' : 'mes' }}
                    </span>
                  </p>
                  <p class="mt-1.5 text-xs text-slate-400">
                    Hasta {{ plan.max_profesionales ?? 'múltiples' }} profesionales y citas ilimitadas.
                  </p>
                </div>
              </button>
            }
          </div>
        </section>

        <!-- Paso 2: Selección de método de pago y formulario -->
        @if (selectedPlan(); as plan) {
          <section class="af-glass space-y-4 rounded-2xl p-6">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-4">
              <div>
                <h2 class="font-display text-lg font-semibold text-white">2. Elegí tu método de pago</h2>
                <p class="text-xs text-slate-400">
                  Total a pagar por <strong class="text-slate-200">{{ plan.nombre }}</strong>:
                  <strong class="font-mono text-cyan-300">{{ formatPrecio(plan.precio, plan.moneda) }}</strong>
                </p>
              </div>
              <span class="font-mono text-[11px] text-slate-400">Procesado por {{ providerLabel() }}</span>
            </div>

            <!-- Tabs de métodos -->
            <div class="grid gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                (click)="seleccionarMetodo('tarjeta')"
                class="flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-all"
                [class]="
                  selectedMethod() === 'tarjeta'
                    ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200 shadow-[0_0_20px_-10px_rgba(34,211,238,0.5)]'
                    : 'border-white/10 bg-[#06080F]/60 text-slate-400 hover:border-white/20 hover:text-white'
                "
              >
                <app-icon name="card" sizeClass="h-4 w-4" />
                <span>Tarjeta</span>
              </button>

              <button
                type="button"
                (click)="seleccionarMetodo('sinpe')"
                class="flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-all"
                [class]="
                  selectedMethod() === 'sinpe'
                    ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200 shadow-[0_0_20px_-10px_rgba(34,211,238,0.5)]'
                    : 'border-white/10 bg-[#06080F]/60 text-slate-400 hover:border-white/20 hover:text-white'
                "
              >
                <app-icon name="phone" sizeClass="h-4 w-4" />
                <span>SINPE Móvil</span>
              </button>

              <button
                type="button"
                (click)="seleccionarMetodo('transferencia')"
                class="flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-all"
                [class]="
                  selectedMethod() === 'transferencia'
                    ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200 shadow-[0_0_20px_-10px_rgba(34,211,238,0.5)]'
                    : 'border-white/10 bg-[#06080F]/60 text-slate-400 hover:border-white/20 hover:text-white'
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
                  <div class="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <strong>Tarjetas de prueba (Sandbox):</strong>
                    Aprobada Visa <code class="rounded bg-black/40 px-1.5 py-0.5 font-mono text-amber-100">4242 4242 4242 4242</code> ·
                    3DS <code class="rounded bg-black/40 px-1.5 py-0.5 font-mono text-amber-100">4000 0000 0000 3220</code> ·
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
                    <!-- Superficie clara para que los inputs internos del iframe de ONVO Pay tengan contraste óptimo -->
                    <div
                      id="onvo-card-container"
                      class="rounded-xl bg-white p-4 text-slate-900 shadow-lg ring-1 ring-cyan-400/35"
                      [class.hidden]="!cardWidgetMounted()"
                    ></div>
                    @if (cardWidgetMounted()) {
                      <p class="flex items-start gap-1.5 text-[11px] text-slate-400">
                        <app-icon name="lock" sizeClass="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
                        <span>Los campos de número de tarjeta, titular, vencimiento y CVC se renderizan dentro del iframe seguro PCI-DSS de ONVO Pay. AgendaFlow nunca lee ni almacena tu tarjeta.</span>
                      </p>
                    }
                  </div>
                } @else {
                  <div class="space-y-3 rounded-xl border border-white/10 bg-[#06080F]/60 p-4">
                    <p class="text-xs text-slate-300">
                      Para mostrar los campos de <strong class="text-white">número de tarjeta, titular, vencimiento y CVC</strong> incrustados aquí mismo, agregá
                      <code class="rounded bg-white/10 px-1.5 py-0.5 font-mono text-cyan-300">ONVO_PUBLISHABLE_KEY</code>
                      (tu llave pública <code class="font-mono text-slate-400">onvo_test_publishable_key_...</code>) en Render.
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
                  <div class="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <strong>SINPE Móvil de prueba (Sandbox):</strong>
                    Teléfono exitoso <code class="rounded bg-black/40 px-1.5 py-0.5 font-mono text-amber-100">+50688888888</code> (se acredita solo ~15 s después) ·
                    Fallido <code class="rounded bg-black/40 px-1.5 py-0.5 font-mono text-amber-100">+50688889521</code>.
                  </div>
                }

                @if (sinpeInstructions(); as info) {
                  <div class="space-y-3 rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-5 text-sm text-emerald-100">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <p class="font-display font-bold text-emerald-200">Orden SINPE Móvil creada</p>
                      <span class="rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-200">
                        {{ info.status }}
                      </span>
                    </div>
                    <p class="text-xs text-emerald-100/80">
                      Realizá el SINPE Móvil exacto desde el teléfono y cédula que indicaste para que se acredite automáticamente:
                    </p>
                    <div class="grid gap-3 rounded-xl border border-white/10 bg-[#06080F]/80 p-4 sm:grid-cols-2">
                      <div>
                        <p class="text-[11px] text-slate-400">Número SINPE destino</p>
                        <p class="font-mono text-lg font-bold text-cyan-300">{{ info.destinationPhone }}</p>
                      </div>
                      <div>
                        <p class="text-[11px] text-slate-400">Monto exacto</p>
                        <p class="font-mono text-lg font-bold text-white">{{ formatPrecio(info.amount, info.currency) }}</p>
                      </div>
                    </div>
                    <p class="text-[11px] text-emerald-200/80">
                      ID de orden: <span class="font-mono text-white">{{ info.paymentIntentId }}</span>
                    </p>
                    <button
                      type="button"
                      (click)="sinpeInstructions.set(null)"
                      class="text-xs font-semibold text-cyan-300 underline hover:text-cyan-200"
                    >
                      Generar otra orden SINPE
                    </button>
                  </div>
                } @else {
                  <form [formGroup]="sinpeForm" (ngSubmit)="enviarSinpe()" class="space-y-4">
                    <div class="grid gap-3 sm:grid-cols-2">
                      <div class="space-y-1.5">
                        <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">
                          Número de teléfono SINPE *
                        </label>
                        <input
                          type="tel"
                          formControlName="phoneNumber"
                          placeholder="+50688888888 o 88888888"
                          class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
                        />
                      </div>

                      <div class="space-y-1.5">
                        <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">
                          Tipo de identificación *
                        </label>
                        <select
                          formControlName="identificationType"
                          class="af-input h-10 w-full rounded-xl px-3 text-sm"
                        >
                          @for (t of identificationTypes; track t.value) {
                            <option [ngValue]="t.value">{{ t.label }}</option>
                          }
                        </select>
                      </div>

                      <div class="space-y-1.5">
                        <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">
                          Número de identificación (con guiones) *
                        </label>
                        <input
                          type="text"
                          formControlName="identification"
                          placeholder="01-1393-1919"
                          class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
                        />
                      </div>

                      <div class="space-y-1.5">
                        <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">
                          Nombre del titular de la cuenta *
                        </label>
                        <input
                          type="text"
                          formControlName="holderName"
                          placeholder="Juan Pérez"
                          class="af-input h-10 w-full rounded-xl px-3 text-sm"
                        />
                      </div>
                    </div>

                    <div class="space-y-1.5">
                      <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">
                        Correo para comprobante *
                      </label>
                      <input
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
                  <div class="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <strong>Transferencia de prueba (Sandbox):</strong>
                    Identificación exitosa <code class="rounded bg-black/40 px-1.5 py-0.5 font-mono text-amber-100">00-0000-8888</code> (se acredita solo ~15 s después) ·
                    Fallida <code class="rounded bg-black/40 px-1.5 py-0.5 font-mono text-amber-100">00-0000-9521</code>.
                  </div>
                }

                @if (transferInstructions(); as info) {
                  <div class="space-y-3 rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-5 text-sm text-emerald-100">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <p class="font-display font-bold text-emerald-200">Orden de transferencia bancaria creada</p>
                      <span class="rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-200">
                        {{ info.status }}
                      </span>
                    </div>
                    <p class="text-xs text-emerald-100/80">
                      Realizá la transferencia en tiempo real (SINPE PIN) por el monto exacto desde la cuenta registrada a tu identificación:
                    </p>
                    <div class="grid gap-3 rounded-xl border border-white/10 bg-[#06080F]/80 p-4 sm:grid-cols-2">
                      <div>
                        <p class="text-[11px] text-slate-400">Monto exacto</p>
                        <p class="font-mono text-lg font-bold text-white">{{ formatPrecio(info.amount, info.currency) }}</p>
                      </div>
                      <div>
                        <p class="text-[11px] text-slate-400">Cuenta IBAN destino</p>
                        <p class="font-mono text-sm font-bold text-cyan-300">
                          {{ info.iban ?? 'Ver instrucciones en tu correo / banco' }}
                        </p>
                      </div>
                    </div>
                    <p class="text-[11px] text-emerald-200/80">
                      ID de orden: <span class="font-mono text-white">{{ info.paymentIntentId }}</span>
                    </p>
                    <button
                      type="button"
                      (click)="transferInstructions.set(null)"
                      class="text-xs font-semibold text-cyan-300 underline hover:text-cyan-200"
                    >
                      Generar otra orden de transferencia
                    </button>
                  </div>
                } @else {
                  <form [formGroup]="transferForm" (ngSubmit)="enviarTransferencia()" class="space-y-4">
                    <div class="grid gap-3 sm:grid-cols-2">
                      <div class="space-y-1.5">
                        <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">
                          Tipo de identificación *
                        </label>
                        <select
                          formControlName="identificationType"
                          class="af-input h-10 w-full rounded-xl px-3 text-sm"
                        >
                          @for (t of identificationTypes; track t.value) {
                            <option [ngValue]="t.value">{{ t.label }}</option>
                          }
                        </select>
                      </div>

                      <div class="space-y-1.5">
                        <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">
                          Número de identificación (con guiones) *
                        </label>
                        <input
                          type="text"
                          formControlName="identification"
                          placeholder="01-1393-1919"
                          class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
                        />
                      </div>

                      <div class="space-y-1.5">
                        <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">
                          Nombre del titular de la cuenta bancaria *
                        </label>
                        <input
                          type="text"
                          formControlName="holderName"
                          placeholder="María Rodríguez"
                          class="af-input h-10 w-full rounded-xl px-3 text-sm"
                        />
                      </div>

                      <div class="space-y-1.5">
                        <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">
                          Correo para comprobante *
                        </label>
                        <input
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
        <h2 class="font-display text-lg font-semibold text-white">Historial de pagos</h2>
        @if (loading()) {
          <div class="py-8 text-center text-sm text-slate-400">Cargando pagos...</div>
        } @else if (pagos().length === 0) {
          <div class="af-glass rounded-2xl border-dashed border-white/15 px-6 py-10 text-center text-sm text-slate-400">
            No hay pagos registrados todavía.
          </div>
        } @else {
          <div class="space-y-2.5">
            @for (pago of pagos(); track pago.id) {
              <div class="af-glass flex flex-col justify-between gap-2 rounded-2xl p-4 sm:flex-row sm:items-center">
                <div>
                  <p class="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                    <span>{{ pago.planes?.nombre ?? 'Suscripción' }} · {{ pago.metodo.toUpperCase() }}</span>
                    @if (pago.provider && pago.provider !== 'manual') {
                      <span class="rounded bg-cyan-400/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-cyan-300 ring-1 ring-inset ring-cyan-400/30">
                        {{ pago.provider }}
                      </span>
                    }
                  </p>
                  <p class="font-mono text-xs text-slate-400">
                    Periodo: {{ formatFechaCorta(pago.periodo_desde) }} → {{ formatFechaCorta(pago.periodo_hasta) }}
                    @if (pago.referencia) {
                      • Ref: {{ pago.referencia }}
                    }
                  </p>
                </div>
                <p class="font-mono text-sm font-semibold text-cyan-300">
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
  readonly selectedMethod = signal<MetodoPagoTab>('tarjeta');
  readonly sinpeInstructions = signal<OnvoSinpeInstructionResponse | null>(null);
  readonly transferInstructions = signal<OnvoTransferInstructionResponse | null>(null);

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

      // Esperar al siguiente tick para asegurar que el contenedor esté visible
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

  estadoBadgeClass(estado: string): string {
    switch (estado) {
      case 'activa':
        return 'bg-emerald-400/10 text-emerald-300 ring-1 ring-inset ring-emerald-400/30';
      case 'trial':
        return 'bg-cyan-400/10 text-cyan-300 ring-1 ring-inset ring-cyan-400/30';
      case 'vencida':
      case 'suspendida':
        return 'bg-rose-400/10 text-rose-300 ring-1 ring-inset ring-rose-400/30';
      default:
        return 'bg-white/[0.06] text-slate-300 ring-1 ring-inset ring-white/10';
    }
  }
}
