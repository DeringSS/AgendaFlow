import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-portal-layout',
  standalone: true,
  imports: [RouterOutlet],
  template: `
    <div class="af-grid-bg min-h-screen text-slate-100">
      <main class="mx-auto max-w-3xl px-4 py-6 sm:py-10">
        <router-outlet />
      </main>
      <footer class="pb-10 text-center text-xs text-slate-500">
        Reservas impulsadas por
        <span class="font-display font-semibold text-slate-300">Agenda<span class="text-cyan-400">Flow</span></span>
      </footer>
    </div>
  `,
})
export class PortalLayoutComponent {}
