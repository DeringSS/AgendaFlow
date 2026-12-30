import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/services/auth.service';
import { PanelApiService } from '../core/services/panel-api.service';
import { ToastService } from '../core/services/toast.service';
import { DsafLogoComponent } from '../shared/components/dsaf-logo.component';
import { AfIconComponent, type AfIconName } from '../shared/components/af-icon.component';
import { getApiErrorMessage } from '../shared/utils/format.util';

interface PanelNavItem {
  to: string;
  label: string;
  icon: AfIconName;
  exact: boolean;
  adminOnly?: boolean;
}

@Component({
  selector: 'app-panel-layout',
  standalone: true,
  imports: [FormsModule, RouterLink, RouterLinkActive, RouterOutlet, DsafLogoComponent, AfIconComponent],
  template: `
    <div class="min-h-screen text-[var(--af-ink)] md:flex">
      <!-- Sidebar Desktop -->
      <aside class="hidden w-64 shrink-0 flex-col border-r border-[var(--af-border)] bg-white shadow-[1px_0_12px_rgba(28,36,43,0.035)] md:flex">
        <div class="flex h-16 items-center gap-2.5 border-b border-[var(--af-border)] px-4">
          <app-dsaf-logo size="sm" variant="light" />
          <span class="h-6 w-px shrink-0 bg-[var(--af-border-strong)]" aria-hidden="true"></span>
          <div class="min-w-0">
            <p class="truncate text-sm font-bold text-[#1B1113]">
              {{ auth.negocio()?.nombre ?? 'AgendaFlow' }}
            </p>
            <p class="truncate font-mono text-[11px] text-[#64748B]">/{{ auth.negocio()?.slug }}</p>
          </div>
        </div>

        @if (auth.negocios().length > 1 || auth.rol() === 'owner') {
          <div class="space-y-2 border-b border-[var(--af-border)] bg-[#F7F8FA] px-3 py-2.5">
            @if (auth.negocios().length > 1) {
              <label for="sucursal-select" class="sr-only">Cambiar sucursal</label>
              <select
                id="sucursal-select"
                [ngModel]="auth.negocio()?.id ?? ''"
                (ngModelChange)="onSwitchSucursal($event)"
                class="af-input h-8 w-full rounded-lg px-2 text-xs font-semibold text-[#1C242B]"
              >
                @for (n of auth.negocios(); track n.id) {
                  <option [value]="n.id">{{ n.nombre }}</option>
                }
              </select>
            }
            @if (auth.rol() === 'owner') {
              <button
                type="button"
                (click)="openSucursalModal()"
                class="flex h-7 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#CBD5E1] bg-white text-[11px] font-semibold text-[#1C242B] transition-colors hover:bg-[#EEF2F5]"
              >
                <span>+ Nueva sucursal</span>
                @if (!auth.tieneFeature('multi_sucursal')) {
                  <span class="rounded bg-[#1C242B] px-1 py-0.5 text-[9px] font-bold uppercase text-white">Pro</span>
                }
              </button>
            }
          </div>
        }

        <nav aria-label="Navegación del panel" class="flex-1 space-y-1 p-3">
          @if (auth.esProfesional()) {
            <p class="mb-2 rounded-lg border border-[#CBD5E1] bg-[#EEF2F5] px-2.5 py-1.5 text-[11px] font-semibold text-[#1C242B]">
              Vista de profesional
            </p>
          }
          @for (item of desktopNav(); track item.to) {
            <a
              [routerLink]="item.to"
              routerLinkActive="bg-[#EEF2F5] text-[#1C242B] border-[#CBD5E1] font-semibold"
              [routerLinkActiveOptions]="{ exact: item.exact }"
              class="flex items-center gap-3 rounded-lg border border-transparent px-3 py-2 text-sm font-medium text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#1C242B]"
            >
              <app-icon [name]="item.icon" sizeClass="h-4 w-4 shrink-0" />
              <span>{{ item.label }}</span>
            </a>
          }
        </nav>

        <div class="space-y-2 border-t border-[var(--af-border)] p-3">
          @if (auth.negocio(); as neg) {
            <div class="flex gap-1.5">
              <button
                type="button"
                (click)="copyLink()"
                class="af-btn-secondary inline-flex h-9 flex-1 items-center justify-center rounded-lg px-3 text-xs font-semibold"
              >
                Copiar enlace
              </button>
              <a
                [href]="'/b/' + neg.slug"
                target="_blank"
                rel="noreferrer"
                class="af-btn-secondary inline-flex h-9 w-9 items-center justify-center rounded-lg text-sm"
                title="Abrir portal público"
                aria-label="Abrir portal público"
              >
                ↗
              </a>
            </div>
          }
          <button
            type="button"
            (click)="logout()"
            class="flex h-9 w-full items-center gap-2 rounded-lg px-3 text-sm font-medium text-[#524245] transition-colors hover:bg-[#FFE8EB] hover:text-[#8F0417]"
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      <!-- Main -->
      <div class="flex min-w-0 flex-1 flex-col">
        <header class="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[var(--af-border)] bg-white px-4 md:hidden">
          <p class="truncate text-sm font-bold text-[#1B1113]">
            {{ auth.negocio()?.nombre ?? 'AgendaFlow' }}
          </p>
          <div class="flex items-center gap-1.5">
            @if (auth.esAdmin()) {
              <a
                routerLink="/panel/suscripcion"
                class="rounded-lg border border-[#CBD5E1] bg-[#EEF2F5] px-2.5 py-1 text-xs font-semibold text-[#1C242B]"
              >
                Plan
              </a>
            } @else {
              <span class="rounded-lg border border-[#CBD5E1] bg-[#EEF2F5] px-2 py-1 text-[10px] font-semibold text-[#1C242B]">
                Profesional
              </span>
            }
            <button
              type="button"
              (click)="copyLink()"
              class="rounded-lg px-2 py-1 text-xs font-medium text-[#524245] hover:bg-[#F4EEED]"
            >
              Link
            </button>
            <button
              type="button"
              (click)="logout()"
              class="rounded-lg px-2 py-1 text-xs font-medium text-[#524245] hover:bg-[#FFE8EB] hover:text-[#8F0417]"
            >
              Salir
            </button>
          </div>
        </header>

        <main class="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 py-6 pb-24 md:px-8 md:pb-10">
          @if (!auth.negocioOperativo()) {
            <div class="flex flex-col gap-3 rounded-xl border border-[#F2D39C] bg-[#FEF6E7] p-4 text-[#92400E] sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p class="text-sm font-semibold text-[#78350F]">
                  Tu suscripción no está activa ({{ auth.suscripcion()?.estado ?? 'sin plan' }})
                </p>
                <p class="text-xs text-[#92400E]">
                  El panel está en modo solo lectura y las reservas públicas están pausadas. Tus datos siguen seguros.
                </p>
              </div>
              @if (auth.esAdmin()) {
                <a
                  routerLink="/panel/suscripcion"
                  class="inline-flex shrink-0 items-center justify-center rounded-lg bg-[#92400E] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#78350F]"
                >
                  Ver plan
                </a>
              }
            </div>
          } @else if (auth.enPeriodoGracia() && auth.esAdmin()) {
            <div class="flex flex-col gap-3 rounded-xl border border-[#FFA3AE] bg-[#FFE8EB] p-4 text-[#5B0A14] sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p class="text-sm font-bold text-[#5B0A14]">
                  Tu suscripción venció — periodo de gracia activo ({{ auth.horasGraciaRestantes() }}
                  {{ auth.horasGraciaRestantes() === 1 ? 'hora restante' : 'horas restantes' }})
                </p>
                <p class="text-xs text-[#8F0417]">
                  Tus clientes aún pueden reservar. Renová ahora para evitar que tu portal público se pause.
                </p>
              </div>
              <a
                routerLink="/panel/suscripcion"
                class="af-btn-primary inline-flex shrink-0 items-center justify-center rounded-lg px-3.5 py-1.5 text-xs font-semibold"
              >
                Renovar ahora
              </a>
            </div>
          } @else if (auth.porVencer() && auth.esAdmin()) {
            <div class="flex flex-col gap-3 rounded-xl border border-[#F2D39C] bg-[#FEF6E7] p-3.5 text-[#92400E] sm:flex-row sm:items-center sm:justify-between">
              <p class="text-xs font-medium">
                Tu plan vence en <strong class="font-mono text-[#78350F]">{{ auth.diasRestantes() }}</strong>
                {{ auth.diasRestantes() === 1 ? 'día' : 'días' }}. Si renovás hoy, los días restantes se acumulan automáticamente.
              </p>
              <a
                routerLink="/panel/suscripcion"
                class="inline-flex shrink-0 items-center justify-center rounded-lg bg-[#92400E] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#78350F]"
              >
                Renovar plan
              </a>
            </div>
          }
          <router-outlet />
        </main>
      </div>

      <!-- Bottom Nav Mobile -->
      <nav
        aria-label="Navegación móvil del panel"
        class="fixed inset-x-0 bottom-0 z-20 grid border-t border-[var(--af-border)] bg-white md:hidden"
        [class]="mobileNav().length === 4 ? 'grid-cols-4' : 'grid-cols-5'"
      >
        @for (item of mobileNav(); track item.to) {
          <a
            [routerLink]="item.to"
            routerLinkActive="text-[#1C242B] font-semibold"
            [routerLinkActiveOptions]="{ exact: item.exact }"
            class="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-[#64748B]"
          >
            <app-icon [name]="item.icon" sizeClass="h-5 w-5" />
            <span>{{ item.label }}</span>
          </a>
        }
      </nav>

      @if (sucursalModalOpen()) {
        <div
          role="dialog"
          aria-modal="true"
          class="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1113]/50 p-4"
        >
          <form
            (ngSubmit)="crearSucursal()"
            class="w-full max-w-md space-y-4 rounded-2xl border border-[var(--af-border)] bg-white p-6 shadow-xl"
          >
            <div>
              <h2 class="text-lg font-bold text-[#1B1113]">Nueva sucursal</h2>
              <p class="mt-0.5 text-xs text-[#524245]">
                Creá otro local con su propio enlace público, equipo y 14 días de prueba.
              </p>
            </div>
            <div class="space-y-1.5">
              <label for="suc-nombre" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Nombre de la sucursal</label>
              <input
                id="suc-nombre"
                type="text"
                name="sucNombre"
                required
                [(ngModel)]="sucNombre"
                (ngModelChange)="onSucNombreChange($event)"
                placeholder="Ej. Barbería El Patrón Lindora"
                class="af-input h-10 w-full rounded-xl px-3 text-sm"
              />
            </div>
            <div class="space-y-1.5">
              <label for="suc-slug" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Enlace público (/b/...)</label>
              <input
                id="suc-slug"
                type="text"
                name="sucSlug"
                required
                [(ngModel)]="sucSlug"
                placeholder="el-patron-lindora"
                class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
              />
            </div>
            <div class="space-y-1.5">
              <label for="suc-wa" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">WhatsApp (opcional)</label>
              <input
                id="suc-wa"
                type="tel"
                name="sucWhatsapp"
                [(ngModel)]="sucWhatsapp"
                placeholder="+50688881111"
                class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
              />
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button
                type="button"
                (click)="sucursalModalOpen.set(false)"
                class="af-btn-secondary h-10 rounded-xl px-4 text-sm font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                [disabled]="creandoSucursal()"
                class="af-btn-primary h-10 rounded-xl px-4 text-sm disabled:opacity-50"
              >
                {{ creandoSucursal() ? 'Creando...' : 'Crear sucursal' }}
              </button>
            </div>
          </form>
        </div>
      }
    </div>
  `,
})
export class PanelLayoutComponent {
  readonly auth = inject(AuthService);
  private readonly panelApi = inject(PanelApiService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly sucursalModalOpen = signal(false);
  readonly creandoSucursal = signal(false);
  sucNombre = '';
  sucSlug = '';
  sucWhatsapp = '';

  private readonly allDesktopNav: PanelNavItem[] = [
    { to: '/panel', label: 'Hoy', icon: 'home', exact: true },
    { to: '/panel/agenda', label: 'Agenda', icon: 'calendar', exact: false },
    { to: '/panel/servicios', label: 'Servicios', icon: 'scissors', exact: false, adminOnly: true },
    { to: '/panel/profesionales', label: 'Profesionales', icon: 'user', exact: false, adminOnly: true },
    { to: '/panel/horarios', label: 'Horarios', icon: 'clock', exact: false },
    { to: '/panel/clientes', label: 'Clientes', icon: 'users', exact: false },
    { to: '/panel/automatizaciones', label: 'Automatizaciones', icon: 'bell', exact: false, adminOnly: true },
    { to: '/panel/reportes', label: 'Reportes', icon: 'chart', exact: false, adminOnly: true },
    { to: '/panel/negocio', label: 'Mi negocio', icon: 'settings', exact: false, adminOnly: true },
    { to: '/panel/suscripcion', label: 'Suscripción', icon: 'card', exact: false, adminOnly: true },
  ];

  private readonly allMobileNav: PanelNavItem[] = [
    { to: '/panel', label: 'Hoy', icon: 'home', exact: true },
    { to: '/panel/agenda', label: 'Agenda', icon: 'calendar', exact: false },
    { to: '/panel/servicios', label: 'Servicios', icon: 'scissors', exact: false, adminOnly: true },
    { to: '/panel/horarios', label: 'Horarios', icon: 'clock', exact: false },
    { to: '/panel/clientes', label: 'Clientes', icon: 'users', exact: false },
    { to: '/panel/negocio', label: 'Negocio', icon: 'settings', exact: false, adminOnly: true },
  ];

  readonly desktopNav = computed(() =>
    this.auth.esAdmin()
      ? this.allDesktopNav
      : this.allDesktopNav.filter((item) => !item.adminOnly),
  );

  readonly mobileNav = computed(() =>
    this.auth.esAdmin()
      ? this.allMobileNav.filter((item) => item.to !== '/panel/clientes')
      : this.allMobileNav.filter((item) => !item.adminOnly),
  );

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

  async onSwitchSucursal(negocioId: string): Promise<void> {
    if (!negocioId || negocioId === this.auth.negocio()?.id) return;
    await this.auth.switchNegocio(negocioId);
    this.toast.success(`Cambiaste a ${this.auth.negocio()?.nombre ?? 'sucursal'}`);
    const currentUrl = this.router.url;
    await this.router.navigateByUrl('/', { skipLocationChange: true });
    await this.router.navigateByUrl(currentUrl.startsWith('/panel') ? currentUrl : '/panel');
  }

  openSucursalModal(): void {
    if (!this.auth.tieneFeature('multi_sucursal')) {
      this.toast.show('Multi-sucursal está incluido en el plan Estudio Pro.', 'info');
      void this.router.navigate(['/panel/suscripcion']);
      return;
    }
    this.sucNombre = '';
    this.sucSlug = '';
    this.sucWhatsapp = '';
    this.sucursalModalOpen.set(true);
  }

  onSucNombreChange(val: string): void {
    if (!this.sucSlug) {
      this.sucSlug = val
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 50);
    }
  }

  async crearSucursal(): Promise<void> {
    const nombre = this.sucNombre.trim();
    const slug = this.sucSlug.trim().toLowerCase();
    if (nombre.length < 2 || slug.length < 3) {
      this.toast.error('Completá el nombre y el enlace de la sucursal.');
      return;
    }
    this.creandoSucursal.set(true);
    try {
      const check = await this.panelApi.verificarSlug(slug);
      if (!check.disponible) {
        this.toast.error('Ese enlace ya está en uso o no es válido.');
        return;
      }
      const res = await this.panelApi.crearSucursal({
        nombre,
        slug,
        whatsapp: this.sucWhatsapp.trim() || undefined,
      });
      this.sucursalModalOpen.set(false);
      await this.auth.switchNegocio(res.negocioId);
      this.toast.success(`Sucursal "${nombre}" creada`);
      void this.router.navigate(['/panel']);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.creandoSucursal.set(false);
    }
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
