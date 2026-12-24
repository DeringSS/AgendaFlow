import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { DsafLogoComponent } from '../shared/components/dsaf-logo.component';
import { LandingFooterComponent } from '../shared/components/landing-footer.component';

@Component({
  selector: 'app-landing-layout',
  standalone: true,
  imports: [RouterLink, RouterOutlet, DsafLogoComponent, LandingFooterComponent],
  template: `
    <div class="flex min-h-screen flex-col bg-[var(--af-bg)] text-[var(--af-ink)]">
      <header class="sticky top-0 z-30 border-b border-[var(--af-border)] bg-[var(--af-bg)]">
        <div class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <a
            [routerLink]="['/']"
            fragment="inicio"
            (click)="closeMenu()"
            class="flex shrink-0 items-center gap-3 text-base font-bold tracking-tight text-[#1B1113]"
          >
            <span class="inline-flex sm:hidden">
              <app-dsaf-logo size="sm" variant="light" />
            </span>
            <span class="hidden sm:inline-flex">
              <app-dsaf-logo size="md" variant="light" />
            </span>
            <span class="hidden h-5 w-px bg-[var(--af-border-strong)] sm:inline-block" aria-hidden="true"></span>
            <span class="hidden whitespace-nowrap sm:inline">Agenda<span class="text-[#E11D3A]">Flow</span></span>
          </a>

          <nav aria-label="Navegación principal" class="hidden items-center gap-7 md:flex">
            @for (item of navLinks; track item.fragment) {
              <a
                [routerLink]="['/']"
                [fragment]="item.fragment"
                class="whitespace-nowrap py-1 text-sm font-medium text-[#524245] transition-colors hover:text-[#8F0417] hover:underline hover:underline-offset-4"
              >
                {{ item.label }}
              </a>
            }
          </nav>

          <nav aria-label="Acceso de cuenta" class="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <a
              routerLink="/login"
              class="af-btn-secondary hidden h-9 items-center whitespace-nowrap rounded-lg px-3.5 text-sm font-medium sm:inline-flex"
            >
              Iniciar sesión
            </a>
            <a
              routerLink="/registro"
              class="af-btn-primary inline-flex h-9 items-center whitespace-nowrap rounded-lg px-3.5 text-sm sm:px-4"
            >
              Registrarse
            </a>
            <button
              type="button"
              (click)="toggleMenu()"
              [attr.aria-expanded]="mobileMenuOpen()"
              aria-controls="mobile-landing-menu"
              aria-label="Abrir menú de navegación"
              class="af-btn-secondary inline-flex h-9 w-9 items-center justify-center rounded-lg md:hidden"
            >
              @if (mobileMenuOpen()) {
                <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              } @else {
                <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              }
            </button>
          </nav>
        </div>

        @if (mobileMenuOpen()) {
          <div
            id="mobile-landing-menu"
            class="border-t border-[var(--af-border)] bg-white px-4 py-4 md:hidden"
          >
            <nav aria-label="Menú móvil" class="flex flex-col gap-1">
              @for (item of navLinks; track item.fragment) {
                <a
                  [routerLink]="['/']"
                  [fragment]="item.fragment"
                  (click)="closeMenu()"
                  class="rounded-lg px-3 py-2.5 text-sm font-medium text-[#1B1113] transition-colors hover:bg-[#F4EEED] hover:text-[#8F0417]"
                >
                  {{ item.label }}
                </a>
              }
              <div class="mt-2 flex flex-col gap-2 border-t border-[var(--af-border)] pt-3">
                <a
                  routerLink="/login"
                  (click)="closeMenu()"
                  class="af-btn-secondary inline-flex h-10 items-center justify-center rounded-lg text-sm font-medium"
                >
                  Iniciar sesión
                </a>
                <a
                  routerLink="/registro"
                  (click)="closeMenu()"
                  class="af-btn-primary inline-flex h-10 items-center justify-center rounded-lg text-sm"
                >
                  Registrarse gratis
                </a>
              </div>
            </nav>
          </div>
        }

        <!-- Solid Ruby Red scroll progress indicator -->
        <div
          #progressRef
          aria-hidden="true"
          class="h-[2px] w-full origin-left scale-x-0 bg-[#E11D3A] will-change-transform"
        ></div>
      </header>

      <main class="relative flex-1 overflow-x-clip bg-[var(--af-bg)]">
        <router-outlet />
      </main>

      <app-landing-footer />
    </div>
  `,
})
export class LandingLayoutComponent implements AfterViewInit {
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private readonly progressRef = viewChild<ElementRef<HTMLElement>>('progressRef');

  readonly mobileMenuOpen = signal(false);

  readonly navLinks = [
    { label: 'Cómo funciona', fragment: 'como-funciona' },
    { label: 'Beneficios', fragment: 'beneficios' },
    { label: 'Planes', fragment: 'planes' },
    { label: 'Preguntas', fragment: 'faq' },
  ];

  toggleMenu(): void {
    this.mobileMenuOpen.update((v) => !v);
  }

  closeMenu(): void {
    this.mobileMenuOpen.set(false);
  }

  ngAfterViewInit(): void {
    const bar = this.progressRef()?.nativeElement;
    if (!bar) return;

    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduceMotion) return;

    this.ngZone.runOutsideAngular(() => {
      let rafId = 0;

      const updateProgress = () => {
        rafId = 0;
        const maxScroll = Math.max(
          0,
          document.documentElement.scrollHeight - window.innerHeight,
        );
        const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
        bar.style.transform = `scaleX(${ratio.toFixed(4)})`;
      };

      const scheduleUpdate = () => {
        if (!rafId) rafId = requestAnimationFrame(updateProgress);
      };

      updateProgress();
      window.addEventListener('scroll', scheduleUpdate, { passive: true });
      window.addEventListener('resize', scheduleUpdate, { passive: true });

      this.destroyRef.onDestroy(() => {
        if (rafId) cancelAnimationFrame(rafId);
        window.removeEventListener('scroll', scheduleUpdate);
        window.removeEventListener('resize', scheduleUpdate);
      });
    });
  }
}
