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
  icon: 'brand' | 'shield' | 'team' | 'bolt' | 'users' | 'card';
  title: string;
  description: string;
}

interface TestimonialItem {
  quote: string;
  author: string;
  role: string;
  business: string;
  location: string;
  initials: string;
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
      <!-- 1. Hero Split -->
      <section
        id="inicio"
        class="mx-auto max-w-6xl scroll-mt-20 overflow-x-clip px-4 pb-14 pt-10 sm:px-6 sm:pt-14 lg:pb-20 lg:pt-16"
      >
        <div class="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div class="space-y-6 text-left lg:col-span-6">
            <h1
              appScrollReveal="up"
              class="font-editorial text-4xl font-bold leading-[1.06] text-[#1B1113] sm:text-5xl lg:text-[3.5rem]"
            >
              Llená tu agenda sin
              <span class="text-[#8F0417]">contestar mensajes</span>
              todo el día
            </h1>

            <p
              appScrollReveal="up"
              [revealDelay]="60"
              class="max-w-xl text-base leading-relaxed text-[#524245] sm:text-lg"
            >
              Compartí tu enlace exclusivo en Instagram o WhatsApp. Tus clientes eligen servicio,
              profesional y horario disponible en segundos, sin descargar apps ni esperar respuesta.
            </p>

            <div
              appScrollReveal="up"
              [revealDelay]="110"
              class="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center"
            >
              <a
                routerLink="/registro"
                class="af-btn-primary inline-flex h-12 w-full items-center justify-center rounded-xl px-6 text-sm sm:w-auto sm:text-base"
              >
                Registrarse gratis
              </a>
              <a
                routerLink="/b/barberia-el-patron"
                class="af-btn-secondary inline-flex h-12 w-full items-center justify-center rounded-xl px-6 text-sm font-semibold sm:w-auto sm:text-base"
              >
                Ver portal en vivo →
              </a>
            </div>

            <div class="grid grid-cols-3 gap-4 border-t border-[var(--af-border)] pt-6">
              <div>
                <p class="font-mono text-xl font-semibold text-[#1B1113] sm:text-2xl">99.9%</p>
                <p class="text-xs text-[#6E5B5F]">disponibilidad 24/7</p>
              </div>
              <div>
                <p class="font-mono text-xl font-semibold text-[#8F0417] sm:text-2xl">&lt; 30 s</p>
                <p class="text-xs text-[#6E5B5F]">para reservar una cita</p>
              </div>
              <div>
                <p class="font-mono text-xl font-semibold text-[#1B1113] sm:text-2xl">0</p>
                <p class="text-xs text-[#6E5B5F]">choques de horario</p>
              </div>
            </div>
          </div>

          <div appScrollReveal="scale" [revealDelay]="90" class="lg:col-span-6">
            <div class="overflow-hidden rounded-2xl border border-[var(--af-border)] bg-[#F4EEED] p-3 sm:p-4">
              <app-chrono-orbital-3d class="block h-[290px] w-full sm:h-[360px] lg:h-[400px]" />
            </div>
          </div>
        </div>
      </section>

      <!-- 2. Industries Strip -->
      <section class="overflow-x-clip border-y border-[var(--af-border)] bg-white py-8">
        <div class="mx-auto max-w-6xl px-4 sm:px-6">
          <p class="mb-5 text-center text-xs font-semibold uppercase tracking-[0.14em] text-[#6E5B5F]">
            Pensado para negocios que viven de su agenda
          </p>
          <div class="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
            @for (industry of industries; track industry) {
              <span class="rounded-full border border-[var(--af-border)] bg-[#FAF7F6] px-4 py-1.5 text-xs font-medium text-[#524245] sm:text-sm">
                {{ industry }}
              </span>
            }
          </div>
        </div>
      </section>

