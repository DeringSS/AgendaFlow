import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  inject,
  viewChild,
} from '@angular/core';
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
    <footer
      #footerRef
      class="relative z-0 overflow-hidden border-t border-cyan-400/15 bg-[#04060C] pb-10 pt-16 text-white [@media(min-height:600px)]:sticky [@media(min-height:600px)]:bottom-0"
    >
      <!-- Ambient cyan/indigo glow -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(60%_100%_at_50%_0%,rgba(34,211,238,0.12)_0%,rgba(99,102,241,0.06)_48%,transparent_82%)]"
      ></div>

      <div
        #contentRef
        class="relative mx-auto max-w-6xl px-4 will-change-transform sm:px-6"
      >
        <div class="grid gap-12 md:grid-cols-[2fr_1fr_1fr]">
          <!-- Column 1: Brand & tagline -->
          <div>
            <a
              [routerLink]="['/']"
              fragment="inicio"
              aria-label="AgendaFlow DSAF, volver al inicio"
              class="inline-flex items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400"
            >
              <app-dsaf-logo size="lg" />
            </a>

            <p class="mt-7 font-display text-xl font-bold uppercase leading-snug tracking-wide text-white sm:text-2xl">
              Sistema inteligente
              <br />
              <span class="af-text-gradient">de citas en línea</span>
            </p>

            <p class="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
              Plataforma de reservas y gestión diseñada en Costa Rica para barberías,
              salones de belleza, estudios y clínicas que quieren atender mejor sin vivir
              pegados al teléfono.
            </p>

            <div class="mt-6 inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/[0.07] px-3 py-1.5 text-xs font-medium text-emerald-300">
              <span class="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]"></span>
              Operativo 24/7 · San José, Costa Rica
            </div>
          </div>

          <!-- Column 2: Explore (VARQS sliding underline + arrow) -->
          <div>
            <h2 class="mb-5 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-cyan-400">
              Explora la plataforma
            </h2>
            <ul class="grid gap-3">
              @for (link of navLinks; track link.fragment) {
                <li>
                  <a
                    [routerLink]="['/']"
                    [fragment]="link.fragment"
                    class="group inline-flex items-center gap-2 text-sm text-slate-200 transition-colors hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400"
                  >
                    <span
                      class="relative inline-block pb-0.5 transition-transform duration-300 group-hover:translate-x-1 after:absolute after:bottom-0 after:left-0 after:h-0.5 after:w-full after:origin-right after:scale-x-0 after:bg-cyan-400 after:transition-transform after:duration-500 after:ease-[cubic-bezier(0.2,0.75,0.5,1)] group-hover:after:origin-left group-hover:after:scale-x-100 group-focus-visible:after:origin-left group-focus-visible:after:scale-x-100 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 motion-reduce:after:transition-none"
                    >
                      {{ link.label }}
                    </span>
                    <span
                      aria-hidden="true"
                      class="text-cyan-400/80 transition-transform duration-300 group-hover:translate-x-2 group-hover:text-cyan-300 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
                    >
                      →
                    </span>
                  </a>
                </li>
              }
            </ul>
          </div>

          <!-- Column 3: Access & support (VARQS dual-layer text roll + ↗) -->
          <div>
            <h2 class="mb-5 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-cyan-400">
              Acceso y soporte
            </h2>
            <ul class="grid gap-3.5">
              @for (item of actionLinks; track item.label) {
                <li>
                  <a
                    [routerLink]="[item.route]"
                    [fragment]="item.fragment"
                    class="group inline-flex items-center gap-2 font-display text-base font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400"
                  >
                    <span class="relative inline-flex overflow-hidden leading-tight">
                      <span
                        class="block transition-transform duration-500 ease-[cubic-bezier(0.25,1,0.33,1)] group-hover:-translate-y-[120%] group-focus-visible:-translate-y-[120%] motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 motion-reduce:group-focus-visible:translate-y-0"
                      >
                        {{ item.label }}
                      </span>
                      <span
                        aria-hidden="true"
                        class="absolute inset-0 block translate-y-[120%] text-cyan-300 transition-transform duration-500 ease-[cubic-bezier(0.25,1,0.33,1)] group-hover:translate-y-0 group-focus-visible:translate-y-0 motion-reduce:hidden"
                      >
                        {{ item.label }}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      class="relative inline-flex overflow-hidden leading-tight text-cyan-400"
                    >
                      <span
                        class="block transition-transform duration-500 ease-[cubic-bezier(0.25,1,0.33,1)] group-hover:-translate-y-[120%] group-focus-visible:-translate-y-[120%] motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 motion-reduce:group-focus-visible:translate-y-0"
                      >
                        ↗
                      </span>
                      <span
                        class="absolute inset-0 block translate-y-[120%] text-cyan-300 transition-transform duration-500 ease-[cubic-bezier(0.25,1,0.33,1)] group-hover:translate-y-0 group-focus-visible:translate-y-0 motion-reduce:hidden"
                      >
                        ↗
                      </span>
                    </span>
                  </a>
                </li>
              }
            </ul>
          </div>
        </div>

        <!-- Bottom animated divider & copyright -->
        <div class="mt-14 pt-6">
          <div
            #dividerRef
            aria-hidden="true"
            class="mb-6 h-px origin-left bg-gradient-to-r from-cyan-400/70 via-sky-400/45 to-indigo-500/60 will-change-transform"
          ></div>

          <div class="flex flex-col items-center justify-between gap-2 text-center text-xs text-slate-400 sm:flex-row sm:text-left">
            <p>
              © {{ year }} <span class="font-semibold text-white">DSAF · AgendaFlow</span>.
              Todos los derechos reservados.
            </p>
            <p class="font-mono text-[11px] text-slate-500">
              Costa Rica · Pagos seguros con tarjeta y SINPE Móvil vía ONVO Pay
            </p>
          </div>
        </div>
      </div>
    </footer>
  `,
})
export class LandingFooterComponent implements AfterViewInit {
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);

  private readonly footerRef = viewChild<ElementRef<HTMLElement>>('footerRef');
  private readonly contentRef = viewChild<ElementRef<HTMLElement>>('contentRef');
  private readonly dividerRef = viewChild<ElementRef<HTMLElement>>('dividerRef');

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

  ngAfterViewInit(): void {
    const footer = this.footerRef()?.nativeElement;
    const content = this.contentRef()?.nativeElement;
    const divider = this.dividerRef()?.nativeElement;
    if (!footer || !content || !divider) return;

    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduceMotion) {
      content.style.transform = '';
      content.style.opacity = '';
      divider.style.transform = '';
      return;
    }

    this.ngZone.runOutsideAngular(() => {
      let rafId = 0;

      const updateParallax = () => {
        rafId = 0;
        const footerHeight = footer.offsetHeight || 1;
        const maxScroll = Math.max(
          0,
          document.documentElement.scrollHeight - window.innerHeight,
        );
        const distanceFromBottom = Math.max(0, maxScroll - window.scrollY);
        const progress =
          maxScroll === 0
            ? 1
            : Math.min(1, Math.max(0, 1 - distanceFromBottom / footerHeight));

        const offsetY = (1 - progress) * -90;
        const scale = 0.95 + 0.05 * progress;
        const opacity = 0.25 + 0.75 * progress;
        const lineScaleX = Math.max(0, Math.min(1, (progress - 0.2) / 0.8));

        content.style.transform = `translate3d(0, ${offsetY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
        content.style.opacity = opacity.toFixed(3);
        divider.style.transform = `scaleX(${lineScaleX.toFixed(4)})`;
      };

      const scheduleUpdate = () => {
        if (!rafId) rafId = requestAnimationFrame(updateParallax);
      };

      updateParallax();
      window.addEventListener('scroll', scheduleUpdate, { passive: true });
      window.addEventListener('resize', scheduleUpdate, { passive: true });

      let resizeObserver: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(scheduleUpdate);
        resizeObserver.observe(document.body);
      }

      this.destroyRef.onDestroy(() => {
        if (rafId) cancelAnimationFrame(rafId);
        window.removeEventListener('scroll', scheduleUpdate);
        window.removeEventListener('resize', scheduleUpdate);
        resizeObserver?.disconnect();
        content.style.transform = '';
        content.style.opacity = '';
        divider.style.transform = '';
      });
    });
  }
}
