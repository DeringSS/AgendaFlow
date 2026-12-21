import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { DsafLogoComponent } from '../shared/components/dsaf-logo.component';

@Component({
  selector: 'app-landing-layout',
  standalone: true,
  imports: [RouterLink, RouterOutlet, DsafLogoComponent],
  template: `
    <div class="af-grid-bg flex min-h-screen flex-col text-slate-100">
      <header class="sticky top-0 z-30 border-b border-white/[0.07] bg-[#06080F]/75 backdrop-blur-xl">
        <div class="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <a routerLink="/" class="group flex items-center gap-3 font-display text-base font-bold tracking-tight text-white">
            <app-dsaf-logo size="md" />
            <span class="hidden h-5 w-px bg-white/15 sm:inline-block" aria-hidden="true"></span>
            <span class="hidden sm:inline">Agenda<span class="text-cyan-400">Flow</span></span>
          </a>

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
      </header>

      <main class="flex-1">
        <router-outlet />
      </main>

      <footer class="border-t border-white/[0.06] bg-[#06080F]/80 backdrop-blur">
        <div class="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:px-6">
          <p>© {{ year }} <span class="text-slate-300">AgendaFlow</span> · SaaS multi-tenant de citas.</p>
          <p class="font-mono text-[11px] text-slate-500">Costa Rica · Angular · NestJS · Supabase · ONVO Pay</p>
        </div>
      </footer>
    </div>
  `,
})
export class LandingLayoutComponent {
  readonly year = new Date().getFullYear();
}
