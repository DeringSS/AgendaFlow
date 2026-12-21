import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-landing-layout',
  standalone: true,
  imports: [RouterLink, RouterOutlet],
  template: `
    <div class="af-grid-bg flex min-h-screen flex-col text-slate-100">
      <header class="sticky top-0 z-30 border-b border-white/[0.07] bg-[#06080F]/75 backdrop-blur-xl">
        <div class="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <a routerLink="/" class="group flex items-center gap-2.5 font-display text-base font-bold tracking-tight text-white">
            <span class="relative flex h-8 w-8 items-center justify-center rounded-lg bg-[#0D1220] text-xs font-bold text-cyan-300 ring-1 ring-cyan-400/40 shadow-[0_0_20px_-6px_rgba(34,211,238,0.65)] transition group-hover:ring-cyan-300">
              AF
            </span>
            <span>Agenda<span class="text-cyan-400">Flow</span></span>
          </a>

          <nav class="flex items-center gap-2 sm:gap-3">
            <a
              routerLink="/demo"
              class="inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
            >
              Demo
            </a>
            <a
              routerLink="/login"
              class="af-btn-secondary inline-flex h-9 items-center rounded-lg px-3.5 text-sm font-medium"
            >
              Entrar
            </a>
            <a
              routerLink="/registro"
              class="af-btn-primary hidden h-9 items-center rounded-lg px-4 text-sm sm:inline-flex"
            >
              Probar gratis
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
