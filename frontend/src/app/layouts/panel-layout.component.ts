import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/services/auth.service';
import { ToastService } from '../core/services/toast.service';
import { DsafLogoComponent } from '../shared/components/dsaf-logo.component';
import { AfIconComponent, type AfIconName } from '../shared/components/af-icon.component';

interface PanelNavItem {
  to: string;
  label: string;
  icon: AfIconName;
  exact: boolean;
}

@Component({
  selector: 'app-panel-layout',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, DsafLogoComponent, AfIconComponent],
  template: `
    <div class="af-grid-bg min-h-screen text-slate-100 md:flex">
      <!-- Sidebar Desktop -->
      <aside class="hidden w-64 shrink-0 flex-col border-r border-white/[0.07] bg-[#080C17]/90 backdrop-blur-xl md:flex">
        <div class="flex h-16 items-center gap-2.5 border-b border-white/[0.07] px-4">
          <app-dsaf-logo size="sm" />
          <span class="h-6 w-px shrink-0 bg-white/12" aria-hidden="true"></span>
          <div class="min-w-0">
            <p class="truncate font-display text-sm font-bold text-white">
              {{ auth.negocio()?.nombre ?? 'AgendaFlow' }}
            </p>
            <p class="truncate font-mono text-[11px] text-cyan-400/80">/{{ auth.negocio()?.slug }}</p>
          </div>
        </div>

        <nav class="flex-1 space-y-1 p-3">
          @for (item of desktopNav; track item.to) {
            <a
              [routerLink]="item.to"
              routerLinkActive="bg-cyan-400/12 text-cyan-300 ring-1 ring-cyan-400/25"
              [routerLinkActiveOptions]="{ exact: item.exact }"
              class="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-slate-400 transition-colors hover:bg-white/[0.05] hover:text-white"
            >
              <app-icon [name]="item.icon" sizeClass="h-4 w-4" />
              <span>{{ item.label }}</span>
            </a>
          }
        </nav>

        <div class="space-y-2 border-t border-white/[0.07] p-3">
          @if (auth.negocio(); as neg) {
            <div class="flex gap-1.5">
              <button
                type="button"
                (click)="copyLink()"
                class="af-btn-secondary inline-flex h-9 flex-1 items-center justify-center rounded-lg px-3 text-xs font-medium"
              >
                Copiar enlace
              </button>
              <a
                [href]="'/b/' + neg.slug"
                target="_blank"
                rel="noreferrer"
                class="af-btn-secondary inline-flex h-9 w-9 items-center justify-center rounded-lg text-sm"
                title="Abrir portal público"
              >
                ↗
              </a>
            </div>
          }
          <button
            type="button"
            (click)="logout()"
            class="flex h-9 w-full items-center gap-2 rounded-lg px-3 text-sm font-medium text-slate-400 transition hover:bg-white/[0.05] hover:text-white"
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      <!-- Main -->
      <div class="flex min-w-0 flex-1 flex-col">
        <header class="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-white/[0.07] bg-[#080C17]/85 px-4 backdrop-blur-xl md:hidden">
          <p class="truncate font-display text-sm font-bold text-white">
            {{ auth.negocio()?.nombre ?? 'AgendaFlow' }}
          </p>
          <div class="flex items-center gap-1.5">
            <a
              routerLink="/panel/suscripcion"
              class="rounded-lg border border-cyan-400/25 bg-cyan-400/10 px-2.5 py-1 text-xs font-medium text-cyan-300"
            >
              Plan
            </a>
            <button
              type="button"
              (click)="copyLink()"
              class="rounded-lg px-2 py-1 text-xs font-medium text-slate-300 hover:bg-white/[0.06]"
            >
              Link
            </button>
            <button
              type="button"
              (click)="logout()"
              class="rounded-lg px-2 py-1 text-xs font-medium text-slate-400 hover:bg-white/[0.06]"
            >
              Salir
            </button>
          </div>
        </header>

        <main class="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 py-6 pb-24 md:px-8 md:pb-10">
          @if (!auth.negocioOperativo()) {
            <div class="flex flex-col gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-amber-200 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p class="text-sm font-semibold text-amber-100">
                  Tu suscripción no está activa ({{ auth.suscripcion()?.estado ?? 'sin plan' }})
                </p>
                <p class="text-xs text-amber-200/80">
                  El panel está en modo solo lectura y las reservas públicas están pausadas. Tus datos siguen seguros.
                </p>
              </div>
              <a
                routerLink="/panel/suscripcion"
                class="inline-flex shrink-0 items-center justify-center rounded-lg bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-300"
              >
                Ver plan
              </a>
            </div>
          }
          <router-outlet />
        </main>
      </div>

      <!-- Bottom Nav Mobile -->
      <nav class="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-white/[0.08] bg-[#080C17]/95 backdrop-blur-xl md:hidden">
        @for (item of mobileNav; track item.to) {
          <a
            [routerLink]="item.to"
            routerLinkActive="text-cyan-300 font-semibold"
            [routerLinkActiveOptions]="{ exact: item.exact }"
            class="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-slate-500"
          >
            <app-icon [name]="item.icon" sizeClass="h-5 w-5" />
            <span>{{ item.label }}</span>
          </a>
        }
      </nav>
    </div>
  `,
})
export class PanelLayoutComponent {
  readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly desktopNav: PanelNavItem[] = [
    { to: '/panel', label: 'Hoy', icon: 'home', exact: true },
    { to: '/panel/agenda', label: 'Agenda', icon: 'calendar', exact: false },
    { to: '/panel/servicios', label: 'Servicios', icon: 'scissors', exact: false },
    { to: '/panel/profesionales', label: 'Profesionales', icon: 'user', exact: false },
    { to: '/panel/horarios', label: 'Horarios', icon: 'clock', exact: false },
    { to: '/panel/clientes', label: 'Clientes', icon: 'users', exact: false },
    { to: '/panel/negocio', label: 'Mi negocio', icon: 'settings', exact: false },
    { to: '/panel/suscripcion', label: 'Suscripción', icon: 'card', exact: false },
  ];

  readonly mobileNav: PanelNavItem[] = [
    { to: '/panel', label: 'Hoy', icon: 'home', exact: true },
    { to: '/panel/agenda', label: 'Agenda', icon: 'calendar', exact: false },
    { to: '/panel/servicios', label: 'Servicios', icon: 'scissors', exact: false },
    { to: '/panel/horarios', label: 'Horarios', icon: 'clock', exact: false },
    { to: '/panel/negocio', label: 'Negocio', icon: 'settings', exact: false },
  ];

  async copyLink(): Promise<void> {
    const slug = this.auth.negocio()?.slug;
    if (!slug) return;
    const url = `${window.location.origin}/b/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      this.toast.success('Enlace copiado al portapapeles');
    } catch {
      this.toast.show(url, 'info');
    }
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
