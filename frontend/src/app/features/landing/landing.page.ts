import { HttpClient } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../core/config/environment';
import type { Plan } from '../../core/models/api.models';
import { formatPrecio } from '../../shared/utils/format.util';

@Component({
  selector: 'app-landing-page',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div>
      <!-- Hero -->
      <section class="mx-auto max-w-6xl px-4 pb-16 pt-16 text-center sm:pt-24">
        <div class="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs">
          14 días de prueba gratis · Ideal para barberías y salones
        </div>

        <h1 class="mx-auto max-w-3xl text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Llená tu agenda sin contestar mensajes todo el día
        </h1>
        <p class="mx-auto mt-5 max-w-2xl text-lg text-slate-600">
          Compartí un solo enlace en Instagram o WhatsApp. Tus clientes ven tus precios y horarios reales y reservan en segundos.
        </p>

        <div class="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <a
            routerLink="/demo"
            class="inline-flex h-11 w-full items-center justify-center rounded-xl bg-slate-900 px-6 text-base font-medium text-white hover:bg-slate-800 sm:w-auto"
          >
            Probar Demo en 1 clic
          </a>
          <a
            routerLink="/b/barberia-el-patron"
            class="inline-flex h-11 w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-6 text-base font-medium text-slate-800 hover:bg-slate-50 sm:w-auto"
          >
            Ver portal de ejemplo
          </a>
        </div>
      </section>

      <!-- Features -->
      <section class="border-y border-slate-200 bg-white py-16">
        <div class="mx-auto max-w-6xl px-4">
          <div class="mb-10 text-center">
            <h2 class="text-2xl font-bold text-slate-900 sm:text-3xl">Pensado para la operación real</h2>
            <p class="mt-2 text-slate-600">Todo lo esencial, sin complicaciones innecesarias.</p>
          </div>
          <div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            @for (feat of features; track feat.title) {
              <div class="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5">
                <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-lg text-white">
                  {{ feat.icon }}
                </div>
                <h3 class="font-semibold text-slate-900">{{ feat.title }}</h3>
                <p class="text-sm leading-relaxed text-slate-600">{{ feat.description }}</p>
              </div>
            }
          </div>
        </div>
      </section>

      <!-- Planes -->
      <section class="mx-auto max-w-4xl px-4 py-16">
        <div class="mb-10 text-center">
          <h2 class="text-2xl font-bold text-slate-900 sm:text-3xl">Planes simples y transparentes</h2>
          <p class="mt-2 text-slate-600">Activación rápida por SINPE Móvil o transferencia.</p>
        </div>

        @if (planes().length > 0) {
          <div class="grid gap-6 sm:grid-cols-2">
            @for (plan of planes(); track plan.id) {
              <div class="flex flex-col justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div>
                  <div class="flex items-center justify-between">
                    <h3 class="text-lg font-bold text-slate-900">{{ plan.nombre }}</h3>
                    @if (plan.codigo === 'anual') {
                      <span class="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                        Ahorro
                      </span>
                    }
                  </div>
                  <p class="mt-4 text-3xl font-extrabold text-slate-900">
                    {{ formatPrecio(plan.precio, plan.moneda) }}
                    <span class="text-sm font-normal text-slate-500">
                      / {{ plan.duracion_dias >= 360 ? 'año' : 'mes' }}
                    </span>
                  </p>
                  <ul class="mt-5 space-y-2 text-sm text-slate-600">
                    <li>✓ Portal público aislado con tu marca</li>
                    <li>✓ Hasta {{ plan.max_profesionales ?? 'múltiples' }} profesionales</li>
                    <li>✓ Citas ilimitadas y agenda en tiempo real</li>
                  </ul>
                </div>
                <a
                  routerLink="/registro"
                  class="inline-flex h-10 w-full items-center justify-center rounded-lg text-sm font-medium transition-colors"
                  [class]="
                    plan.codigo === 'anual'
                      ? 'bg-slate-900 text-white hover:bg-slate-800'
                      : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  "
                >
                  Empezar prueba de 14 días
                </a>
              </div>
            }
          </div>
        } @else {
          <div class="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            Iniciá el backend y Supabase para ver los planes en vivo.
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
      icon: '🔒',
      title: 'Portal aislado por negocio',
      description: 'Cada negocio recibe su enlace único (/b/tu-negocio). Tus clientes nunca ven a la competencia.',
    },
    {
      icon: '⏱️',
      title: 'Vos controlás el tiempo y precio',
      description: 'Definís duración exacta y descanso por servicio. El sistema solo muestra horas donde cabe.',
    },
    {
      icon: '🛡️',
      title: 'Cero reservas dobles',
      description: 'Validación atómica en PostgreSQL con restricciones GiST: dos clientes jamás chocan.',
    },
    {
      icon: '📱',
      title: 'Reservas en 4 toques',
      description: 'Tus clientes agendan sin descargar apps ni crear cuentas y gestionan su cita con un token.',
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
