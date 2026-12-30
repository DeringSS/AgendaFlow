import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { PortalApiService } from '../../core/services/portal-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { InvitacionPublica } from '../../core/models/api.models';
import { DsafLogoComponent } from '../../shared/components/dsaf-logo.component';
import { formatFechaHoraLocal, getApiErrorMessage } from '../../shared/utils/format.util';

@Component({
  selector: 'app-invitacion-page',
  standalone: true,
  imports: [RouterLink, DsafLogoComponent],
  template: `
    <div class="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-4 py-12">
      <div class="mb-7 text-center">
        <app-dsaf-logo size="lg" variant="light" class="mx-auto mb-4 inline-flex" />
        <h1 class="ts-title text-3xl text-[#1B1113]">Invitación de equipo</h1>
        <p class="mt-1.5 text-sm text-[#524245]">Vinculá tu cuenta para ver y gestionar tu propia agenda</p>
      </div>

      @if (loading()) {
        <div class="af-card rounded-2xl p-8 text-center text-sm text-[#6E5B5F]">
          Verificando invitación...
        </div>
      } @else if (!invitacion()) {
        <div class="af-card space-y-4 rounded-2xl p-6 text-center">
          <p class="text-base font-bold text-[#8F0417]">Invitación no válida</p>
          <p class="text-sm text-[#524245]">
            No encontramos esta invitación o el enlace fue escrito de forma incompleta.
          </p>
          <a routerLink="/login" class="af-btn-secondary inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold">
            Ir al inicio de sesión
          </a>
        </div>
      } @else {
        @let inv = invitacion()!;
        <div class="af-card space-y-5 rounded-2xl p-6 sm:p-7">
          <div class="space-y-1 border-b border-[var(--af-border)] pb-4">
            <p class="text-xs font-semibold uppercase tracking-wider text-[#6E5B5F]">Negocio</p>
            <p class="text-lg font-bold text-[#1B1113]">{{ inv.negocio_nombre }}</p>
            <p class="text-sm text-[#524245]">
              Perfil asignado: <strong class="text-[#8F0417]">{{ inv.profesional_nombre }}</strong>
            </p>
            <p class="font-mono text-xs text-[#6E5B5F]">Invitación para {{ inv.email_enmascarado }}</p>
          </div>

          @if (inv.estado !== 'pendiente') {
            <div class="rounded-xl border border-[#F2D39C] bg-[#FEF6E7] p-4 text-sm text-[#92400E]">
              @if (inv.estado === 'aceptada') {
                <p class="font-bold text-[#78350F]">Esta invitación ya fue aceptada</p>
                <p class="mt-0.5 text-xs">Iniciá sesión para entrar a tu panel.</p>
              } @else if (inv.estado === 'expirada') {
                <p class="font-bold text-[#78350F]">Esta invitación expiró</p>
                <p class="mt-0.5 text-xs">Pedile al dueño del negocio que te envíe un nuevo enlace.</p>
              } @else {
                <p class="font-bold text-[#78350F]">Esta invitación fue revocada</p>
                <p class="mt-0.5 text-xs">Comunicate con el negocio si aún necesitás acceso.</p>
              }
            </div>
            <a routerLink="/login" class="af-btn-secondary inline-flex h-10 w-full items-center justify-center rounded-xl text-sm font-semibold">
              Ir al inicio de sesión
            </a>
          } @else {
            <p class="text-xs text-[#6E5B5F]">
              Válida hasta <span class="font-mono">{{ formatFechaHoraLocal(inv.expira_en) }}</span> —
              Tendrás acceso únicamente a tus citas, bloqueos personales y clientes.
            </p>

            @if (auth.isAuthenticated()) {
              <div class="space-y-3">
                <p class="rounded-xl border border-[var(--af-border)] bg-[#FAF7F6] px-3 py-2 text-xs text-[#524245]">
                  Sesión actual: <strong class="text-[#1B1113]">{{ auth.user()?.email }}</strong>
                </p>
                <button
                  type="button"
                  [disabled]="accepting()"
                  (click)="aceptar()"
                  class="af-btn-primary h-11 w-full rounded-xl text-sm font-semibold disabled:opacity-50"
                >
                  {{ accepting() ? 'Vinculando cuenta...' : 'Aceptar invitación y entrar a mi agenda' }}
                </button>
              </div>
            } @else {
              <div class="space-y-2.5">
                <a
                  routerLink="/login"
                  [queryParams]="{ redirect: '/invitacion/' + token() }"
                  class="af-btn-primary inline-flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold"
                >
                  Iniciar sesión para aceptar
                </a>
                <a
                  routerLink="/registro"
                  [queryParams]="{ redirect: '/invitacion/' + token() }"
                  class="af-btn-secondary inline-flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold"
                >
                  Crear cuenta nueva
                </a>
              </div>
            }
          }
        </div>
      }
    </div>
  `,
})
export class InvitacionPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly portalApi = inject(PortalApiService);
  private readonly panelApi = inject(PanelApiService);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly accepting = signal(false);
  readonly token = signal('');
  readonly invitacion = signal<InvitacionPublica | null>(null);
  readonly formatFechaHoraLocal = formatFechaHoraLocal;

  async ngOnInit(): Promise<void> {
    await this.auth.ensureInitialized();
    const token = this.route.snapshot.paramMap.get('token') ?? '';
    this.token.set(token);
    try {
      this.invitacion.set(await this.portalApi.obtenerInvitacionPorToken(token));
    } catch {
      this.invitacion.set(null);
    } finally {
      this.loading.set(false);
    }
  }

  async aceptar(): Promise<void> {
    const token = this.token();
    if (!token) return;
    this.accepting.set(true);
    try {
      await this.panelApi.aceptarInvitacion(token);
      await this.auth.loadMe();
      this.toast.success('¡Listo! Ya tenés acceso a tu agenda.');
      void this.router.navigate(['/panel']);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.accepting.set(false);
    }
  }
}
