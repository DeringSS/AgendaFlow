import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/services/auth.service';
import { DsafLogoComponent } from '../shared/components/dsaf-logo.component';

@Component({
  selector: 'app-superadmin-layout',
  standalone: true,
  imports: [RouterLink, RouterOutlet, DsafLogoComponent],
  template: `
    <div class="min-h-screen bg-[var(--af-bg)] text-[var(--af-ink)]">
      <header class="sticky top-0 z-20 border-b border-[var(--af-border)] bg-white">
        <div class="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <a routerLink="/superadmin" class="flex items-center gap-2.5 font-bold text-[#1B1113]">
            <app-dsaf-logo size="sm" variant="light" />
            <span class="h-5 w-px bg-[var(--af-border-strong)]" aria-hidden="true"></span>
            <span class="hidden text-sm font-bold sm:inline">Agenda<span class="text-[#E11D3A]">Flow</span></span>
            <span class="rounded-md bg-[#5B0A14] px-2.5 py-0.5 text-xs font-semibold text-[#FFE8EB]">
              Super-Admin
            </span>
          </a>
          <button
            type="button"
            (click)="logout()"
            class="af-btn-secondary rounded-lg px-3.5 py-1.5 text-xs font-semibold"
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
