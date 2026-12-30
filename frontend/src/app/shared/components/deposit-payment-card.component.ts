import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { PortalApiService } from '../../core/services/portal-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { CitaToken } from '../../core/models/api.models';
import { formatHoraLocal, formatPrecio, getApiErrorMessage } from '../utils/format.util';
import { buildWhatsappUrl } from '../utils/calendar.util';

@Component({
  selector: 'app-deposit-payment-card',
  standalone: true,
  imports: [],
  template: `
    <div class="space-y-4 rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] p-5 text-[#1C242B]">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p class="text-sm font-bold text-[#1C242B]">
            Completá tu seña para confirmar la cita
          </p>
          <p class="mt-0.5 text-xs text-[#475569]">
            Tu espacio queda reservado temporalmente
            @if (cita().expira_pago_en) {
              <span>
                hasta las
                <strong class="font-mono text-[#1C242B]">{{ formatHoraLocal(cita().expira_pago_en!, cita().negocio.zona_horaria) }}</strong>
              </span>
            } @else {
              <span>por unos minutos</span>
            }
          </p>
        </div>
        <span class="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1 font-mono text-base font-bold text-[#1C242B]">
          {{ formatPrecio(cita().adelanto_requerido ?? 0, cita().negocio.moneda) }}
        </span>
      </div>

      @if (!loadingStatus() && !onvoReady()) {
        <div class="space-y-2.5 rounded-xl border border-[#E2E8F0] bg-white p-4 text-xs text-[#475569]">
          <p class="font-semibold text-[#1C242B]">
            Coordiná el pago de la seña directamente con {{ cita().negocio.nombre }}
          </p>
          <p>
            El negocio confirmará tu espacio apenas reciba el comprobante de pago.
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
        <div class="space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-4 text-[#1C242B]">
          @if (paymentIntentId()) {
            <div class="space-y-2.5 rounded-xl border border-[#B6DFD0] bg-[#EAF6F1] p-3.5 text-xs text-[#0F6B4B]">
              <p class="font-bold">Orden de pago iniciada</p>
              <p>Completá la autorización en ONVO Pay y luego tocá el botón para verificar tu pago.</p>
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
          } @else {
            <div class="space-y-3 text-xs text-[#475569]">
              <p>
                Generamos una orden segura PCI-DSS con <strong class="text-[#1C242B]">tarjeta</strong> vía <strong class="text-[#1C242B]">ONVO Pay</strong> por el monto exacto de la seña.
              </p>
              <button
                type="button"
                [disabled]="processing()"
                (click)="iniciarTarjeta()"
                class="af-btn-primary h-10 rounded-lg px-4 text-xs font-semibold disabled:opacity-50"
              >
                {{ processing() ? 'Generando orden...' : 'Pagar seña con tarjeta' }}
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
  readonly processing = signal(false);
  readonly verifying = signal(false);
  readonly paymentIntentId = signal('');

  readonly formatPrecio = formatPrecio;
  readonly formatHoraLocal = formatHoraLocal;

  async ngOnInit(): Promise<void> {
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

  async iniciarTarjeta(): Promise<void> {
    this.processing.set(true);
    try {
      const res = await this.api.crearIntentPagoCita(this.token());
      this.paymentIntentId.set(res.paymentIntentId);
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
