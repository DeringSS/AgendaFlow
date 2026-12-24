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
    <footer class="border-t border-[#8F0417] bg-[#5B0A14] pb-10 pt-16 text-[#FAF7F6]">
      <div class="mx-auto max-w-6xl px-4 sm:px-6">
        <div class="grid gap-12 md:grid-cols-[2fr_1fr_1fr]">
          <!-- Column 1: Brand & tagline -->
          <div>
            <a
              [routerLink]="['/']"
              fragment="inicio"
              aria-label="AgendaFlow DSAF, volver al inicio"
              class="inline-flex items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFA3AE]"
            >
              <app-dsaf-logo size="lg" variant="dark" />
            </a>

            <p class="font-editorial mt-6 text-2xl font-bold leading-snug text-white sm:text-3xl">
              Sistema inteligente de citas en línea
            </p>

            <p class="mt-4 max-w-md text-sm leading-relaxed text-[#FFE8EB]/90">
              Plataforma de reservas y gestión diseñada en Costa Rica para barberías,
              salones de belleza, estudios y clínicas que quieren atender mejor sin vivir
              pegados al teléfono.
            </p>

            <div class="mt-6 inline-flex items-center gap-2 rounded-full border border-[#FFA3AE]/50 bg-white/10 px-3 py-1.5 text-xs font-medium text-[#FFE8EB]">
              <span class="h-2 w-2 rounded-full bg-[#FFA3AE]"></span>
              Operativo 24/7 · San José, Costa Rica
            </div>
          </div>

          <!-- Column 2: Explore -->
          <div>
            <h2 class="mb-5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FFA3AE]">
              Explora la plataforma
            </h2>
            <ul class="grid gap-3">
              @for (link of navLinks; track link.fragment) {
                <li>
                  <a
                    [routerLink]="['/']"
                    [fragment]="link.fragment"
                    class="inline-flex items-center gap-2 text-sm text-[#FFE8EB] transition-colors hover:text-white hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFA3AE]"
                  >
                    <span>{{ link.label }}</span>
                    <span aria-hidden="true" class="text-[#FFA3AE]">→</span>
                  </a>
                </li>
              }
            </ul>
          </div>

          <!-- Column 3: Access & support -->
          <div>
            <h2 class="mb-5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FFA3AE]">
              Acceso y soporte
            </h2>
            <ul class="grid gap-3.5">
              @for (item of actionLinks; track item.label) {
                <li>
                  <a
                    [routerLink]="[item.route]"
                    [fragment]="item.fragment"
                    class="inline-flex items-center gap-1.5 text-base font-semibold text-white transition-colors hover:text-[#FFA3AE] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFA3AE]"
                  >
                    <span>{{ item.label }}</span>
                    <span aria-hidden="true" class="text-[#FFA3AE]">↗</span>
                  </a>
                </li>
              }
            </ul>
          </div>
        </div>

        <!-- Bottom divider & copyright -->
        <div class="mt-14 border-t border-[#8F0417] pt-6">
          <div class="flex flex-col items-center justify-between gap-2 text-center text-xs text-[#FFE8EB]/85 sm:flex-row sm:text-left">
            <p>
              © {{ year }} <span class="font-semibold text-white">DSAF · AgendaFlow</span>.
              Todos los derechos reservados.
            </p>
            <p class="font-mono text-[11px] text-[#FFA3AE]">
              Costa Rica · Pagos seguros con tarjeta y SINPE Móvil vía ONVO Pay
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
