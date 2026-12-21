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
import { AfIconComponent } from '../../shared/components/af-icon.component';

@Component({
  selector: 'app-confirmada-page',
  standalone: true,
  imports: [RouterLink, AfIconComponent],
  template: `
    @if (loading()) {
      <div class="py-16 text-center text-sm font-medium text-slate-400">Cargando confirmación...</div>
    } @else if (!cita()) {
      <div class="af-glass space-y-4 rounded-2xl border-dashed border-white/15 px-6 py-12 text-center">
        <h1 class="font-display text-lg font-semibold text-white">No encontramos esta reserva</h1>
        <p class="text-sm text-slate-400">Verificá que el enlace esté completo.</p>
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
          class="rounded-2xl px-6 py-8 text-center text-white shadow-xl"
          [style.backgroundColor]="c.negocio.color_primario || '#0d1220'"
        >
          <div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/20 ring-1 ring-white/30 backdrop-blur">
            <app-icon name="check" sizeClass="h-6 w-6" />
          </div>
          <h1 class="font-display text-2xl font-bold">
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
        <div class="af-glass space-y-3 rounded-2xl p-6">
          <div class="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-3">
            <div>
              <p class="text-xs font-medium uppercase tracking-wider text-slate-400">Servicio</p>
              <p class="font-display text-lg font-bold text-white">{{ c.servicio }}</p>
            </div>
            <p class="font-mono text-lg font-semibold text-cyan-300">
              {{ formatPrecio(c.precio, c.negocio.moneda) }}
            </p>
          </div>

          <div class="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <p class="text-xs text-slate-400">Fecha</p>
              <p class="font-medium capitalize text-white">
                {{ formatFechaLargaLocal(c.inicio, c.negocio.zona_horaria) }}
              </p>
            </div>
            <div>
              <p class="text-xs text-slate-400">Horario</p>
              <p class="font-mono font-medium text-white">
                {{ formatHoraLocal(c.inicio, c.negocio.zona_horaria) }} –
                {{ formatHoraLocal(c.fin, c.negocio.zona_horaria) }}
                <span class="text-slate-400">({{ formatDuracion(c.duracion_min) }})</span>
              </p>
            </div>
            <div>
              <p class="text-xs text-slate-400">Profesional</p>
              <p class="font-medium text-white">{{ c.profesional }}</p>
            </div>
            <div>
              <p class="text-xs text-slate-400">Reservado a nombre de</p>
              <p class="font-medium text-white">{{ c.cliente_nombre }}</p>
            </div>
          </div>

          @if (c.negocio.direccion) {
            <div class="border-t border-white/[0.08] pt-3 text-sm">
              <p class="text-xs text-slate-400">Dirección</p>
              <p class="font-medium text-slate-200">{{ c.negocio.direccion }}</p>
              @if (c.negocio.google_maps_url) {
                <a
                  [href]="c.negocio.google_maps_url"
                  target="_blank"
                  rel="noreferrer"
                  class="mt-1 inline-block text-xs font-semibold text-cyan-300 hover:text-cyan-200 hover:underline"
                >
                  Abrir en Google Maps ↗
                </a>
              }
            </div>
          }
        </div>

        <!-- Acciones -->
        <div class="af-glass space-y-3 rounded-2xl p-5">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-400">Guardar o compartir</p>
          <div class="grid gap-2.5 sm:grid-cols-2">
            <a
              [href]="googleCalendarUrl()"
              target="_blank"
              rel="noreferrer"
              class="af-btn-secondary inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium"
            >
              <app-icon name="calendar" sizeClass="h-4 w-4 text-cyan-400" />
              Google Calendar
            </a>
            <button
              type="button"
              (click)="descargarIcs()"
              class="af-btn-secondary inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium"
            >
              <app-icon name="download" sizeClass="h-4 w-4 text-cyan-400" />
              Descargar .ics
            </button>
            @if (whatsappUrl()) {
              <a
                [href]="whatsappUrl()"
                target="_blank"
                rel="noreferrer"
                class="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/20 px-4 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-500/30 sm:col-span-2"
              >
                <app-icon name="chat" sizeClass="h-4 w-4" />
                Enviar resumen por WhatsApp
              </a>
            }
          </div>
        </div>

        <!-- Enlace único de gestión -->
        <div class="space-y-3 rounded-2xl border border-cyan-400/25 bg-cyan-500/[0.07] p-5 backdrop-blur">
          <p class="font-display text-sm font-semibold text-white">Guardá tu enlace personal</p>
          <p class="text-xs text-slate-300">
            Usá este enlace si necesitás consultar o cancelar tu cita más adelante (sin crear cuenta).
          </p>
          <div class="truncate rounded-xl border border-white/10 bg-[#06080F]/80 px-3 py-2 font-mono text-xs text-cyan-300">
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
              class="inline-flex h-9 items-center rounded-lg px-3 text-xs font-medium text-slate-300 hover:text-white"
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
