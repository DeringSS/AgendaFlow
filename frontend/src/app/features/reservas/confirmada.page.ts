import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PortalApiService } from '../../core/services/portal-api.service';
import { PortalBrandingService } from '../../core/services/portal-branding.service';
import { ToastService } from '../../core/services/toast.service';
import type { CitaToken } from '../../core/models/api.models';
import {
  formatDuracion,
  formatFechaLargaLocal,
  formatHoraLocal,
  formatPrecio,
} from '../../shared/utils/format.util';
import {
  buildGoogleCalendarUrl,
  buildWhatsappUrl,
  downloadIcsFile,
} from '../../shared/utils/calendar.util';
import { AfIconComponent } from '../../shared/components/af-icon.component';
import { DepositPaymentCardComponent } from '../../shared/components/deposit-payment-card.component';

@Component({
  selector: 'app-confirmada-page',
  standalone: true,
  imports: [RouterLink, AfIconComponent, DepositPaymentCardComponent],
  template: `
    @if (loading()) {
      <div class="py-16 text-center text-sm font-medium text-[#6E5B5F]">Cargando confirmación...</div>
    } @else if (!cita()) {
      <div class="af-card space-y-4 rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-12 text-center">
        <h1 class="font-editorial text-2xl font-bold text-[#1B1113]">No encontramos esta reserva</h1>
        <p class="text-sm text-[#524245]">Verificá que el enlace esté completo.</p>
        <a
          [routerLink]="['/b', slug()]"
          class="af-btn-primary inline-flex h-10 items-center rounded-xl px-4 text-sm"
        >
          Volver al portal
        </a>
      </div>
    } @else {
      @let c = cita()!;
      <div class="space-y-5">
        <div
          class="rounded-2xl px-6 py-8 text-center text-white"
          [style.backgroundColor]="c.negocio.color_primario || '#5B0A14'"
        >
          <div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/20 ring-1 ring-white/30">
            <app-icon name="check" sizeClass="h-6 w-6" />
          </div>
          <h1 class="text-2xl font-bold">
            {{
              c.estado === 'confirmada'
                ? '¡Tu cita está confirmada!'
                : c.estado === 'pendiente_pago'
                  ? '¡Casi listo! Completá tu seña'
                  : '¡Solicitud recibida!'
            }}
          </h1>
          <p class="mt-1 text-sm text-white/90">
            {{
              c.estado === 'confirmada'
                ? 'Te esperamos en ' + c.negocio.nombre
                : c.estado === 'pendiente_pago'
                  ? 'Tu espacio quedó reservado temporalmente mientras confirmás el adelanto.'
                  : c.negocio.nombre + ' confirmará tu espacio en breve.'
            }}
          </p>
        </div>

        @if (c.estado === 'pendiente_pago') {
          <app-deposit-payment-card
            [token]="token()"
            [cita]="c"
            (paid)="cita.set($event)"
          />
        } @else if ((c.adelanto_pagado ?? 0) > 0) {
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#B6DFD0] bg-[#EAF6F1] px-5 py-3 text-sm text-[#0F6B4B]">
            <span class="font-bold">Adelanto pagado: <span class="font-mono">{{ formatPrecio(c.adelanto_pagado!, c.negocio.moneda) }}</span></span>
            <span class="font-mono text-xs">
              Saldo en el local: {{ formatPrecio(saldoRestante(c), c.negocio.moneda) }}
            </span>
          </div>
        }

        <!-- Resumen -->
        <div class="af-card space-y-3 rounded-2xl p-6">
          <div class="flex items-start justify-between gap-4 border-b border-[var(--af-border)] pb-3">
            <div>
              <p class="text-xs font-semibold uppercase tracking-wider text-[#6E5B5F]">Servicio</p>
              <p class="text-lg font-bold text-[#1B1113]">{{ c.servicio }}</p>
            </div>
            <p class="font-mono text-lg font-semibold text-[#1C242B]">
              {{ formatPrecio(c.precio, c.negocio.moneda) }}
            </p>
          </div>

          <div class="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <p class="text-xs text-[#6E5B5F]">Fecha</p>
              <p class="font-semibold capitalize text-[#1B1113]">
                {{ formatFechaLargaLocal(c.inicio, c.negocio.zona_horaria) }}
              </p>
            </div>
            <div>
              <p class="text-xs text-[#6E5B5F]">Horario</p>
              <p class="font-mono font-semibold text-[#1B1113]">
                {{ formatHoraLocal(c.inicio, c.negocio.zona_horaria) }} –
                {{ formatHoraLocal(c.fin, c.negocio.zona_horaria) }}
                <span class="text-[#6E5B5F]">({{ formatDuracion(c.duracion_min) }})</span>
              </p>
            </div>
            <div>
              <p class="text-xs text-[#6E5B5F]">Profesional</p>
              <p class="font-semibold text-[#1B1113]">{{ c.profesional }}</p>
            </div>
            <div>
              <p class="text-xs text-[#6E5B5F]">Reservado a nombre de</p>
              <p class="font-semibold text-[#1B1113]">{{ c.cliente_nombre }}</p>
            </div>
          </div>

          @if (c.negocio.direccion) {
            <div class="border-t border-[var(--af-border)] pt-3 text-sm">
              <p class="text-xs text-[#6E5B5F]">Dirección</p>
              <p class="font-medium text-[#1B1113]">{{ c.negocio.direccion }}</p>
              @if (c.negocio.google_maps_url) {
                <a
                  [href]="c.negocio.google_maps_url"
                  target="_blank"
                  rel="noreferrer"
                  class="mt-1 inline-block text-xs font-semibold text-[#334155] underline-offset-4 hover:text-[#1C242B] hover:underline"
                >
                  Abrir en Google Maps ↗
                </a>
              }
            </div>
          }
        </div>

        <!-- Acciones -->
        <div class="af-card space-y-3 rounded-2xl p-5">
          <p class="text-xs font-semibold uppercase tracking-wider text-[#6E5B5F]">Guardar o compartir</p>
          <div class="grid gap-2.5 sm:grid-cols-2">
            <a
              [href]="googleCalendarUrl()"
              target="_blank"
              rel="noreferrer"
              class="af-btn-secondary inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <app-icon name="calendar" sizeClass="h-4 w-4 text-[#475569]" />
              Google Calendar
            </a>
            <button
              type="button"
              (click)="descargarIcs()"
              class="af-btn-secondary inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <app-icon name="download" sizeClass="h-4 w-4 text-[#475569]" />
              Descargar .ics
            </button>
            @if (whatsappUrl()) {
              <a
                [href]="whatsappUrl()"
                target="_blank"
                rel="noreferrer"
                class="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#B6DFD0] bg-[#EAF6F1] px-4 text-sm font-semibold text-[#0F6B4B] transition-colors hover:bg-[#d7efe5] sm:col-span-2"
              >
                <app-icon name="chat" sizeClass="h-4 w-4" />
                Enviar resumen por WhatsApp
              </a>
            }
          </div>
        </div>

        <!-- Enlace único de gestión -->
        <div class="space-y-3 rounded-2xl border border-[#CBD5E1] bg-[#EEF2F5] p-5">
          <p class="text-sm font-bold text-[#1C242B]">Guardá tu enlace personal</p>
          <p class="text-xs text-[#475569]">
            Usá este enlace si necesitás consultar o cancelar tu cita más adelante (sin crear cuenta).
          </p>
          <div class="truncate rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-xs text-[#1C242B]">
            {{ citaUrl() }}
          </div>
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              (click)="copiarEnlace()"
              class="af-btn-primary h-9 rounded-lg px-4 text-xs"
            >
              Copiar enlace
            </button>
            <a
              [routerLink]="['/cita', token()]"
              class="af-btn-secondary inline-flex h-9 items-center rounded-lg px-4 text-xs font-semibold"
            >
              Ver / cancelar cita
            </a>
            <a
              [routerLink]="['/b', c.negocio.slug]"
              class="inline-flex h-9 items-center rounded-lg px-3 text-xs font-semibold text-[#1C242B] hover:underline"
            >
              Volver al negocio
            </a>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmadaPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(PortalApiService);
  private readonly toast = inject(ToastService);
  private readonly branding = inject(PortalBrandingService);

  readonly loading = signal(true);
  readonly slug = signal('');
  readonly token = signal('');
  readonly cita = signal<CitaToken | null>(null);

  readonly formatPrecio = formatPrecio;
  readonly formatDuracion = formatDuracion;
  readonly formatHoraLocal = formatHoraLocal;
  readonly formatFechaLargaLocal = formatFechaLargaLocal;

  readonly citaUrl = computed(() => `${window.location.origin}/cita/${this.token()}`);

  readonly googleCalendarUrl = computed(() => {
    const c = this.cita();
    if (!c) return '';
    return buildGoogleCalendarUrl({
      title: `${c.servicio} — ${c.negocio.nombre}`,
      startIso: c.inicio,
      endIso: c.fin,
      location: c.negocio.direccion,
      details: `Profesional: ${c.profesional}\nGestionar cita: ${this.citaUrl()}`,
    });
  });

  readonly whatsappUrl = computed(() => {
    const c = this.cita();
    if (!c?.negocio.whatsapp) return '';
    const fecha = formatFechaLargaLocal(c.inicio, c.negocio.zona_horaria);
    const hora = formatHoraLocal(c.inicio, c.negocio.zona_horaria);
    const msg = `Hola ${c.negocio.nombre}, acabo de agendar *${c.servicio}* con ${c.profesional} para el ${fecha} a las ${hora}. Nombre: ${c.cliente_nombre}. Link: ${this.citaUrl()}`;
    return buildWhatsappUrl(c.negocio.whatsapp, msg);
  });

  async ngOnInit(): Promise<void> {
    this.slug.set(this.route.snapshot.paramMap.get('slug') ?? '');
    this.token.set(this.route.snapshot.paramMap.get('token') ?? '');
    try {
      const data = await this.api.obtenerCitaPorToken(this.token());
      this.cita.set(data);
      this.branding.hideBranding.set(Boolean(data.negocio.ocultar_branding));
    } catch {
      this.cita.set(null);
      this.branding.hideBranding.set(false);
    } finally {
      this.loading.set(false);
    }
  }

  saldoRestante(c: CitaToken): number {
    return Math.max(0, c.precio - (c.adelanto_pagado ?? 0));
  }

  ngOnDestroy(): void {
    this.branding.hideBranding.set(false);
  }

  descargarIcs(): void {
    const c = this.cita();
    if (!c) return;
    downloadIcsFile({
      filename: `cita-${c.negocio.slug}.ics`,
      title: `${c.servicio} — ${c.negocio.nombre}`,
      startIso: c.inicio,
      endIso: c.fin,
      location: c.negocio.direccion,
      details: `Profesional: ${c.profesional}\nGestionar cita: ${this.citaUrl()}`,
    });
    this.toast.success('Archivo .ics descargado');
  }

  async copiarEnlace(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.citaUrl());
      this.toast.success('Enlace de tu cita copiado');
    } catch {
      this.toast.show(this.citaUrl(), 'info');
    }
  }
}
