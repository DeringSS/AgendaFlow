import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { getApiErrorMessage } from '../../shared/utils/format.util';

@Component({
  selector: 'app-demo-page',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="mx-auto max-w-5xl px-4 py-14 sm:px-6">
      <div class="mb-12 text-center">
        <div class="mx-auto mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-400/25 bg-cyan-400/[0.08] px-3.5 py-1 text-xs font-medium text-cyan-200">
          <span class="h-1.5 w-1.5 rounded-full bg-cyan-400"></span>
          Acceso Demo en 1 clic
        </div>
        <h1 class="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Probá AgendaFlow sin registrarte
        </h1>
        <p class="mt-2.5 text-sm text-slate-400 sm:text-base">
          Explorá los tres roles de la plataforma usando los datos de ejemplo de
          <strong class="text-white">Barbería El Patrón</strong>.
        </p>
      </div>

      <div class="grid gap-5 md:grid-cols-3">
        <!-- Barbero / Admin -->
        <div class="af-glass af-glass-hover flex flex-col justify-between gap-6 rounded-2xl p-6">
          <div>
            <div class="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-300 ring-1 ring-cyan-400/25">
              <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
              </svg>
            </div>
            <h2 class="font-display text-lg font-semibold text-white">Barbero / Admin</h2>
            <p class="mt-1.5 text-sm leading-relaxed text-slate-400">
              Agenda del día en vivo, servicios, barberos, horarios y pagos de suscripción con tarjeta, SINPE y transferencia.
            </p>
          </div>
          <button
            type="button"
            [disabled]="loadingRole() !== null"
            (click)="enterDemo('barbero')"
            class="af-btn-primary h-11 w-full rounded-xl text-sm"
          >
            {{ loadingRole() === 'barbero' ? 'Entrando...' : 'Entrar como Barbero Demo' }}
          </button>
        </div>

        <!-- Cliente Final -->
        <div class="af-glass af-glass-hover flex flex-col justify-between gap-6 rounded-2xl p-6">
          <div>
            <div class="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-400/10 text-indigo-300 ring-1 ring-indigo-400/25">
              <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                <path stroke-linecap="round" stroke-linejoin="round" d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244" />
              </svg>
            </div>
            <h2 class="font-display text-lg font-semibold text-white">Cliente Final</h2>
            <p class="mt-1.5 text-sm leading-relaxed text-slate-400">
              Portal público aislado de Barbería El Patrón. Reservá en segundos sin login ni descargas.
            </p>
          </div>
          <a
            routerLink="/b/barberia-el-patron"
            class="inline-flex h-11 w-full items-center justify-center rounded-xl bg-indigo-500/90 text-sm font-semibold text-white transition hover:bg-indigo-400"
          >
            Abrir portal de reservas
          </a>
        </div>

        <!-- Super-Admin -->
        <div class="af-glass af-glass-hover flex flex-col justify-between gap-6 rounded-2xl p-6">
          <div>
            <div class="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300 ring-1 ring-emerald-400/25">
              <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
              </svg>
            </div>
            <h2 class="font-display text-lg font-semibold text-white">Super-Admin</h2>
            <p class="mt-1.5 text-sm leading-relaxed text-slate-400">
              Gestión global de cuentas, estados de suscripción, historial y auditoría inmutable.
            </p>
          </div>
          <button
            type="button"
            [disabled]="loadingRole() !== null"
            (click)="enterDemo('superadmin')"
            class="af-btn-secondary h-11 w-full rounded-xl text-sm font-medium disabled:opacity-50"
          >
            {{ loadingRole() === 'superadmin' ? 'Entrando...' : 'Entrar como Super-Admin' }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class DemoPage {
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly loadingRole = signal<'barbero' | 'superadmin' | null>(null);

  async enterDemo(role: 'barbero' | 'superadmin'): Promise<void> {
    this.loadingRole.set(role);
    try {
      await this.auth.demoLogin(role);
      this.toast.success(
        role === 'barbero' ? 'Sesión iniciada como Barbero Demo' : 'Sesión iniciada como Super-Admin',
      );
      void this.router.navigate([role === 'barbero' ? '/panel' : '/superadmin']);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.loadingRole.set(null);
    }
  }
}