      <!-- 3. Cómo funciona + Interactive Booking Preview -->
      <section id="como-funciona" class="scroll-mt-20 overflow-x-clip py-20 sm:py-24">
        <div class="mx-auto max-w-6xl px-4 sm:px-6">
          <div class="mb-14 max-w-2xl" appScrollReveal="up">
            <h2 class="font-editorial text-3xl font-bold text-[#1B1113] sm:text-4xl">
              Listo para recibir citas en menos de 10 minutos
            </h2>
            <p class="mt-3 text-sm leading-relaxed text-[#524245] sm:text-base">
              Sin instalaciones complicadas ni capacitación larga. Creás tus servicios, definís tu
              horario y empezás a compartir tu enlace desde el primer día.
            </p>
          </div>

          <div class="grid items-start gap-10 lg:grid-cols-12">
            <!-- 3 steps -->
            <div class="space-y-4 lg:col-span-6">
              @for (step of steps; track step.title; let idx = $index) {
                <div
                  appScrollReveal="up"
                  [revealDelay]="idx * 60"
                  class="af-card flex gap-5 rounded-2xl p-6"
                >
                  <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#FFA3AE] bg-[#FFE8EB] font-mono text-sm font-semibold text-[#8F0417]">
                    {{ step.num }}
                  </div>
                  <div class="space-y-1.5">
                    <h3 class="text-base font-bold text-[#1B1113] sm:text-lg">
                      {{ step.title }}
                    </h3>
                    <p class="text-sm leading-relaxed text-[#524245]">
                      {{ step.description }}
                    </p>
                  </div>
                </div>
              }
            </div>

