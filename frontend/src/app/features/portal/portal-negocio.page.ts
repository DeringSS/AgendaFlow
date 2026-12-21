import { HttpClient } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../core/config/environment';
import type { PortalPayload } from '../../core/models/api.models';
import { formatDuracion, formatPrecio } from '../../shared/utils/format.util';
import { AfIconComponent } from '../../shared/components/af-icon.component';

@Component({
  selector: 'app-portal-negocio-page',
  standalone: true,
  imports: [RouterLink, AfIconComponent],
  template: `
    @if (loading()) {
      <div class="py-16 text-center text-sm font-medium text-slate-400">Cargando negocio...</div>
    } @else if (!portal()) {
      <div class="af-glass rounded-2xl border-dashed border-white/15 px-6 py-12 text-center">
        <h1 class="font-display text-lg font-semibold text-white">Negocio no encontrado</h1>
        <p class="mt-1 text-sm text-slate-400">
          Revisá que el enlace esté bien escrito o pedile al negocio su enlace actualizado.
        </p>
      </div>
    } @else {
      @let data = portal()!;
      <div class="space-y-6">
        <div class="af-glass overflow-hidden rounded-2xl shadow-2xl shadow-black/40">
          <div class="px-6 py-8 text-white" [style.backgroundColor]="data.negocio.color_primario || '#0d1220'">
            <div class="flex items-start gap-4">
              <div class="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 font-display text-xl font-bold ring-1 ring-white/25 backdrop-blur">
                {{ data.negocio.nombre.charAt(0).toUpperCase() }}
              </div>
              <div class="min-w-0 flex-1">
                <h1 class="font-display text-2xl font-bold tracking-tight">{{ data.negocio.nombre }}</h1>
                @if (data.negocio.descripcion) {
                  <p class="mt-1 text-sm text-white/85">{{ data.negocio.descripcion }}</p>
                }
              </div>
            </div>
            <div class="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-white/85">
              @if (data.negocio.direccion) {
                <span class="inline-flex items-center gap-1.5">
                  <app-icon name="map-pin" sizeClass="h-3.5 w-3.5" />
                  {{ data.negocio.direccion }}
                </span>
              }
              @if (data.negocio.whatsapp) {
                <span class="inline-flex items-center gap-1.5 font-mono">
                  <app-icon name="phone" sizeClass="h-3.5 w-3.5" />
                  {{ data.negocio.whatsapp }}
                </span>
              }
            </div>
          </div>

          @if (data.disponible) {
            <div class="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p class="text-sm text-slate-300">Elegí tu servicio y reservá en menos de 1 minuto.</p>
              <a
                [routerLink]="['/b', data.negocio.slug, 'reservar']"
                class="af-btn-primary inline-flex h-10 items-center justify-center rounded-xl px-5 text-sm"
              >
                Agendar cita
              </a>
            </div>
          }
        </div>

        @if (!data.disponible) {
          <div class="rounded-2xl border border-amber-400/30 bg-amber-500/10 px-6 py-10 text-center backdrop-blur">
            <h2 class="font-display text-base font-semibold text-amber-200">Reservas temporalmente no disponibles</h2>
            <p class="mt-1 text-sm text-amber-100/80">
              Este negocio no está aceptando reservas en línea en este momento.
            </p>
          </div>
        } @else {
          <section class="space-y-3">
            <h2 class="font-display text-lg font-bold text-white">Servicios</h2>
            <div class="space-y-3">
              @for (s of data.servicios; track s.id) {
                <div class="af-glass af-glass-hover flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
                  <div>
                    <h3 class="font-display font-semibold text-white">{{ s.nombre }}</h3>
                    @if (s.descripcion) {
                      <p class="mt-0.5 text-sm text-slate-400">{{ s.descripcion }}</p>
                    }
                    <p class="mt-2 inline-flex items-center gap-1 font-mono text-xs text-slate-400">
                      <app-icon name="clock" sizeClass="h-3.5 w-3.5 text-cyan-400/80" />
                      {{ formatDuracion(s.duracion_min) }}
                    </p>
                  </div>
                  <div class="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                    <span class="font-mono text-base font-semibold text-cyan-300">
                      {{ formatPrecio(s.precio, data.negocio.moneda) }}
                    </span>
                    <a
                      [routerLink]="['/b', data.negocio.slug, 'reservar']"
                      [queryParams]="{ servicio: s.id }"
                      class="af-btn-secondary inline-flex h-9 items-center rounded-lg px-3.5 text-sm font-medium"
                    >
                      Reservar
                    </a>
                  </div>
                </div>
              }
            </div>
          </section>

          @if (data.profesionales.length > 0) {
            <section class="space-y-3">
              <h2 class="font-display text-lg font-bold text-white">Nuestro equipo</h2>
              <div class="grid gap-3 sm:grid-cols-2">
                @for (p of data.profesionales; track p.id) {
                  <div class="af-glass flex items-start gap-3 rounded-2xl p-4">
                    <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cyan-400/15 font-display text-sm font-bold text-cyan-300 ring-1 ring-cyan-400/35">
                      {{ p.nombre.charAt(0).toUpperCase() }}
                    </div>
                    <div>
                      <p class="font-display font-semibold text-white">{{ p.nombre }}</p>
                      @if (p.bio) {
                        <p class="mt-0.5 text-xs text-slate-400">{{ p.bio }}</p>
                      }
                    </div>
                  </div>
                }
              </div>
            </section>
          }
        }
      </div>
    }
  `,
})
export class PortalNegocioPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  readonly loading = signal(true);
  readonly portal = signal<PortalPayload | null>(null);
  readonly formatPrecio = formatPrecio;
  readonly formatDuracion = formatDuracion;

  async ngOnInit(): Promise<void> {
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    try {
      const data = await firstValueFrom(
        this.http.get<PortalPayload>(`${environment.apiUrl}/portal/${encodeURIComponent(slug)}`),
      );
      this.portal.set(data);
    } catch {
      this.portal.set(null);
    } finally {
      this.loading.set(false);
    }
  }
}
