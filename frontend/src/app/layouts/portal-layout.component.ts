import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-portal-layout',
  standalone: true,
  imports: [RouterOutlet],
  template: `
    <div class="min-h-screen bg-slate-50">
      <main class="mx-auto max-w-3xl px-4 py-6 sm:py-10">
        <router-outlet />
      </main>
      <footer class="pb-8 text-center text-xs text-slate-400">
        Reservas impulsadas por <span class="font-medium text-slate-500">AgendaFlow</span>
      </footer>
    </div>
  `,
})
export class PortalLayoutComponent {}
