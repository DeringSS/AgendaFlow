import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/services/auth.service';
import { DsafLogoComponent } from '../shared/components/dsaf-logo.component';

@Component({
  selector: 'app-superadmin-layout',
  standalone: true,
  imports: [RouterLink, RouterOutlet, DsafLogoComponent],
  template: `
    <div class="af-grid-bg min-h-screen text-slate-100">
      <header class="sticky top-0 z-20 border-b border-white/[0.07] bg-[#080C17]/85 backdrop-blur-xl">
        <div class="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <a routerLink="/superadmin" class="flex items-center gap-2.5 font-display font-bold text-white">
            <app-dsaf-logo size="sm" />
            <span class="h-5 w-px bg-white/15" aria-hidden="true"></span>
            <span class="hidden text-sm font-bold sm:inline">Agenda<span class="text-cyan-400">Flow</span></span>
            <span class="rounded-full border border-emerald-400/35 bg-emerald-400/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
              Super-Admin
            </span>
          </a>
          <button
            type="button"
            (click)="logout()"
            class="af-btn-secondary rounded-lg px-3.5 py-1.5 text-xs font-medium"
          >
            Cerrar sesión
          </button>
        </div>
      </header>
      <main class="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <router-outlet />
      </main>
    </div>
  `,
})
export class SuperAdminLayoutComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
