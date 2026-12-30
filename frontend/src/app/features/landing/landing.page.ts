import { HttpClient } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../core/config/environment';
import type { Plan } from '../../core/models/api.models';
import { ChronoOrbital3dComponent } from '../../shared/components/chrono-orbital-3d.component';
import { ScrollRevealDirective } from '../../shared/directives/scroll-reveal.directive';
import { formatPrecio } from '../../shared/utils/format.util';

interface PreviewPreset {
  tab: string;
  business: string;
  slug: string;
  location: string;
  service: string;
  duration: string;
  price: string;
  specialist: string;
  slots: string[];
}

interface BenefitItem {
  title: string;
  description: string;
}

interface TestimonialItem {
  quote: string;
  author: string;
  role: string;
  business: string;
  location: string;
}

interface FaqItem {
  question: string;
  answer: string;
}

@Component({
  selector: 'app-landing-page',
  standalone: true,
  imports: [RouterLink, ChronoOrbital3dComponent, ScrollRevealDirective],
  template: `
    <div>
      <!-- 1. Apertura Afterimage sobre costura 3:5 -->
      <section
        id="inicio"
        class="mx-auto max-w-6xl scroll-mt-20 overflow-x-clip px-4 pb-16 pt-8 sm:px-6 sm:pt-12 lg:pb-24 lg:pt-14"
      >
        <div class="grid gap-6 lg:grid-cols-12 lg:gap-0">
          <!-- Izquierda superior: acción principal anclada a la costura -->
          <div class="order-2 flex flex-col items-start gap-3 lg:order-1 lg:col-span-4 lg:items-end lg:justify-end lg:pb-2 lg:pr-8 lg:text-right">
            <div class="flex flex-wrap items-center gap-3 lg:flex-col lg:items-end lg:gap-2.5">
              <a routerLink="/registro" class="ts-button">
                Registrarse gratis
              </a>
              <a
                routerLink="/b/barberia-el-patron"
                class="text-sm font-semibold text-[#8F0417] underline-offset-4 transition-colors hover:text-[#5B0A14] hover:underline"
              >
                Ver portal en vivo
              </a>
            </div>
            <p class="max-w-xs text-xs leading-relaxed text-[#6E5B5F]">
              Barberías, salones de belleza, clínicas y estudios en Costa Rica.
            </p>
          </div>

          <!-- Derecha superior: titular monumental y contexto sobre la costura -->
          <div class="order-1 space-y-3.5 lg:order-2 lg:col-span-8 lg:border-l lg:border-[var(--af-border-strong)] lg:pb-2 lg:pl-8">
            <h1 class="ts-title text-[clamp(1.9rem,3.6vw,3.2rem)] text-[#1B1113]">
              Llená tu agenda sin
              <span class="text-[#8F0417]">contestar mensajes</span>
              todo el día.
            </h1>
            <p class="max-w-[54ch] text-base leading-[1.6] text-[#524245]">
              Compartí tu enlace exclusivo en Instagram o WhatsApp. Tus clientes eligen servicio,
              profesional y horario disponible en segundos, sin descargar apps ni esperar respuesta.
            </p>
          </div>
        </div>

        <!-- Escenario partido entrada/salida alineado a la misma costura 3:5 -->
        <div class="mt-8 overflow-hidden rounded-lg border border-[var(--af-border-strong)] bg-white lg:mt-10 lg:grid lg:grid-cols-12">
          <!-- Antes: mensajes manuales (sobre ancla grafito #1C242B) -->
          <div class="flex flex-col justify-between gap-6 bg-[#1C242B] p-6 text-white lg:col-span-4 lg:p-7">
            <div class="space-y-4">
              <div class="flex items-center justify-between gap-2 border-b border-white/15 pb-3">
                <p class="text-sm font-semibold text-white">Antes · Mensajes sueltos</p>
                <span class="font-mono text-[11px] text-[#94A3B8]">Ejemplo</span>
              </div>

              <div class="space-y-2.5 text-sm">
                <div class="rounded-md border border-white/10 bg-white/8 px-3.5 py-2.5 text-[#E2E8F0]">
                  <p>¿Tenés campo hoy a las 3?</p>
                  <p class="mt-1 font-mono text-[11px] text-[#94A3B8]">11:42 AM · Sin responder</p>
                </div>
                <div class="rounded-md border border-white/10 bg-white/8 px-3.5 py-2.5 text-[#E2E8F0]">
                  <p>¿Cuánto sale corte y barba?</p>
                  <p class="mt-1 font-mono text-[11px] text-[#94A3B8]">12:08 PM · Sin responder</p>
                </div>
                <div class="rounded-md border border-white/10 bg-white/8 px-3.5 py-2.5 text-[#E2E8F0]">
                  <p>¿Con quién me toca mañana?</p>
                  <p class="mt-1 font-mono text-[11px] text-[#94A3B8]">12:19 PM · Posible choque</p>
                </div>
              </div>
            </div>

            <p class="border-t border-white/15 pt-4 text-xs leading-relaxed text-[#CBD5E1]">
              Responder horarios a mano mientras atendés genera atrasos, citas cruzadas y clientes que se van sin agendar.
            </p>
          </div>

          <!-- Después: simulador interactivo real -->
          <div class="flex flex-col justify-between bg-white lg:col-span-8">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--af-border)] bg-[#EEF2F5] px-5 py-3 sm:px-6">
              <p class="text-sm font-semibold text-[#1C242B]">Después · Portal en vivo</p>
              <span class="max-w-full break-all rounded border border-[var(--af-border-strong)] bg-white px-2.5 py-0.5 font-mono text-xs text-[#1C242B]">
                /b/{{ activePreview().slug }}
              </span>
            </div>

            <div class="space-y-5 p-6 sm:p-7">
              <!-- Selector de tipo de negocio -->
              <div
                role="group"
                aria-label="Elegir negocio de ejemplo"
                class="grid grid-cols-3 gap-1.5 rounded-md border border-[var(--af-border)] bg-[#EEF2F5] p-1"
              >
                @for (preset of previewPresets; track preset.tab; let idx = $index) {
                  <button
                    type="button"
                    (click)="selectPreview(idx)"
                    [attr.aria-pressed]="selectedPreviewIndex() === idx"
                    class="rounded py-2 text-xs font-semibold transition-colors sm:text-sm"
                    [class]="
                      selectedPreviewIndex() === idx
                        ? 'bg-[#1C242B] text-white'
                        : 'text-[#475569] hover:text-[#1C242B]'
                    "
                  >
                    {{ preset.tab }}
                  </button>
                }
              </div>

              <!-- Negocio + servicio seleccionado -->
              <div class="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--af-border)] pb-4">
                <div>
                  <p class="text-lg font-bold text-[#1C242B]">
                    {{ activePreview().business }}
                  </p>
                  <p class="text-sm text-[#64748B]">
                    {{ activePreview().location }} · Con {{ activePreview().specialist }}
                  </p>
                </div>
                <span class="shrink-0 rounded border border-[#B6DFD0] bg-[#EAF6F1] px-2.5 py-1 text-xs font-semibold text-[#0F6B4B]">
                  Abierto hoy
                </span>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--af-border)] bg-[#F7F8FA] px-4 py-3">
                <div>
                  <p class="text-sm font-semibold text-[#1C242B]">
                    {{ activePreview().service }}
                  </p>
                  <p class="font-mono text-xs text-[#64748B]">{{ activePreview().duration }}</p>
                </div>
                <p class="font-mono text-lg font-semibold text-[#1C242B]">
                  {{ activePreview().price }}
                </p>
              </div>

              <!-- Horarios interactivos -->
              <div>
                <p class="mb-2.5 text-xs font-semibold text-[#475569]">
                  Elegí una hora disponible (ejemplo interactivo)
                </p>
                <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  @for (slot of activePreview().slots; track slot) {
                    <button
                      type="button"
                      (click)="selectedSlot.set(slot)"
                      [attr.aria-pressed]="selectedSlot() === slot"
                      class="rounded-md border px-2 py-2.5 font-mono text-xs font-semibold transition-colors active:scale-[0.97]"
                      [class]="
                        selectedSlot() === slot
                          ? 'border-[#1C242B] bg-[#1C242B] text-white'
                          : 'border-[var(--af-border-strong)] bg-white text-[#1C242B] hover:border-[#1C242B] hover:bg-[#EEF2F5]'
                      "
                    >
                      {{ slot }}
                    </button>
                  }
                </div>
              </div>

              <!-- Confirmación viva -->
              <div class="flex flex-col gap-3 rounded-md border border-[#B6DFD0] bg-[#EAF6F1] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p class="text-xs text-[#0F6B4B]">
                  Hora seleccionada:
                  <span class="font-mono font-semibold text-[#0F6B4B]">{{ selectedSlot() }}</span>
                  · Bloqueo automático sin choques
                </p>
                <a
                  routerLink="/registro"
                  class="shrink-0 text-xs font-bold text-[#8F0417] underline-offset-4 hover:underline"
                >
                  Probarlo en mi negocio
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 2. Calendario 3D y disponibilidad en tiempo real -->
      <section class="overflow-x-clip border-y border-[var(--af-border)] bg-white/75 py-16 backdrop-blur-[2px] sm:py-20">
        <div class="mx-auto max-w-6xl px-4 sm:px-6">
          <div class="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div appScrollReveal="scale" class="lg:col-span-6">
              <div class="overflow-hidden rounded-lg border border-[var(--af-border)] bg-[#EEF2F5] p-3">
                <app-chrono-orbital-3d class="block h-[270px] w-full sm:h-[330px] lg:h-[370px]" />
              </div>
            </div>

            <div appScrollReveal="up" class="space-y-5 lg:col-span-6">
              <h2 class="ts-title text-3xl text-[#1C242B] sm:text-4xl">
                Cada espacio se bloquea al instante, aunque reserven a la vez
              </h2>
              <p class="max-w-[54ch] text-base leading-relaxed text-[#475569]">
                AgendaFlow cruza duración de cada servicio, turnos, almuerzos y días libres de cada
                profesional. Si dos clientes eligen la misma hora, solo una reserva se confirma y la
                otra persona ve al momento los espacios que siguen libres.
              </p>
              <dl class="grid grid-cols-3 gap-4 border-t border-[var(--af-border)] pt-5">
                <div>
                  <dt class="text-xs text-[#64748B]">Disponibilidad</dt>
                  <dd class="mt-1 font-mono text-xl font-semibold text-[#1C242B]">24/7</dd>
                </div>
                <div>
                  <dt class="text-xs text-[#64748B]">Apps por instalar</dt>
                  <dd class="mt-1 font-mono text-xl font-semibold text-[#0F6B4B]">0</dd>
                </div>
                <div>
                  <dt class="text-xs text-[#64748B]">Choques de hora</dt>
                  <dd class="mt-1 font-mono text-xl font-semibold text-[#1C242B]">0</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>

      <!-- 3. Cómo funciona (lista editorial hairline sin cajas numeradas) -->
      <section id="como-funciona" class="scroll-mt-20 overflow-x-clip py-16 sm:py-24">
        <div class="mx-auto max-w-6xl px-4 sm:px-6">
          <div class="mb-10 max-w-2xl" appScrollReveal="up">
            <h2 class="ts-title text-3xl text-[#1B1113] sm:text-4xl">
              Listo para recibir citas en menos de 10 minutos
            </h2>
            <p class="mt-3 text-base leading-relaxed text-[#524245]">
              Creás tus servicios, definís tu horario y compartís tu enlace desde el primer día.
            </p>
          </div>

          <ol class="divide-y divide-[var(--af-border)] border-y border-[var(--af-border)]">
            @for (step of steps; track step.title) {
              <li class="grid gap-3 py-7 md:grid-cols-12 md:items-baseline md:gap-8">
                <h3 class="text-lg font-bold text-[#1B1113] md:col-span-5">
                  {{ step.title }}
                </h3>
                <p class="max-w-[60ch] text-base leading-relaxed text-[#524245] md:col-span-7">
                  {{ step.description }}
                </p>
              </li>
            }
          </ol>
        </div>
      </section>

      <!-- 4. Capacidades del sistema (grilla hairline sin cajas de íconos) -->
      <section id="beneficios" class="scroll-mt-20 overflow-x-clip border-y border-[var(--af-border)] bg-white/75 py-16 backdrop-blur-[2px] sm:py-24">
        <div class="mx-auto max-w-6xl px-4 sm:px-6">
          <div class="mb-12 max-w-2xl" appScrollReveal="up">
            <h2 class="ts-title text-3xl text-[#1B1113] sm:text-4xl">
              Todo lo que necesitás para operar con orden
            </h2>
            <p class="mt-3 text-base text-[#524245]">
              Cada negocio tiene su portal aislado, su equipo, sus horarios y su control de pagos.
            </p>
          </div>

          <div class="grid gap-x-12 gap-y-0 md:grid-cols-2">
            @for (item of benefits; track item.title) {
              <div class="border-t border-[var(--af-border)] py-6">
                <h3 class="text-base font-bold text-[#1B1113] sm:text-lg">{{ item.title }}</h3>
                <p class="mt-2 max-w-[54ch] text-sm leading-relaxed text-[#524245] sm:text-[15px]">
                  {{ item.description }}
                </p>
              </div>
            }
          </div>
        </div>
      </section>

      <!-- 5. Testimonios en lista editorial (sin estrellas ni tríos de cards) -->
      <section class="overflow-x-clip py-16 sm:py-24">
        <div class="mx-auto max-w-6xl px-4 sm:px-6">
          <div class="mb-10 max-w-2xl" appScrollReveal="up">
            <h2 class="ts-title text-3xl text-[#1B1113] sm:text-4xl">
              Negocios que dejaron atrás los cuadernos y chats perdidos
            </h2>
          </div>

          <div class="divide-y divide-[var(--af-border)] border-y border-[var(--af-border)]">
            @for (item of testimonials; track item.author) {
              <figure class="grid gap-4 py-8 md:grid-cols-12 md:items-start md:gap-8">
                <blockquote class="max-w-[62ch] text-base leading-[1.65] text-[#1B1113] sm:text-lg md:col-span-8">
                  “{{ item.quote }}”
                </blockquote>
                <figcaption class="md:col-span-4 md:pt-1">
                  <p class="text-sm font-bold text-[#1B1113]">{{ item.author }}</p>
                  <p class="mt-0.5 text-sm text-[#6E5B5F]">
                    {{ item.role }}, {{ item.business }} — {{ item.location }}
                  </p>
                </figcaption>
              </figure>
            }
          </div>
        </div>
      </section>

      <!-- 6. Planes en colones (matriz de 3 tiers × mensual / anual) -->
      <section id="planes" class="scroll-mt-20 overflow-x-clip border-y border-[var(--af-border)] bg-white/75 py-16 backdrop-blur-[2px] sm:py-24">
        <div class="mx-auto max-w-6xl px-4 sm:px-6">
          <div class="mb-10 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div class="max-w-2xl" appScrollReveal="up">
              <h2 class="ts-title text-3xl text-[#1B1113] sm:text-4xl">
                Precios claros en colones, sin letra pequeña
              </h2>
              <p class="mt-3 text-base text-[#524245]">
                Empezá con 14 días gratis sin tarjeta. Elegí el plan ideal según el tamaño de tu equipo.
              </p>
            </div>

            <div class="inline-flex w-fit rounded-lg border border-[#D8E1E8] bg-[#EEF2F5] p-1">
              <button
                type="button"
                (click)="cicloPlanes.set('mensual')"
                class="rounded-md px-4 py-2 text-xs font-semibold transition-colors sm:text-sm"
                [class]="cicloPlanes() === 'mensual' ? 'bg-white text-[#1C242B] shadow-xs' : 'text-[#475569] hover:text-[#1C242B]'"
              >
                Mensual
              </button>
              <button
                type="button"
                (click)="cicloPlanes.set('anual')"
                class="rounded-md px-4 py-2 text-xs font-semibold transition-colors sm:text-sm"
                [class]="cicloPlanes() === 'anual' ? 'bg-white text-[#1C242B] shadow-xs' : 'text-[#475569] hover:text-[#1C242B]'"
              >
                Anual <span class="text-[#0F6B4B]">(2 meses gratis)</span>
              </button>
            </div>
          </div>

          @if (loadingPlanes()) {
            <div class="grid gap-6 lg:grid-cols-3">
              @for (s of [1, 2, 3]; track s) {
                <div class="af-card animate-pulse space-y-5 rounded-lg p-7">
                  <div class="h-5 w-32 rounded bg-[#F4EEED]"></div>
                  <div class="h-9 w-44 rounded bg-[#F4EEED]"></div>
                  <div class="space-y-2.5 pt-2">
                    <div class="h-4 w-full rounded bg-[#F4EEED]"></div>
                    <div class="h-4 w-5/6 rounded bg-[#F4EEED]"></div>
                    <div class="h-4 w-4/6 rounded bg-[#F4EEED]"></div>
                  </div>
                  <div class="h-11 w-full rounded-md bg-[#F4EEED]"></div>
                </div>
              }
            </div>
          } @else if (planesVisibles().length > 0) {
            <div class="grid gap-6 lg:grid-cols-3">
              @for (plan of planesVisibles(); track plan.id) {
                <div
                  class="af-card flex flex-col justify-between overflow-hidden rounded-lg"
                  [class]="esPlanDestacado(plan) ? 'border-[#1C242B] ring-1 ring-[#1C242B]/15' : ''"
                >
                  @if (esPlanDestacado(plan)) {
                    <div class="bg-[#1C242B] px-6 py-2 text-xs font-semibold text-white">
                      Más elegido
                    </div>
                  }
                  <div class="flex flex-1 flex-col justify-between gap-6 p-7">
                    <div>
                      <h3 class="text-xl font-bold text-[#1C242B]">{{ planTitulo(plan) }}</h3>
                      <p class="mt-1 text-xs font-semibold text-[#475569]">
                        Hasta {{ plan.max_profesionales ?? 'múltiples' }} profesionales activos
                      </p>
                      <p class="mt-4 font-mono text-3xl font-semibold text-[#1C242B]">
                        {{ formatPrecio(plan.precio, plan.moneda) }}
                        <span class="font-sans text-sm font-normal text-[#64748B]">
                          / {{ plan.duracion_dias >= 360 ? 'año' : 'mes' }}
                        </span>
                      </p>
                      <ul class="mt-6 space-y-2.5 text-sm text-[#524245]">
                        @for (feat of planBullets(plan); track feat) {
                          <li class="flex items-start gap-2">
                            <span class="mt-0.5 text-[#0F6B4B]">✓</span>
                            <span>{{ feat }}</span>
                          </li>
                        }
                      </ul>
                    </div>
                    <a
                      routerLink="/registro"
                      class="inline-flex h-11 w-full items-center justify-center rounded-md text-sm font-semibold"
                      [class]="esPlanDestacado(plan) ? 'ts-button' : 'af-btn-secondary'"
                    >
                      Empezar prueba de 14 días
                    </a>
                  </div>
                </div>
              }
            </div>
          } @else {
            <div class="rounded-lg border border-dashed border-[var(--af-border-strong)] bg-[#FAF7F6] p-8 text-sm text-[#524245]">
              Los planes no están disponibles en este momento. Intentá recargar en unos segundos o
              creá tu cuenta con 14 días de prueba gratis.
            </div>
          }

          <p class="mt-8 border-t border-[var(--af-border)] pt-5 text-xs text-[#64748B]">
            Medios de pago aceptados: tarjeta Visa o Mastercard procesadas de forma segura vía ONVO Pay.
          </p>
        </div>
      </section>

      <!-- 7. Preguntas frecuentes (acordeón hairline) -->
      <section id="faq" class="scroll-mt-20 overflow-x-clip py-16 sm:py-24">
        <div class="mx-auto max-w-4xl px-4 sm:px-6">
          <div class="mb-10 max-w-2xl" appScrollReveal="up">
            <h2 class="ts-title text-3xl text-[#1B1113] sm:text-4xl">
              Resolvé tus dudas antes de empezar
            </h2>
          </div>

          <div class="divide-y divide-[var(--af-border)] border-y border-[var(--af-border)]">
            @for (faq of faqs; track faq.question; let idx = $index) {
              <div>
                <button
                  type="button"
                  (click)="toggleFaq(idx)"
                  [attr.aria-expanded]="openFaqIndex() === idx"
                  class="flex w-full items-center justify-between gap-4 py-5 text-left text-base font-semibold text-[#1C242B] transition-colors hover:text-[#475569]"
                >
                  <span>{{ faq.question }}</span>
                  <span
                    aria-hidden="true"
                    class="shrink-0 font-mono text-lg font-medium text-[#475569]"
                  >
                    {{ openFaqIndex() === idx ? '−' : '+' }}
                  </span>
                </button>

                @if (openFaqIndex() === idx) {
                  <p class="max-w-[65ch] pb-5 text-sm leading-relaxed text-[#524245] sm:text-[15px]">
                    {{ faq.answer }}
                  </p>
                }
              </div>
            }
          </div>
        </div>
      </section>

      <!-- 8. Cierre sólido grafito #1C242B -->
      <section class="overflow-x-clip px-4 pb-20 sm:px-6">
        <div
          appScrollReveal="up"
          class="mx-auto max-w-6xl rounded-lg bg-[#1C242B] px-6 py-12 text-white sm:px-10 sm:py-14 lg:flex lg:items-end lg:justify-between lg:gap-10"
        >
          <div class="max-w-2xl space-y-3">
            <h2 class="ts-title text-3xl leading-[1.08] text-white sm:text-4xl">
              Dejá de perder citas por mensajes sin responder
            </h2>
            <p class="max-w-[54ch] text-sm leading-relaxed text-[#CBD5E1] sm:text-base">
              Creá tu cuenta gratis en un minuto, activá tu enlace público y recibí reservas en
              línea las 24 horas.
            </p>
          </div>
          <div class="mt-7 flex flex-wrap items-center gap-4 lg:mt-0 lg:shrink-0">
            <a routerLink="/registro" class="ts-button ts-button--on-dark">
              Crear cuenta gratis
            </a>
            <a
              routerLink="/b/barberia-el-patron"
              class="af-btn-on-dark-ghost inline-flex h-12 items-center justify-center rounded-md px-5 text-sm"
            >
              Ver portal en vivo
            </a>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class LandingPage implements OnInit {
  private readonly http = inject(HttpClient);

  readonly planes = signal<Plan[]>([]);
  readonly cicloPlanes = signal<'mensual' | 'anual'>('mensual');
  readonly loadingPlanes = signal(true);
  readonly selectedPreviewIndex = signal(0);
  readonly selectedSlot = signal('2:30 PM');
  readonly openFaqIndex = signal<number | null>(0);
  readonly formatPrecio = formatPrecio;

  readonly planesVisibles = computed(() => {
    const ciclo = this.cicloPlanes();
    const filtrados = this.planes().filter((p) => {
      if (p.ciclo) return p.ciclo === ciclo;
      return ciclo === 'anual' ? p.duracion_dias >= 360 : p.duracion_dias < 360;
    });
    const list = filtrados.length > 0 ? filtrados : this.planes();
    const order: Record<string, number> = { basico: 1, profesional: 2, pro: 3 };
    return [...list].sort(
      (a, b) => (order[a.tier ?? ''] ?? 9) - (order[b.tier ?? ''] ?? 9) || a.precio - b.precio,
    );
  });

  esPlanDestacado(plan: Plan): boolean {
    return plan.tier === 'profesional' || plan.codigo === 'anual';
  }

  planTitulo(plan: Plan): string {
    if (plan.tier === 'basico') return 'Básico';
    if (plan.tier === 'profesional') return 'Profesional';
    if (plan.tier === 'pro') return 'Estudio Pro';
    return plan.nombre;
  }

  planBullets(plan: Plan): string[] {
    if (plan.tier === 'basico') {
      return [
        'Portal /b/tu-negocio, QR y citas ilimitadas',
        'Anti-doble-reserva automática',
        'Ver, cancelar y reprogramar por enlace',
        'Directorio de clientes y resumen del día',
      ];
    }
    if (plan.tier === 'pro') {
      return [
        'Todo lo del plan Profesional',
        'Adelantos / señas en línea vía ONVO Pay',
        'Multi-sucursal con selector unificado',
        'Marca blanca (sin sello de AgendaFlow)',
      ];
    }
    return [
      'Todo lo del plan Básico',
      'Login individual por profesional',
      'Recordatorios 24 h / 2 h (Email + WA)',
      'Reportes mensuales, CSV y clientes inactivos',
      'Lista de espera y reseñas verificadas',
    ];
  }

  readonly steps = [
    {
      title: 'Configurás tu negocio en minutos',
      description:
        'Agregá tus servicios con duración y precio, registrá a tu equipo y definí horarios o descansos desde un panel claro y rápido.',
    },
    {
      title: 'Compartís tu enlace o código QR',
      description:
        'Poné tu enlace exclusivo en la bio de Instagram, en tu respuesta automática de WhatsApp o imprimí el QR en la recepción.',
    },
    {
      title: 'Tu agenda se llena sola 24/7',
      description:
        'Tus clientes ven únicamente los espacios reales donde sí cabe su cita. Cada reserva bloquea la hora al instante sin intervención.',
    },
  ];

  readonly previewPresets: PreviewPreset[] = [
    {
      tab: 'Barbería',
      business: 'Barbería El Patrón',
      slug: 'barberia-el-patron',
      location: 'Escazú, San José',
      service: 'Corte clásico & perfilado de barba',
      duration: '45 min',
      price: '₡10 000',
      specialist: 'Diego Ramírez',
      slots: ['10:00 AM', '11:30 AM', '2:30 PM', '4:15 PM'],
    },
    {
      tab: 'Salón',
      business: 'Lumia Studio',
      slug: 'lumia-studio',
      location: 'Heredia Centro',
      service: 'Balayage & hidratación profunda',
      duration: '90 min',
      price: '₡35 000',
      specialist: 'Valeria Soto',
      slots: ['9:00 AM', '11:00 AM', '1:30 PM', '3:30 PM'],
    },
    {
      tab: 'Clínica',
      business: 'Clínica Aura Dental',
      slug: 'aura-dental',
      location: 'Alajuela',
      service: 'Valoración general & limpieza',
      duration: '40 min',
      price: '₡25 000',
      specialist: 'Dra. Sofía Rojas',
      slots: ['8:30 AM', '10:15 AM', '2:00 PM', '5:00 PM'],
    },
  ];

  readonly activePreview = computed(() => this.previewPresets[this.selectedPreviewIndex()]);

  readonly benefits: BenefitItem[] = [
    {
      title: 'Tu propia marca y enlace exclusivo',
      description:
        'Recibís un portal propio (/b/tu-negocio) con tu color y código QR listo para imprimir. Tus clientes nunca ven a otros negocios.',
    },
    {
      title: 'Cero citas duplicadas',
      description:
        'Cada espacio se bloquea de forma automática en el instante en que se confirma, incluso si dos personas reservan al mismo tiempo.',
    },
    {
      title: 'Control total de equipo y horarios',
      description:
        'Gestioná barberos o especialistas por separado, asigná almuerzos, días libres y pausas excepcionales en un clic.',
    },
    {
      title: 'Sin apps ni contraseñas para tus clientes',
      description:
        'Reservar toma 4 toques desde el celular. Cada cita incluye un enlace privado para consultar detalles o reagendar sin llamarte.',
    },
    {
      title: 'Directorio e historial de clientes',
      description:
        'Guardá visitas anteriores, notas importantes de servicio y abrí un chat de WhatsApp con tu cliente directamente desde la agenda.',
    },
    {
      title: 'Pagos locales claros y seguros',
      description:
        'Tu suscripción se paga sin enredos con tarjeta Visa o Mastercard procesada de forma segura por ONVO Pay.',
    },
  ];

  readonly testimonials: TestimonialItem[] = [
    {
      quote:
        'Antes pasaba la mitad del día contestando mensajes de “¿tenés campo hoy?”. Ahora les mando el link una vez y la agenda se mantiene llena y ordenada.',
      author: 'Andrés Valverde',
      role: 'Fundador',
      business: 'Navaja Norte',
      location: 'Escazú',
    },
    {
      quote:
        'Mis clientas agradecen no tener que instalar nada ni esperar confirmación. Desde que pusimos el enlace en Instagram nos llegan reservas incluso de noche.',
      author: 'Mariana Quesada',
      role: 'Directora',
      business: 'Casa Bruma Salón',
      location: 'Heredia',
    },
    {
      quote:
        'Con tres especialistas era común que se cruzaran citas por WhatsApp. El panel nos dio visibilidad inmediata de todo el equipo y cero malentendidos.',
      author: 'Dr. Esteban Mora',
      role: 'Odontólogo',
      business: 'Sonrisa Vital',
      location: 'Alajuela',
    },
  ];

  readonly faqs: FaqItem[] = [
    {
      question: '¿Necesito ingresar tarjeta para probar los 14 días gratis?',
      answer:
        'No. Podés crear tu cuenta, configurar tus servicios y empezar a recibir citas de inmediato durante 14 días sin registrar ningún método de pago.',
    },
    {
      question: '¿Mis clientes tienen que descargar una app o crear cuenta?',
      answer:
        'Para nada. Abren tu enlace directo desde Instagram o WhatsApp, eligen servicio, profesional y hora, y reciben al instante un enlace privado para consultar o reagendar su cita.',
    },
    {
      question: '¿Qué métodos de pago aceptan para la suscripción?',
      answer:
        'Podés pagar tu plan mensual o anual con tarjeta Visa o Mastercard en colones, todo procesado de forma segura mediante ONVO Pay.',
    },
    {
      question: '¿Qué pasa si dos clientes intentan reservar la misma hora?',
      answer:
        'El sistema valida y bloquea el espacio de manera inmediata. Solo una reserva se confirma y el otro cliente ve al instante los horarios que siguen disponibles.',
    },
    {
      question: '¿Puedo cancelar o cambiar mi plan cuando lo necesite?',
      answer:
        'Sí. No hay contratos forzosos. Desde la sección de Suscripción en tu panel controlás tu plan y tu historial de pagos en todo momento.',
    },
  ];

  async ngOnInit(): Promise<void> {
    try {
      const data = await firstValueFrom(this.http.get<Plan[]>(`${environment.apiUrl}/planes`));
      this.planes.set(data);
    } catch {
      this.planes.set([]);
    } finally {
      this.loadingPlanes.set(false);
    }
  }

  selectPreview(index: number): void {
    this.selectedPreviewIndex.set(index);
    const preset = this.previewPresets[index];
    if (preset?.slots.length) {
      this.selectedSlot.set(preset.slots[2] ?? preset.slots[0]);
    }
  }

  toggleFaq(index: number): void {
    this.openFaqIndex.update((current) => (current === index ? null : index));
  }
}
