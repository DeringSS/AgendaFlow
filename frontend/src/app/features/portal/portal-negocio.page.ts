import { HttpClient } from '@angular/common/http';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../core/config/environment';
import { PortalBrandingService } from '../../core/services/portal-branding.service';
import type { PortalPayload } from '../../core/models/api.models';
import { formatDuracion, formatPrecio } from '../../shared/utils/format.util';
import { AfIconComponent } from '../../shared/components/af-icon.component';

@Component({
  selector: 'app-portal-negocio-page',
  standalone: true,
  imports: [RouterLink, AfIconComponent],
  template: `
    @if (loading()) {
      <div class="py-16 text-center text-sm font-medium text-[#6E5B5F]">Cargando negocio...</div>
    } @else if (!portal()) {
      <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-12 text-center">
        <h1 class="font-editorial text-2xl font-bold text-[#1B1113]">Negocio no encontrado</h1>
        <p class="mt-1.5 text-sm text-[#524245]">
          Revisá que el enlace esté bien escrito o pedile al negocio su enlace actualizado.
        </p>
      </div>
    } @else {
      @let data = portal()!;
      <div class="space-y-6">
        <div class="af-card overflow-hidden rounded-2xl">
          <div class="px-6 py-8 text-white" [style.backgroundColor]="data.negocio.color_primario || '#5B0A14'">
            <div class="flex items-start gap-4">
              <div class="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-xl font-bold ring-1 ring-white/30">
                {{ data.negocio.nombre.charAt(0).toUpperCase() }}
              </div>
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h1 class="text-2xl font-bold tracking-tight">{{ data.negocio.nombre }}</h1>
                  @if (data.resenas_resumen && data.resenas_resumen.total > 0) {
                    <span class="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-white ring-1 ring-white/30">
                      ★ {{ data.resenas_resumen.promedio }}
                      <span class="opacity-85">({{ data.resenas_resumen.total }})</span>
                    </span>
                  }
                </div>
                @if (data.negocio.descripcion) {
                  <p class="mt-1 text-sm text-white/90">{{ data.negocio.descripcion }}</p>
                }
              </div>
            </div>
            <div class="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-white/90">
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
              <p class="text-sm text-[#524245]">Elegí tu servicio y reservá en menos de 1 minuto.</p>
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
          <div class="rounded-2xl border border-[#F2D39C] bg-[#FEF6E7] px-6 py-10 text-center">
            <h2 class="text-base font-semibold text-[#78350F]">Reservas temporalmente no disponibles</h2>
            <p class="mt-1 text-sm text-[#92400E]">
              Este negocio no está aceptando reservas en línea en este momento.
            </p>
          </div>
        } @else {
          <section class="space-y-3">
            <h2 class="text-lg font-bold text-[#1B1113]">Servicios</h2>
            <div class="space-y-3">
              @for (s of data.servicios; track s.id) {
                <div class="af-card af-card-interactive flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
                  <div>
                    <h3 class="font-bold text-[#1B1113]">{{ s.nombre }}</h3>
                    @if (s.descripcion) {
                      <p class="mt-0.5 text-sm text-[#524245]">{{ s.descripcion }}</p>
                    }
                    <p class="mt-2 flex flex-wrap items-center gap-2 font-mono text-xs text-[#6E5B5F]">
                      <span class="inline-flex items-center gap-1">
                        <app-icon name="clock" sizeClass="h-3.5 w-3.5 text-[#64748B]" />
                        {{ formatDuracion(s.duracion_min) }}
                      </span>
                      @if (s.requiere_adelanto && (s.adelanto_valor ?? 0) > 0) {
                        <span class="rounded-full border border-[#F2D39C] bg-[#FEF6E7] px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                          Seña:
                          {{
                            s.adelanto_tipo === 'porcentaje'
                              ? s.adelanto_valor + '%'
                              : formatPrecio(s.adelanto_valor!, data.negocio.moneda)
                          }}
                        </span>
                      }
                    </p>
                  </div>
                  <div class="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                    <span class="font-mono text-base font-semibold text-[#1C242B]">
                      {{ formatPrecio(s.precio, data.negocio.moneda) }}
                    </span>
                    <a
                      [routerLink]="['/b', data.negocio.slug, 'reservar']"
                      [queryParams]="{ servicio: s.id }"
                      class="af-btn-secondary inline-flex h-9 items-center rounded-lg px-3.5 text-sm font-semibold"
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
              <h2 class="text-lg font-bold text-[#1B1113]">Nuestro equipo</h2>
              <div class="grid gap-3 sm:grid-cols-2">
                @for (p of data.profesionales; track p.id) {
                  <div class="af-card flex items-start gap-3 rounded-2xl p-4">
                    <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#CBD5E1] bg-[#EEF2F5] text-sm font-bold text-[#1C242B]">
                      {{ p.nombre.charAt(0).toUpperCase() }}
                    </div>
                    <div>
                      <p class="font-bold text-[#1B1113]">{{ p.nombre }}</p>
                      @if (p.bio) {
                        <p class="mt-0.5 text-xs text-[#524245]">{{ p.bio }}</p>
                      }
                    </div>
                  </div>
                }
              </div>
            </section>
          }

          @if (data.resenas && data.resenas.length > 0) {
            <section class="space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h2 class="text-lg font-bold text-[#1B1113]">Reseñas verificadas</h2>
                @if (data.resenas_resumen && data.resenas_resumen.total > 0) {
                  <span class="font-mono text-xs font-semibold text-[#0F6B4B]">
                    ★ {{ data.resenas_resumen.promedio }} · {{ data.resenas_resumen.total }}
                    {{ data.resenas_resumen.total === 1 ? 'opinión' : 'opiniones' }}
                  </span>
                }
              </div>
              <div class="grid gap-3 sm:grid-cols-2">
                @for (r of data.resenas; track r.id) {
                  <div class="af-card space-y-2 rounded-2xl p-4">
                    <div class="flex items-start justify-between gap-2">
                      <div>
                        <p class="text-sm font-bold text-[#1B1113]">{{ r.cliente_nombre }}</p>
                        <p class="text-[11px] text-[#6E5B5F]">
                          {{ r.servicio_nombre ?? 'Cita completada' }}
                          @if (r.profesional_nombre) {
                            <span> · {{ r.profesional_nombre }}</span>
                          }
                        </p>
                      </div>
                      <span class="font-mono text-xs font-bold text-[#B45309]">
                        {{ '★'.repeat(r.calificacion) }}{{ '☆'.repeat(5 - r.calificacion) }}
                      </span>
                    </div>
                    @if (r.comentario) {
                      <p class="text-xs text-[#524245]">“{{ r.comentario }}”</p>
                    }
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
export class PortalNegocioPage implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly branding = inject(PortalBrandingService);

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
      this.branding.hideBranding.set(Boolean(data.negocio.ocultar_branding));
    } catch {
      this.portal.set(null);
      this.branding.hideBranding.set(false);
    } finally {
      this.loading.set(false);
    }
  }

  ngOnDestroy(): void {
    this.branding.hideBranding.set(false);
  }
}
