import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PortalApiService } from '../../core/services/portal-api.service';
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

@Component({
  selector: 'app-confirmada-page',
  standalone: true,
  imports: [RouterLink],
  template: `
    @if (loading()) {
      <div class="py-16 text-center text-sm font-medium text-slate-500">Cargando confirmación...</div>
    } @else if (!cita()) {
      <div class="space-y-4 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
        <h1 class="text-lg font-semibold text-slate-900">No encontramos esta reserva</h1>
        <p class="text-sm text-slate-500">Verificá que el enlace esté completo.</p>
        <a
          [routerLink]="['/b', slug()]"
          class="inline-flex h-10 items-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white"
        >
          Volver al portal
        </a>
      </div>
    } @else {
      @let c = cita()!;
      <div class="space-y-5">
        <div
          class="rounded-2xl px-6 py-8 text-center text-white"
          [style.backgroundColor]="c.negocio.color_primario || '#0f172a'"
        >
          <div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-2xl">
            ✓
          </div>
          <h1 class="text-2xl font-bold">
            {{ c.estado === 'confirmada' ? '¡Tu cita está confirmada!' : '¡Solicitud recibida!' }}
          </h1>
          <p class="mt-1 text-sm text-white/85">
            {{
              c.estado === 'confirmada'
                ? 'Te esperamos en ' + c.negocio.nombre
                : c.negocio.nombre + ' confirmará tu espacio en breve.'
            }}
          </p>
        </div>

        <!-- Resumen -->
        <div class="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div class="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
            <div>
              <p class="text-xs font-medium uppercase tracking-wide text-slate-500">Servicio</p>
              <p class="text-lg font-bold text-slate-900">{{ c.servicio }}</p>
            </div>
            <p class="text-lg font-bold text-slate-900">
              {{ formatPrecio(c.precio, c.negocio.moneda) }}
            </p>
          </div>

          <div class="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <p class="text-xs text-slate-500">Fecha</p>
              <p class="font-medium capitalize text-slate-900">
                {{ formatFechaLargaLocal(c.inicio, c.negocio.zona_horaria) }}
              </p>
            </div>
            <div>
              <p class="text-xs text-slate-500">Horario</p>
              <p class="font-medium text-slate-900">
                {{ formatHoraLocal(c.inicio, c.negocio.zona_horaria) }} –
                {{ formatHoraLocal(c.fin, c.negocio.zona_horaria) }}
                <span class="text-slate-500">({{ formatDuracion(c.duracion_min) }})</span>
              </p>
            </div>
            <div>
              <p class="text-xs text-slate-500">Profesional</p>
              <p class="font-medium text-slate-900">{{ c.profesional }}</p>
            </div>
            <div>
              <p class="text-xs text-slate-500">Reservado a nombre de</p>
              <p class="font-medium text-slate-900">{{ c.cliente_nombre }}</p>
            </div>
          </div>

          @if (c.negocio.direccion) {
            <div class="border-t border-slate-100 pt-3 text-sm">
              <p class="text-xs text-slate-500">Dirección</p>
              <p class="font-medium text-slate-800">{{ c.negocio.direccion }}</p>
              @if (c.negocio.google_maps_url) {
                <a
                  [href]="c.negocio.google_maps_url"
                  target="_blank"
                  rel="noreferrer"
                  class="mt-1 inline-block text-xs font-semibold text-sky-700 hover:underline"
                >
                  Abrir en Google Maps ↗
                </a>
              }
            </div>
          }
        </div>

        <!-- Acciones -->
        <div class="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">Guardar o compartir</p>
          <div class="grid gap-2.5 sm:grid-cols-2">
            <a
              [href]="googleCalendarUrl()"
              target="_blank"
              rel="noreferrer"
              class="inline-flex h-10 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              📅 Google Calendar
            </a>
            <button
              type="button"
              (click)="descargarIcs()"
              class="inline-flex h-10 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              ⬇️ Descargar .ics
            </button>
            @if (whatsappUrl()) {
              <a
                [href]="whatsappUrl()"
                target="_blank"
                rel="noreferrer"
                class="inline-flex h-10 items-center justify-center rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 sm:col-span-2"
              >
                💬 Enviar resumen por WhatsApp
              </a>
            }
          </div>
        </div>

        <!-- Enlace único de gestión -->
        <div class="space-y-3 rounded-2xl border border-slate-200 bg-slate-100/70 p-5">
          <p class="text-sm font-semibold text-slate-900">Guardá tu enlace personal</p>
          <p class="text-xs text-slate-600">
            Usá este enlace si necesitás consultar o cancelar tu cita más adelante (sin crear cuenta).
          </p>
          <div class="truncate rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-700">
            {{ citaUrl() }}
          </div>
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              (click)="copiarEnlace()"
              class="h-9 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Copiar enlace
            </button>
            <a
              [routerLink]="['/cita', token()]"
              class="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Ver / cancelar cita
            </a>
            <a
              [routerLink]="['/b', c.negocio.slug]"
              class="inline-flex h-9 items-center rounded-lg px-3 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Volver al negocio
            </a>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmadaPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(PortalApiService);
  private readonly toast = inject(ToastService);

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
      this.cita.set(await this.api.obtenerCitaPorToken(this.token()));
    } catch {
      this.cita.set(null);
    } finally {
      this.loading.set(false);
    }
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
