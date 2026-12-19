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
    <div class="mx-auto max-w-4xl px-4 py-12">
      <div class="mb-10 text-center">
        <div class="mx-auto mb-3 inline-flex items-center rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
          Acceso Demo en 1 clic
        </div>
        <h1 class="text-3xl font-bold tracking-tight text-slate-900">Probá AgendaFlow sin registrarte</h1>
        <p class="mt-2 text-slate-600">
          Explorá los tres roles de la plataforma usando los datos de ejemplo de
          <strong class="text-slate-900">Barbería El Patrón</strong>.
        </p>
      </div>

      <div class="grid gap-5 md:grid-cols-3">
        <div class="flex flex-col justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div>
            <div class="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-lg text-white">
              ✂️
            </div>
            <h2 class="text-lg font-semibold text-slate-900">Barbero / Admin</h2>
            <p class="mt-1 text-sm text-slate-600">
              Agenda del día en vivo, servicios, barberos, horarios y enlace compartible.
            </p>
          </div>
          <button
            type="button"
            [disabled]="loadingRole() !== null"
            (click)="enterDemo('barbero')"
            class="h-10 w-full rounded-lg bg-slate-900 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {{ loadingRole() === 'barbero' ? 'Entrando...' : 'Entrar como Barbero Demo' }}
          </button>
        </div>

        <div class="flex flex-col justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div>
            <div class="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-sky-600 text-lg text-white">
              🔗
            </div>
            <h2 class="text-lg font-semibold text-slate-900">Cliente Final</h2>
            <p class="mt-1 text-sm text-slate-600">
              Portal público aislado de Barbería El Patrón. Sin login ni descargas.
            </p>
          </div>
          <a
            routerLink="/b/barberia-el-patron"
            class="inline-flex h-10 w-full items-center justify-center rounded-lg bg-sky-600 text-sm font-medium text-white hover:bg-sky-700"
          >
            Abrir portal de reservas
          </a>
        </div>

        <div class="flex flex-col justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div>
            <div class="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-lg text-white">
              🛡️
            </div>
            <h2 class="text-lg font-semibold text-slate-900">Super-Admin</h2>
            <p class="mt-1 text-sm text-slate-600">
              Gestión global de negocios, planes, pagos manuales SINPE y suscripciones.
            </p>
          </div>
          <button
            type="button"
            [disabled]="loadingRole() !== null"
            (click)="enterDemo('superadmin')"
            class="h-10 w-full rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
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
