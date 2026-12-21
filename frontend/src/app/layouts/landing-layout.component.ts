import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  inject,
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
    <div class="flex min-h-screen flex-col bg-[#06080F] text-slate-100">
      <header class="sticky top-0 z-30 border-b border-white/[0.07] bg-[#06080F]/80 backdrop-blur-xl">
        <div class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a
            [routerLink]="['/']"
            fragment="inicio"
            class="group flex items-center gap-3 font-display text-base font-bold tracking-wide text-white"
          >
            <app-dsaf-logo size="md" />
            <span class="hidden h-5 w-px bg-white/15 sm:inline-block" aria-hidden="true"></span>
            <span class="hidden sm:inline">Agenda<span class="text-cyan-400">Flow</span></span>
          </a>

          <nav aria-label="Navegación principal" class="hidden items-center gap-7 md:flex">
            @for (item of navLinks; track item.fragment) {
              <a
                [routerLink]="['/']"
                [fragment]="item.fragment"
                class="relative py-1 text-sm font-medium text-slate-300 transition-colors hover:text-cyan-300 after:absolute after:bottom-0 after:left-0 after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-cyan-400 after:transition-transform after:duration-300 hover:after:origin-left hover:after:scale-x-100"
              >
                {{ item.label }}
              </a>
            }
          </nav>

          <nav class="flex items-center gap-2 sm:gap-3">
            <a
              routerLink="/login"
              class="af-btn-secondary inline-flex h-9 items-center rounded-lg px-3.5 text-sm font-medium"
            >
              Iniciar sesión
            </a>
            <a
              routerLink="/registro"
              class="af-btn-primary inline-flex h-9 items-center rounded-lg px-4 text-sm"
            >
              Registrarse
            </a>
          </nav>
        </div>

        <!-- Scroll progress bar -->
        <div
          #progressRef
          aria-hidden="true"
          class="h-[2px] w-full origin-left scale-x-0 bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500 will-change-transform"
        ></div>
      </header>

      <!-- Curtain layer above the sticky parallax footer -->
      <main class="af-grid-bg relative z-10 flex-1 shadow-[0_24px_60px_rgba(0,0,0,0.92)]">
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

  readonly navLinks = [
    { label: 'Cómo funciona', fragment: 'como-funciona' },
    { label: 'Beneficios', fragment: 'beneficios' },
    { label: 'Planes', fragment: 'planes' },
    { label: 'Preguntas', fragment: 'faq' },
  ];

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
