import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DsafLogoComponent } from './dsaf-logo.component';

interface FooterAnchor {
  label: string;
  fragment: string;
}

interface FooterActionLink {
  label: string;
  route: string;
  fragment?: string;
}

@Component({
  selector: 'app-landing-footer',
  standalone: true,
  imports: [RouterLink, DsafLogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer class="border-t border-[#2D3A46] bg-[#1C242B] pb-10 pt-14 text-[#F1F5F9]">
      <div class="mx-auto max-w-6xl px-4 sm:px-6">
        <div class="grid gap-12 md:grid-cols-[2fr_1fr_1fr]">
          <!-- Column 1: Brand & tagline -->
          <div>
            <a
              [routerLink]="['/']"
              fragment="inicio"
              aria-label="AgendaFlow DSAF, volver al inicio"
              class="inline-flex items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#CBD5E1]"
            >
              <app-dsaf-logo size="lg" variant="dark" />
            </a>

            <p class="ts-title mt-5 text-2xl leading-snug text-white sm:text-3xl">
              Sistema inteligente de citas en línea
            </p>

            <p class="mt-3 max-w-md text-sm leading-relaxed text-[#CBD5E1]">
              Plataforma de reservas y gestión diseñada en Costa Rica para barberías,
              salones de belleza, estudios y clínicas que quieren atender mejor sin vivir
              pegados al teléfono.
            </p>

            <p class="mt-5 font-mono text-xs text-[#94A3B8]">
              Operativo 24/7 · San José, Costa Rica
            </p>
          </div>

          <!-- Column 2: Explore -->
          <div>
            <h2 class="mb-4 text-sm font-semibold text-[#94A3B8]">
              Explora la plataforma
            </h2>
            <ul class="grid gap-2.5">
              @for (link of navLinks; track link.fragment) {
                <li>
                  <a
                    [routerLink]="['/']"
                    [fragment]="link.fragment"
                    class="inline-flex items-center text-sm text-[#E2E8F0] transition-colors hover:text-white hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#CBD5E1]"
                  >
                    {{ link.label }}
                  </a>
                </li>
              }
            </ul>
          </div>

          <!-- Column 3: Access & support -->
          <div>
            <h2 class="mb-4 text-sm font-semibold text-[#94A3B8]">
              Acceso y soporte
            </h2>
            <ul class="grid gap-3">
              @for (item of actionLinks; track item.label) {
                <li>
                  <a
                    [routerLink]="[item.route]"
                    [fragment]="item.fragment"
                    class="inline-flex items-center text-sm font-semibold text-white transition-colors hover:text-[#CBD5E1] hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#CBD5E1]"
                  >
                    {{ item.label }}
                  </a>
                </li>
              }
            </ul>
          </div>
        </div>

        <!-- Bottom divider & copyright -->
        <div class="mt-12 border-t border-[#2D3A46] pt-6">
          <div class="flex flex-col items-center justify-between gap-2 text-center text-xs text-[#CBD5E1] sm:flex-row sm:text-left">
            <p>
              © {{ year }} <span class="font-semibold text-white">DSAF · AgendaFlow</span>.
              Todos los derechos reservados.
            </p>
            <p class="font-mono text-[11px] text-[#94A3B8]">
              Costa Rica · Pagos seguros con tarjeta vía ONVO Pay
            </p>
          </div>
        </div>
      </div>
    </footer>
  `,
})
export class LandingFooterComponent {
  readonly year = new Date().getFullYear();

  readonly navLinks: FooterAnchor[] = [
    { label: 'Inicio', fragment: 'inicio' },
    { label: 'Cómo funciona', fragment: 'como-funciona' },
    { label: 'Beneficios', fragment: 'beneficios' },
    { label: 'Planes', fragment: 'planes' },
    { label: 'Preguntas frecuentes', fragment: 'faq' },
  ];

  readonly actionLinks: FooterActionLink[] = [
    { label: 'Crear cuenta gratis', route: '/registro' },
    { label: 'Iniciar sesión', route: '/login' },
    { label: 'Ver portal en vivo', route: '/b/barberia-el-patron' },
    { label: 'Pagos con ONVO Pay', route: '/', fragment: 'planes' },
  ];
}
