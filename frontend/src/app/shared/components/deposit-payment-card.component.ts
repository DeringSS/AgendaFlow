import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PortalApiService } from '../../core/services/portal-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { CitaToken } from '../../core/models/api.models';
import { formatHoraLocal, formatPrecio, getApiErrorMessage } from '../utils/format.util';
import { buildWhatsappUrl } from '../utils/calendar.util';

@Component({
  selector: 'app-deposit-payment-card',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-4 rounded-2xl border border-[#F2D39C] bg-[#FEF6E7] p-5 text-[#78350F]">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p class="text-sm font-bold text-[#78350F]">
            Completá tu seña para confirmar la cita
          </p>
          <p class="mt-0.5 text-xs text-[#92400E]">
            Tu espacio queda reservado temporalmente
            @if (cita().expira_pago_en) {
              <span>
                hasta las
                <strong class="font-mono">{{ formatHoraLocal(cita().expira_pago_en!, cita().negocio.zona_horaria) }}</strong>
              </span>
            } @else {
              <span>por unos minutos</span>
            }
          </p>
        </div>
        <span class="rounded-xl border border-[#F2D39C] bg-white px-3 py-1 font-mono text-base font-bold text-[#8F0417]">
          {{ formatPrecio(cita().adelanto_requerido ?? 0, cita().negocio.moneda) }}
        </span>
      </div>

      @if (!loadingStatus() && !onvoReady()) {
        <div class="space-y-2.5 rounded-xl border border-[#F2D39C] bg-white p-4 text-xs text-[#524245]">
          <p class="font-semibold text-[#1B1113]">
            Coordiná el pago de la seña directamente con {{ cita().negocio.nombre }}
          </p>
          <p>
            El negocio confirmará tu espacio apenas reciba el comprobante de SINPE Móvil o transferencia.
          </p>
          @if (whatsappUrl()) {
            <a
              [href]="whatsappUrl()"
              target="_blank"
              rel="noreferrer"
              class="inline-flex h-9 items-center rounded-lg bg-[#0F6B4B] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-95"
            >
              Enviar comprobante por WhatsApp
            </a>
          }
        </div>
      } @else {
        <div class="space-y-3 rounded-xl border border-[#F2D39C] bg-white p-4 text-[#1B1113]">
          <div class="inline-flex rounded-lg border border-[var(--af-border)] bg-[#F4EEED] p-0.5 text-xs font-semibold">
            <button
              type="button"
              (click)="metodo.set('sinpe')"
              class="rounded-md px-3 py-1.5 transition-colors"
              [class]="metodo() === 'sinpe' ? 'bg-[#E11D3A] text-white' : 'text-[#524245] hover:text-[#1B1113]'"
            >
              SINPE Móvil
            </button>
            <button
              type="button"
              (click)="metodo.set('tarjeta')"
              class="rounded-md px-3 py-1.5 transition-colors"
              [class]="metodo() === 'tarjeta' ? 'bg-[#E11D3A] text-white' : 'text-[#524245] hover:text-[#1B1113]'"
            >
              Tarjeta
            </button>
          </div>

          @if (paymentIntentId()) {
            <div class="space-y-2.5 rounded-xl border border-[#B6DFD0] bg-[#EAF6F1] p-3.5 text-xs text-[#0F6B4B]">
              <p class="font-bold">Orden de pago iniciada</p>
              @if (sinpeDestination()) {
                <p>
                  Transferí
                  <strong class="font-mono">{{ formatPrecio(cita().adelanto_requerido ?? 0, cita().negocio.moneda) }}</strong>
                  al número SINPE Móvil <strong class="font-mono">{{ sinpeDestination() }}</strong>.
                </p>
              } @else {
                <p>Completá la autorización en ONVO Pay y luego tocá el botón para verificar tu pago.</p>
              }
              <p class="font-mono text-[11px] opacity-85">Ref: {{ paymentIntentId() }}</p>
              <button
                type="button"
                [disabled]="verifying()"
                (click)="verificarPago()"
                class="af-btn-primary h-9 rounded-lg px-4 text-xs font-semibold disabled:opacity-50"
              >
                {{ verifying() ? 'Verificando...' : 'Ya realicé el pago · Verificar' }}
              </button>
            </div>
          } @else if (metodo() === 'sinpe') {
            <form (ngSubmit)="iniciarSinpe()" class="grid gap-2.5 sm:grid-cols-2">
              <div class="space-y-1">
                <label for="dep-phone" class="block text-[11px] font-semibold uppercase tracking-wider text-[#524245]">Tu teléfono SINPE</label>
                <input
                  id="dep-phone"
                  type="tel"
                  name="phoneNumber"
                  required
                  [(ngModel)]="phoneNumber"
                  placeholder="8888-7766"
                  class="af-input h-9 w-full rounded-lg px-2.5 font-mono text-xs"
                />
              </div>
              <div class="space-y-1">
                <label for="dep-id" class="block text-[11px] font-semibold uppercase tracking-wider text-[#524245]">Cédula / identificación</label>
                <input
                  id="dep-id"
                  type="text"
                  name="identification"
                  required
                  [(ngModel)]="identification"
                  placeholder="112340567"
                  class="af-input h-9 w-full rounded-lg px-2.5 font-mono text-xs"
                />
              </div>
              <div class="space-y-1">
                <label for="dep-name" class="block text-[11px] font-semibold uppercase tracking-wider text-[#524245]">Nombre completo</label>
                <input
                  id="dep-name"
                  type="text"
                  name="holderName"
                  required
                  [(ngModel)]="holderName"
                  class="af-input h-9 w-full rounded-lg px-2.5 text-xs"
                />
              </div>
              <div class="space-y-1">
                <label for="dep-email" class="block text-[11px] font-semibold uppercase tracking-wider text-[#524245]">Correo para recibo</label>
                <input
                  id="dep-email"
                  type="email"
                  name="email"
                  required
                  [(ngModel)]="email"
                  placeholder="vos@correo.cr"
                  class="af-input h-9 w-full rounded-lg px-2.5 text-xs"
                />
              </div>
              <div class="sm:col-span-2 flex justify-end pt-1">
                <button
                  type="submit"
                  [disabled]="processing()"
                  class="af-btn-primary h-9 rounded-lg px-4 text-xs font-semibold disabled:opacity-50"
                >
                  {{ processing() ? 'Iniciando SINPE...' : 'Pagar seña con SINPE Móvil' }}
                </button>
              </div>
            </form>
          } @else {
            <div class="space-y-2.5 text-xs text-[#524245]">
              <p>
                Generamos una orden segura PCI-DSS vía <strong>ONVO Pay</strong> por el monto exacto de la seña.
              </p>
              <button
                type="button"
                [disabled]="processing()"
                (click)="iniciarTarjeta()"
                class="af-btn-primary h-9 rounded-lg px-4 text-xs font-semibold disabled:opacity-50"
              >
                {{ processing() ? 'Generando orden...' : 'Iniciar pago con tarjeta' }}
              </button>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class DepositPaymentCardComponent implements OnInit {
  readonly token = input.required<string>();
  readonly cita = input.required<CitaToken>();
  readonly paid = output<CitaToken>();

  private readonly api = inject(PortalApiService);
  private readonly toast = inject(ToastService);

  readonly loadingStatus = signal(true);
  readonly onvoReady = signal(false);
  readonly metodo = signal<'sinpe' | 'tarjeta'>('sinpe');
  readonly processing = signal(false);
  readonly verifying = signal(false);
  readonly paymentIntentId = signal('');
  readonly sinpeDestination = signal('');

  readonly formatPrecio = formatPrecio;
  readonly formatHoraLocal = formatHoraLocal;

  phoneNumber = '';
  identification = '';
  holderName = '';
  email = '';

  async ngOnInit(): Promise<void> {
    this.holderName = this.cita().cliente_nombre ?? '';
    try {
      const status = await this.api.obtenerEstadoPagoCita(this.token());
      this.onvoReady.set(Boolean(status.onvoConfigured));
    } catch {
      this.onvoReady.set(false);
    } finally {
      this.loadingStatus.set(false);
    }
  }

  whatsappUrl(): string {
    const c = this.cita();
    if (!c.negocio.whatsapp) return '';
    return buildWhatsappUrl(
      c.negocio.whatsapp,
      `Hola ${c.negocio.nombre}, adjunto el comprobante de la seña (${formatPrecio(c.adelanto_requerido ?? 0, c.negocio.moneda)}) para confirmar mi cita de ${c.servicio}.`,
    );
  }

  async iniciarSinpe(): Promise<void> {
    if (!this.phoneNumber.trim() || !this.identification.trim() || !this.holderName.trim() || !this.email.trim()) {
      this.toast.error('Completá todos los datos para iniciar el SINPE Móvil.');
      return;
    }
    this.processing.set(true);
    try {
      const res = await this.api.iniciarSinpePagoCita(this.token(), {
        phoneNumber: this.phoneNumber.trim(),
        identificationType: 1,
        identification: this.identification.trim(),
        holderName: this.holderName.trim(),
        email: this.email.trim(),
      });
      this.paymentIntentId.set(res.paymentIntentId);
      this.sinpeDestination.set(res.destinationPhone);
      if (res.status === 'succeeded') {
        await this.verificarPago();
      } else {
        this.toast.success('Solicitud SINPE iniciada. Realizá el pago y verificá.');
      }
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.processing.set(false);
    }
  }

  async iniciarTarjeta(): Promise<void> {
    this.processing.set(true);
    try {
      const res = await this.api.crearIntentPagoCita(this.token());
      this.paymentIntentId.set(res.paymentIntentId);
      this.sinpeDestination.set('');
      this.toast.show('Orden de tarjeta creada en ONVO Pay', 'info');
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.processing.set(false);
    }
  }

  async verificarPago(): Promise<void> {
    const id = this.paymentIntentId();
    if (!id) return;
    this.verifying.set(true);
    try {
      const res = await this.api.confirmarPagoCita(this.token(), id);
      if (res.confirmed) {
        const updated = await this.api.obtenerCitaPorToken(this.token());
        this.paid.emit(updated);
        this.toast.success('¡Seña confirmada! Tu cita ya quedó agendada.');
      } else {
        this.toast.show(`Pago aún en estado: ${res.status}. Intentá en unos segundos.`, 'info');
      }
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.verifying.set(false);
    }
  }
}
