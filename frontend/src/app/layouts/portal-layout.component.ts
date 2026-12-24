import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-portal-layout',
  standalone: true,
  imports: [RouterOutlet],
  template: `
    <div class="min-h-screen bg-[var(--af-bg)] text-[var(--af-ink)]">
      <main class="mx-auto max-w-3xl px-4 py-6 sm:py-10">
        <router-outlet />
      </main>
      <footer class="pb-10 text-center text-xs text-[#6E5B5F]">
        Reservas impulsadas por
        <span class="font-bold text-[#1B1113]">Agenda<span class="text-[#E11D3A]">Flow</span></span>
      </footer>
    </div>
  `,
})
export class PortalLayoutComponent {}
