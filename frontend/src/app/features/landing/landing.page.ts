import { HttpClient } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../core/config/environment';
import type { Plan } from '../../core/models/api.models';
import { ChronoOrbital3dComponent } from '../../shared/components/chrono-orbital-3d.component';
import { formatPrecio } from '../../shared/utils/format.util';

@Component({
  selector: 'app-landing-page',
  standalone: true,
  imports: [RouterLink, ChronoOrbital3dComponent],
  template: `
    <div>
      <!-- Hero Split with Chrono-Orbital 3D -->
      <section class="relative mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-16 lg:pb-24 lg:pt-20">
        <div class="grid items-center gap-10 lg:grid-cols-12 lg:gap-6">
          <div class="space-y-6 text-center lg:col-span-6 lg:text-left">
            <div class="inline-flex items-center gap-2 rounded-full border border-cyan-400/25 bg-cyan-400/[0.08] px-3.5 py-1.5 text-xs font-medium text-cyan-200 backdrop-blur">
              <span class="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]"></span>
              14 días gratis · Reservas en tiempo real
            </div>

            <h1 class="font-display text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.4rem]">
              Llená tu agenda sin
              <span class="af-text-gradient">contestar mensajes</span>
              todo el día
            </h1>

            <p class="mx-auto max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg lg:mx-0">
              Compartí un solo enlace en Instagram o WhatsApp. Tus clientes ven precios y horarios reales y reservan en segundos con protección atómica contra choques.
            </p>

            <div class="flex flex-col items-center gap-3 pt-1 sm:flex-row sm:justify-center lg:justify-start">
              <a
                routerLink="/registro"
                class="af-btn-primary inline-flex h-12 w-full items-center justify-center rounded-xl px-6 text-sm sm:w-auto sm:text-base"
              >
                Registrarse gratis
              </a>
              <a
                routerLink="/b/barberia-el-patron"
                class="af-btn-secondary inline-flex h-12 w-full items-center justify-center rounded-xl px-6 text-sm font-medium sm:w-auto sm:text-base"
              >
                Ver portal de ejemplo →
              </a>
            </div>

            <!-- Minimalist metric callouts -->
            <div class="grid grid-cols-3 gap-4 border-t border-white/[0.07] pt-6 text-left">
              <div>
                <p class="font-mono text-xl font-semibold text-white sm:text-2xl">0</p>
                <p class="text-xs text-slate-400">choques GiST</p>
              </div>
              <div>
                <p class="font-mono text-xl font-semibold text-cyan-300 sm:text-2xl">4</p>
                <p class="text-xs text-slate-400">toques para agendar</p>
              </div>
              <div>
                <p class="font-mono text-xl font-semibold text-indigo-300 sm:text-2xl">10</p>
                <p class="text-xs text-slate-400">capas de seguridad</p>
              </div>
            </div>
          </div>

          <div class="relative lg:col-span-6">
            <app-chrono-orbital-3d class="block h-[310px] w-full sm:h-[400px] lg:h-[460px]" />
          </div>
        </div>
      </section>

      <!-- Features -->
      <section class="border-y border-white/[0.06] bg-[#080B14]/70 py-20">
        <div class="mx-auto max-w-6xl px-4 sm:px-6">
          <div class="mb-12 text-center">
            <p class="font-mono text-xs font-medium uppercase tracking-widest text-cyan-400">
              Arquitectura real
            </p>
            <h2 class="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
              Pensado para la operación diaria
            </h2>
            <p class="mt-2 text-sm text-slate-400 sm:text-base">
              Todo lo esencial para barberías, salones y clínicas, sin fricción.
            </p>
          </div>

          <div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            @for (feat of features; track feat.title) {
              <div class="af-glass af-glass-hover flex flex-col gap-4 rounded-2xl p-6">
                <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-300 ring-1 ring-cyan-400/25">
                  @switch (feat.icon) {
                    @case ('lock') {
                      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
                      </svg>
                    }
                    @case ('clock') {
                      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    }
                    @case ('shield') {
                      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
                      </svg>
                    }
                    @case ('phone') {
                      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3" />
                      </svg>
                    }
                  }
                </div>
                <div class="space-y-1.5">
                  <h3 class="font-display text-base font-semibold text-white">{{ feat.title }}</h3>
                  <p class="text-sm leading-relaxed text-slate-400">{{ feat.description }}</p>
                </div>
              </div>
            }
          </div>
        </div>
      </section>

      <!-- Planes -->
      <section class="mx-auto max-w-4xl px-4 py-20 sm:px-6">
        <div class="mb-12 text-center">
          <p class="font-mono text-xs font-medium uppercase tracking-widest text-cyan-400">
            Suscripciones
          </p>
          <h2 class="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
            Planes simples y transparentes
          </h2>
          <p class="mt-2 text-sm text-slate-400 sm:text-base">
            Pagos seguros con tarjeta, SINPE Móvil y transferencia bancaria via ONVO Pay.
          </p>
        </div>

        @if (planes().length > 0) {
          <div class="grid gap-6 sm:grid-cols-2">
            @for (plan of planes(); track plan.id) {
              <div
                class="af-glass af-glass-hover flex flex-col justify-between gap-6 rounded-2xl p-7"
                [class]="
                  plan.codigo === 'anual'
                    ? 'border-cyan-400/40 shadow-[0_0_40px_-16px_rgba(34,211,238,0.35)]'
                    : ''
                "
              >
                <div>
                  <div class="flex items-center justify-between gap-2">
                    <h3 class="font-display text-lg font-bold text-white">{{ plan.nombre }}</h3>
                    @if (plan.codigo === 'anual') {
                      <span class="rounded-full border border-cyan-400/35 bg-cyan-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
                        Ahorro
                      </span>
                    }
                  </div>
                  <p class="mt-5 font-mono text-3xl font-semibold text-white">
                    {{ formatPrecio(plan.precio, plan.moneda) }}
                    <span class="font-sans text-sm font-normal text-slate-400">
                      / {{ plan.duracion_dias >= 360 ? 'año' : 'mes' }}
                    </span>
                  </p>
                  <ul class="mt-6 space-y-2.5 text-sm text-slate-300">
                    <li class="flex items-center gap-2">
                      <span class="text-cyan-400">✓</span> Portal público aislado con tu marca
                    </li>
                    <li class="flex items-center gap-2">
                      <span class="text-cyan-400">✓</span> Hasta {{ plan.max_profesionales ?? 'múltiples' }} profesionales
                    </li>
                    <li class="flex items-center gap-2">
                      <span class="text-cyan-400">✓</span> Citas ilimitadas y agenda en tiempo real
                    </li>
                  </ul>
                </div>
                <a
                  routerLink="/registro"
                  class="inline-flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold"
                  [class]="plan.codigo === 'anual' ? 'af-btn-primary' : 'af-btn-secondary'"
                >
                  Empezar prueba de 14 días
                </a>
              </div>
            }
          </div>
        } @else {
          <div class="af-glass rounded-2xl border-dashed border-white/15 p-8 text-center text-sm text-slate-400">
            Conectando con los planes en vivo...
          </div>
        }
      </section>
    </div>
  `,
})
export class LandingPage implements OnInit {
  private readonly http = inject(HttpClient);
  readonly planes = signal<Plan[]>([]);
  readonly formatPrecio = formatPrecio;

  readonly features = [
    {
      icon: 'lock',
      title: 'Portal aislado por negocio',
      description: 'Cada negocio recibe su enlace único (/b/tu-negocio). Tus clientes nunca ven a la competencia.',
    },
    {
      icon: 'clock',
      title: 'Control exacto del tiempo',
      description: 'Definís duración, descanso y precio por servicio. El motor solo ofrece horas donde cabe.',
    },
    {
      icon: 'shield',
      title: 'Cero reservas dobles',
      description: 'Validación atómica en PostgreSQL con restricciones GiST: dos clientes jamás chocan.',
    },
    {
      icon: 'phone',
      title: 'Reservas en 4 toques',
      description: 'Tus clientes agendan sin descargar apps ni crear cuentas y gestionan su cita con token.',
    },
  ];

  async ngOnInit(): Promise<void> {
    try {
      const data = await firstValueFrom(this.http.get<Plan[]>(`${environment.apiUrl}/planes`));
      this.planes.set(data);
    } catch {
      this.planes.set([]);
    }
  }
}
