import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-landing-layout',
  standalone: true,
  imports: [RouterLink, RouterOutlet],
  template: `
    <div class="flex min-h-screen flex-col bg-slate-50">
      <header class="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div class="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <a routerLink="/" class="flex items-center gap-2 font-bold text-slate-900">
            <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
              AF
            </span>
            <span>AgendaFlow</span>
          </a>

          <nav class="flex items-center gap-2 sm:gap-3">
            <a
              routerLink="/demo"
              class="inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Demo
            </a>
            <a
              routerLink="/login"
              class="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Entrar
            </a>
            <a
              routerLink="/registro"
              class="hidden h-9 items-center rounded-lg bg-slate-900 px-3 text-sm font-medium text-white hover:bg-slate-800 sm:inline-flex"
            >
              Probar gratis
            </a>
          </nav>
        </div>
      </header>

      <main class="flex-1">
        <router-outlet />
      </main>

      <footer class="border-t border-slate-200 bg-white">
        <div class="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row">
          <p>© {{ year }} AgendaFlow. SaaS multi-tenant de citas.</p>
          <p>Hecho en Costa Rica · Angular + NestJS + Supabase</p>
        </div>
      </footer>
    </div>
  `,
})
export class LandingLayoutComponent {
  readonly year = new Date().getFullYear();
}