            <!-- Interactive mini booking preview -->
            <div appScrollReveal="up" [revealDelay]="80" class="lg:col-span-6">
              <div class="af-card overflow-hidden rounded-2xl border border-[var(--af-border-strong)]">
                <!-- Header bar -->
                <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--af-border)] bg-[#F4EEED] px-5 py-3">
                  <div class="flex items-center gap-1.5" aria-hidden="true">
                    <span class="h-2.5 w-2.5 rounded-full bg-[#CEBDBC]"></span>
                    <span class="h-2.5 w-2.5 rounded-full bg-[#CEBDBC]"></span>
                    <span class="h-2.5 w-2.5 rounded-full bg-[#CEBDBC]"></span>
                  </div>
                  <span class="rounded-md border border-[var(--af-border)] bg-white px-2.5 py-0.5 font-mono text-[11px] text-[#8F0417]">
                    /b/{{ activePreview().slug }}
                  </span>
                </div>

                <div class="space-y-5 p-6">
                  <!-- Preset switcher -->
                  <div class="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--af-border)] bg-[#F4EEED] p-1">
                    @for (preset of previewPresets; track preset.tab; let idx = $index) {
                      <button
                        type="button"
                        (click)="selectPreview(idx)"
                        class="rounded-lg py-2 text-xs font-semibold transition-colors sm:text-sm"
                        [class]="
                          selectedPreviewIndex() === idx
                            ? 'bg-[#E11D3A] text-white'
                            : 'text-[#524245] hover:text-[#1B1113]'
                        "
                      >
                        {{ preset.tab }}
                      </button>
                    }
                  </div>

                  <!-- Active business card -->
                  <div class="flex items-start justify-between gap-4">
                    <div>
                      <p class="text-lg font-bold text-[#1B1113]">
                        {{ activePreview().business }}
                      </p>
                      <p class="text-xs text-[#6E5B5F]">
                        {{ activePreview().location }} · Con {{ activePreview().specialist }}
                      </p>
                    </div>
                    <span class="shrink-0 rounded-full border border-[#B6DFD0] bg-[#EAF6F1] px-2.5 py-1 text-[11px] font-semibold text-[#0F6B4B]">
                      Abierto hoy
                    </span>
                  </div>

                  <!-- Selected service -->
                  <div class="flex items-center justify-between rounded-xl border border-[var(--af-border)] bg-[#FAF7F6] px-4 py-3">
                    <div>
                      <p class="text-sm font-semibold text-[#1B1113]">
                        {{ activePreview().service }}
                      </p>
                      <p class="font-mono text-xs text-[#6E5B5F]">{{ activePreview().duration }}</p>
                    </div>
                    <p class="font-mono text-base font-semibold text-[#8F0417]">
                      {{ activePreview().price }}
                    </p>
                  </div>

                  <!-- Interactive time slots -->
                  <div>
                    <p class="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#6E5B5F]">
                      Elegí una hora disponible
                    </p>
                    <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      @for (slot of activePreview().slots; track slot) {
                        <button
                          type="button"
                          (click)="selectedSlot.set(slot)"
                          class="rounded-lg border px-2 py-2 font-mono text-xs font-semibold transition-colors active:scale-[0.97]"
                          [class]="
                            selectedSlot() === slot
                              ? 'border-[#E11D3A] bg-[#E11D3A] text-white'
                              : 'border-[var(--af-border-strong)] bg-white text-[#1B1113] hover:border-[#8F0417] hover:bg-[#FFE8EB]'
                          "
                        >
                          {{ slot }}
                        </button>
                      }
                    </div>
                  </div>

                  <!-- Confirmation bar -->
                  <div class="flex flex-col gap-3 rounded-xl border border-[#FFA3AE] bg-[#FFE8EB] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <p class="text-xs text-[#5B0A14]">
                      Hora seleccionada:
                      <span class="font-mono font-semibold text-[#8F0417]">{{ selectedSlot() }}</span>
                      · Bloqueo automático
                    </p>
                    <a
                      routerLink="/registro"
                      class="shrink-0 text-xs font-bold text-[#8F0417] underline-offset-4 hover:underline"
                    >
                      Probarlo en mi negocio →
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 4. Beneficios reales -->
      <section id="beneficios" class="scroll-mt-20 overflow-x-clip border-y border-[var(--af-border)] bg-white py-20 sm:py-24">
        <div class="mx-auto max-w-6xl px-4 sm:px-6">
          <div class="mb-14 max-w-2xl" appScrollReveal="up">
            <h2 class="font-editorial text-3xl font-bold text-[#1B1113] sm:text-4xl">
              Todo lo que necesitás para operar con orden
            </h2>
            <p class="mt-3 text-sm text-[#524245] sm:text-base">
              Diseñado para ahorrarte horas cada semana y darle a tus clientes una experiencia clara
              desde el primer toque.
            </p>
          </div>

          <div class="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            @for (item of benefits; track item.title; let idx = $index) {
              <div
                appScrollReveal="up"
                [revealDelay]="(idx % 3) * 50"
                class="flex flex-col gap-3 border-t border-[var(--af-border)] pt-6"
              >
                <div class="flex h-10 w-10 items-center justify-center rounded-lg border border-[#FFA3AE] bg-[#FFE8EB] text-[#8F0417]">
                  @switch (item.icon) {
                    @case ('brand') {
                      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244" />
                      </svg>
                    }
                    @case ('shield') {
                      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
                      </svg>
                    }
                    @case ('team') {
                      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    }
                    @case ('bolt') {
                      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3" />
                      </svg>
                    }
                    @case ('users') {
                      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
                      </svg>
                    }
                    @case ('card') {
                      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" />
                      </svg>
                    }
                  }
                </div>
                <div class="space-y-1.5">
                  <h3 class="text-base font-bold text-[#1B1113] sm:text-lg">{{ item.title }}</h3>
                  <p class="text-sm leading-relaxed text-[#524245]">{{ item.description }}</p>
                </div>
              </div>
            }
          </div>
        </div>
      </section>

      <!-- 5. Testimonios -->
      <section class="overflow-x-clip py-20 sm:py-24">
        <div class="mx-auto max-w-6xl px-4 sm:px-6">
          <div class="mx-auto mb-14 max-w-2xl text-center" appScrollReveal="up">
            <h2 class="font-editorial text-3xl font-bold text-[#1B1113] sm:text-4xl">
              Negocios que dejaron atrás los cuadernos y chats perdidos
            </h2>
          </div>

          <div class="grid gap-6 md:grid-cols-3">
            @for (item of testimonials; track item.author; let idx = $index) {
              <figure
                appScrollReveal="up"
                [revealDelay]="idx * 60"
                class="af-card flex flex-col justify-between gap-6 rounded-2xl p-6"
              >
                <div class="space-y-4">
                  <div class="flex gap-1 text-[#E11D3A]" aria-label="5 de 5 estrellas">
                    @for (star of stars; track star) {
                      <svg class="h-4 w-4 fill-current" viewBox="0 0 20 20" aria-hidden="true">
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                      </svg>
                    }
                  </div>
                  <blockquote class="text-sm leading-relaxed text-[#1B1113]">
                    “{{ item.quote }}”
                  </blockquote>
                </div>

                <figcaption class="flex items-center gap-3 border-t border-[var(--af-border)] pt-4">
                  <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#FFA3AE] bg-[#FFE8EB] text-xs font-bold text-[#8F0417]">
                    {{ item.initials }}
                  </span>
                  <div class="min-w-0 leading-tight">
                    <p class="truncate text-sm font-bold text-[#1B1113]">
                      {{ item.author }}
                    </p>
                    <p class="truncate text-xs text-[#6E5B5F]">
                      {{ item.role }} · {{ item.business }} ({{ item.location }})
                    </p>
                  </div>
                </figcaption>
              </figure>
            }
          </div>
        </div>
      </section>

      <!-- 6. Planes y suscripciones -->
      <section id="planes" class="scroll-mt-20 overflow-x-clip border-y border-[var(--af-border)] bg-white py-20 sm:py-24">
        <div class="mx-auto max-w-4xl px-4 sm:px-6">
          <div class="mb-12 text-center" appScrollReveal="up">
            <h2 class="font-editorial text-3xl font-bold text-[#1B1113] sm:text-4xl">
              Precios claros en colones, sin letra pequeña
            </h2>
            <p class="mt-3 text-sm text-[#524245] sm:text-base">
              Empezá con 14 días gratis sin tarjeta. Cuando decidás continuar, elegí el plan que
              mejor se adapte a tu ritmo.
            </p>
          </div>

          @if (loadingPlanes()) {
            <div class="grid gap-6 sm:grid-cols-2">
              @for (s of [1, 2]; track s) {
                <div class="af-card animate-pulse space-y-5 rounded-2xl p-7">
                  <div class="h-5 w-32 rounded bg-[#F4EEED]"></div>
                  <div class="h-9 w-44 rounded bg-[#F4EEED]"></div>
                  <div class="space-y-2.5 pt-2">
                    <div class="h-4 w-full rounded bg-[#F4EEED]"></div>
                    <div class="h-4 w-5/6 rounded bg-[#F4EEED]"></div>
                    <div class="h-4 w-4/6 rounded bg-[#F4EEED]"></div>
                  </div>
                  <div class="h-11 w-full rounded-xl bg-[#F4EEED]"></div>
                </div>
              }
            </div>
          } @else if (planes().length > 0) {
            <div class="grid gap-6 sm:grid-cols-2">
              @for (plan of planes(); track plan.id; let idx = $index) {
                <div
                  appScrollReveal="up"
                  [revealDelay]="idx * 70"
                  class="af-card flex flex-col justify-between gap-6 rounded-2xl p-7"
                  [class]="plan.codigo === 'anual' ? 'border-[#E11D3A]' : ''"
                >
                  <div>
                    <div class="flex items-center justify-between gap-2">
                      <h3 class="text-xl font-bold text-[#1B1113]">{{ plan.nombre }}</h3>
                      @if (plan.codigo === 'anual') {
                        <span class="rounded-full bg-[#5B0A14] px-2.5 py-0.5 text-[11px] font-semibold text-[#FFE8EB]">
                          Más elegido
                        </span>
                      }
                    </div>
                    <p class="mt-5 font-mono text-3xl font-semibold text-[#1B1113]">
                      {{ formatPrecio(plan.precio, plan.moneda) }}
                      <span class="font-sans text-sm font-normal text-[#6E5B5F]">
                        / {{ plan.duracion_dias >= 360 ? 'año' : 'mes' }}
                      </span>
                    </p>
                    <ul class="mt-6 space-y-2.5 text-sm text-[#524245]">
                      <li class="flex items-center gap-2.5">
                        <span class="font-bold text-[#E11D3A]" aria-hidden="true">✓</span> Portal público aislado con tu marca y QR
                      </li>
                      <li class="flex items-center gap-2.5">
                        <span class="font-bold text-[#E11D3A]" aria-hidden="true">✓</span> Hasta {{ plan.max_profesionales ?? 'múltiples' }} profesionales
                      </li>
                      <li class="flex items-center gap-2.5">
                        <span class="font-bold text-[#E11D3A]" aria-hidden="true">✓</span> Citas ilimitadas sin choques de horario
                      </li>
                      <li class="flex items-center gap-2.5">
                        <span class="font-bold text-[#E11D3A]" aria-hidden="true">✓</span> Directorio de clientes e historial completo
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
            <div class="rounded-2xl border border-dashed border-[var(--af-border-strong)] bg-[#FAF7F6] p-8 text-center text-sm text-[#524245]">
              Los planes no están disponibles en este momento. Intentá recargar en unos segundos o
              creá tu cuenta con 14 días de prueba gratis.
            </div>
          }

          <!-- Payment trust strip -->
          <div class="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[#524245]">
            <span class="flex items-center gap-1.5 font-medium">
              <span class="h-1.5 w-1.5 rounded-full bg-[#E11D3A]" aria-hidden="true"></span>
              Visa
            </span>
            <span class="flex items-center gap-1.5 font-medium">
              <span class="h-1.5 w-1.5 rounded-full bg-[#E11D3A]" aria-hidden="true"></span>
              Mastercard
            </span>
            <span class="flex items-center gap-1.5 font-medium">
              <span class="h-1.5 w-1.5 rounded-full bg-[#E11D3A]" aria-hidden="true"></span>
              SINPE Móvil
            </span>
            <span class="flex items-center gap-1.5 font-medium">
              <span class="h-1.5 w-1.5 rounded-full bg-[#E11D3A]" aria-hidden="true"></span>
              Transferencia bancaria
            </span>
            <span class="text-[#6E5B5F]">vía ONVO Pay</span>
          </div>
        </div>
      </section>

      <!-- 7. Preguntas frecuentes -->
      <section id="faq" class="scroll-mt-20 overflow-x-clip py-20 sm:py-24">
        <div class="mx-auto max-w-3xl px-4 sm:px-6">
          <div class="mb-12 text-center" appScrollReveal="up">
            <h2 class="font-editorial text-3xl font-bold text-[#1B1113] sm:text-4xl">
              Resolvé tus dudas antes de empezar
            </h2>
          </div>

          <div class="space-y-3">
            @for (faq of faqs; track faq.question; let idx = $index) {
              <div
                class="af-card overflow-hidden rounded-2xl transition-colors"
                [class]="openFaqIndex() === idx ? 'border-[#E11D3A]' : ''"
              >
                <button
                  type="button"
                  (click)="toggleFaq(idx)"
                  [attr.aria-expanded]="openFaqIndex() === idx"
                  class="flex w-full items-center justify-between gap-4 px-6 py-5 text-left text-base font-semibold text-[#1B1113] transition-colors hover:text-[#8F0417]"
                >
                  <span>{{ faq.question }}</span>
                  <svg
                    class="h-5 w-5 shrink-0 text-[#E11D3A] transition-transform duration-200"
                    [class.rotate-180]="openFaqIndex() === idx"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                @if (openFaqIndex() === idx) {
                  <div class="border-t border-[var(--af-border)] px-6 pb-5 pt-4 text-sm leading-relaxed text-[#524245]">
                    {{ faq.answer }}
                  </div>
                }
              </div>
            }
          </div>
        </div>
      </section>

      <!-- 8. Final CTA Banner (solid #5B0A14 anchor) -->
      <section class="overflow-x-clip px-4 pb-24 sm:px-6">
        <div
          appScrollReveal="up"
          class="mx-auto max-w-5xl rounded-3xl bg-[#5B0A14] px-6 py-14 text-center text-white sm:px-12 sm:py-16"
        >
          <div class="space-y-6">
            <h2 class="font-editorial mx-auto max-w-2xl text-3xl font-bold leading-tight text-white sm:text-4xl">
              Dejá de perder citas por mensajes sin responder
            </h2>
            <p class="mx-auto max-w-xl text-sm leading-relaxed text-[#FFE8EB]/90 sm:text-base">
              Creá tu cuenta gratis en un minuto, activá tu enlace público y recibí reservas en
              línea las 24 horas.
            </p>
            <div class="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
              <a
                routerLink="/registro"
                class="af-btn-on-dark inline-flex h-12 w-full items-center justify-center rounded-xl px-7 text-sm sm:w-auto sm:text-base"
              >
                Crear cuenta gratis
              </a>
              <a
                routerLink="/b/barberia-el-patron"
                class="af-btn-on-dark-ghost inline-flex h-12 w-full items-center justify-center rounded-xl px-7 text-sm sm:w-auto sm:text-base"
              >
                Ver portal en vivo →
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class LandingPage implements OnInit {
  private readonly http = inject(HttpClient);

  readonly planes = signal<Plan[]>([]);
  readonly loadingPlanes = signal(true);
  readonly selectedPreviewIndex = signal(0);
  readonly selectedSlot = signal('2:30 PM');
  readonly openFaqIndex = signal<number | null>(0);
  readonly formatPrecio = formatPrecio;
  readonly stars = [1, 2, 3, 4, 5];

  readonly industries = [
    'Barberías',
    'Salones de belleza',
    'Uñas y cejas',
    'Clínicas dentales',
    'Fisioterapia',
    'Estudios de tatuaje',
  ];

  readonly steps = [
    {
      num: '01',
      title: 'Configurás tu negocio en minutos',
      description:
        'Agregá tus servicios con duración y precio, registrá a tu equipo y definí horarios o descansos desde un panel claro y rápido.',
    },
    {
      num: '02',
      title: 'Compartís tu enlace o código QR',
      description:
        'Poné tu enlace exclusivo en la bio de Instagram, en tu respuesta automática de WhatsApp o imprimí el QR en la recepción.',
    },
    {
      num: '03',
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
      icon: 'brand',
      title: 'Tu propia marca y enlace exclusivo',
      description:
        'Recibís un portal propio (/b/tu-negocio) con tu color y código QR listo para imprimir. Tus clientes nunca ven a otros negocios.',
    },
    {
      icon: 'shield',
      title: 'Cero citas duplicadas',
      description:
        'Cada espacio se bloquea de forma automática en el instante en que se confirma, incluso si dos personas reservan al mismo tiempo.',
    },
    {
      icon: 'team',
      title: 'Control total de equipo y horarios',
      description:
        'Gestioná barberos o especialistas por separado, asigná almuerzos, días libres y pausas excepcionales en un clic.',
    },
    {
      icon: 'bolt',
      title: 'Sin apps ni contraseñas para tus clientes',
      description:
        'Reservar toma 4 toques desde el celular. Cada cita incluye un enlace privado para consultar detalles o reagendar sin llamarte.',
    },
    {
      icon: 'users',
      title: 'Directorio e historial de clientes',
      description:
        'Guardá visitas anteriores, notas importantes de servicio y abrí un chat de WhatsApp con tu cliente directamente desde la agenda.',
    },
    {
      icon: 'card',
      title: 'Pagos locales claros y seguros',
      description:
        'Tu suscripción se paga sin enredos con tarjeta, SINPE Móvil o transferencia bancaria procesada de forma segura por ONVO Pay.',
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
      initials: 'AV',
    },
    {
      quote:
        'Mis clientas agradecen no tener que instalar nada ni esperar confirmación. Desde que pusimos el enlace en Instagram nos llegan reservas incluso de noche.',
      author: 'Mariana Quesada',
      role: 'Directora',
      business: 'Casa Bruma Salón',
      location: 'Heredia',
      initials: 'MQ',
    },
    {
      quote:
        'Con tres especialistas era común que se cruzaran citas por WhatsApp. El panel nos dio visibilidad inmediata de todo el equipo y cero malentendidos.',
      author: 'Dr. Esteban Mora',
      role: 'Odontólogo',
      business: 'Sonrisa Vital',
      location: 'Alajuela',
      initials: 'EM',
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
        'Podés pagar tu plan mensual o anual con tarjeta Visa o Mastercard, SINPE Móvil o transferencia bancaria en colones, todo procesado de forma segura mediante ONVO Pay.',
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
