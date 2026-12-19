import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/services/auth.service';
import { ToastService } from '../core/services/toast.service';

@Component({
  selector: 'app-panel-layout',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <div class="min-h-screen bg-slate-50 md:flex">
      <!-- Sidebar Desktop -->
      <aside class="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div class="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
            AF
          </span>
          <div class="min-w-0">
            <p class="truncate text-sm font-bold text-slate-900">
              {{ auth.negocio()?.nombre ?? 'AgendaFlow' }}
            </p>
            <p class="truncate text-xs text-slate-500">/{{ auth.negocio()?.slug }}</p>
          </div>
        </div>

        <nav class="flex-1 space-y-1 p-3">
          @for (item of desktopNav; track item.to) {
            <a
              [routerLink]="item.to"
              routerLinkActive="bg-slate-900 text-white"
              [routerLinkActiveOptions]="{ exact: item.exact }"
              class="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <span>{{ item.icon }}</span>
              <span>{{ item.label }}</span>
            </a>
          }
        </nav>

        <div class="space-y-2 border-t border-slate-200 p-3">
          @if (auth.negocio(); as neg) {
            <div class="flex gap-1.5">
              <button
                type="button"
                (click)="copyLink()"
                class="inline-flex h-9 flex-1 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                Copiar enlace
              </button>
              <a
                [href]="'/b/' + neg.slug"
                target="_blank"
                rel="noreferrer"
                class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-sm text-slate-700 hover:bg-slate-50"
                title="Abrir portal público"
              >
                ↗
              </a>
            </div>
          }
          <button
            type="button"
            (click)="logout()"
            class="flex h-9 w-full items-center gap-2 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      <!-- Main -->
      <div class="flex min-w-0 flex-1 flex-col">
        <header class="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 md:hidden">
          <p class="truncate text-sm font-bold text-slate-900">
            {{ auth.negocio()?.nombre ?? 'AgendaFlow' }}
          </p>
          <div class="flex items-center gap-2">
            <a
              routerLink="/panel/suscripcion"
              class="rounded-lg px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Plan
            </a>
            <button
              type="button"
              (click)="copyLink()"
              class="rounded-lg px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Link
            </button>
            <button
              type="button"
              (click)="logout()"
              class="rounded-lg px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Salir
            </button>
          </div>
        </header>

        <main class="mx-auto w-full max-w-5xl flex-1 space-y-4 px-4 py-6 pb-24 md:px-8 md:pb-8">
          @if (!auth.negocioOperativo()) {
            <div class="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-900 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p class="text-sm font-semibold">
                  Tu suscripción no está activa ({{ auth.suscripcion()?.estado ?? 'sin plan' }})
                </p>
                <p class="text-xs text-amber-800">
                  El panel está en modo solo lectura y las reservas públicas están pausadas. Tus datos siguen seguros.
                </p>
              </div>
              <a
                routerLink="/panel/suscripcion"
                class="inline-flex shrink-0 items-center justify-center rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                Ver plan
              </a>
            </div>
          }
          <router-outlet />
        </main>
      </div>

      <!-- Bottom Nav Mobile -->
      <nav class="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-slate-200 bg-white md:hidden">
        @for (item of mobileNav; track item.to) {
          <a
            [routerLink]="item.to"
            routerLinkActive="text-slate-900 font-semibold"
            [routerLinkActiveOptions]="{ exact: item.exact }"
            class="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-slate-500"
          >
            <span class="text-base leading-none">{{ item.icon }}</span>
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

  readonly desktopNav = [
    { to: '/panel', label: 'Hoy', icon: '🏠', exact: true },
    { to: '/panel/agenda', label: 'Agenda', icon: '📅', exact: false },
    { to: '/panel/servicios', label: 'Servicios', icon: '✂️', exact: false },
    { to: '/panel/profesionales', label: 'Profesionales', icon: '👤', exact: false },
    { to: '/panel/horarios', label: 'Horarios', icon: '🕒', exact: false },
    { to: '/panel/clientes', label: 'Clientes', icon: '👥', exact: false },
    { to: '/panel/negocio', label: 'Mi negocio', icon: '⚙️', exact: false },
    { to: '/panel/suscripcion', label: 'Suscripción', icon: '💳', exact: false },
  ];

  readonly mobileNav = [
    { to: '/panel', label: 'Hoy', icon: '🏠', exact: true },
    { to: '/panel/agenda', label: 'Agenda', icon: '📅', exact: false },
    { to: '/panel/servicios', label: 'Servicios', icon: '✂️', exact: false },
    { to: '/panel/horarios', label: 'Horarios', icon: '🕒', exact: false },
    { to: '/panel/negocio', label: 'Negocio', icon: '⚙️', exact: false },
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
