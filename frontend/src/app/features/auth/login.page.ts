import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { getApiErrorMessage } from '../../shared/utils/format.util';

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-4 py-12">
      <div class="mb-7 text-center">
        <div class="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0D1220] font-display text-sm font-bold text-cyan-300 ring-1 ring-cyan-400/40 shadow-[0_0_28px_-6px_rgba(34,211,238,0.65)]">
          AF
        </div>
        <h1 class="font-display text-2xl font-bold text-white">Iniciar sesión</h1>
        <p class="mt-1 text-sm text-slate-400">Accedé al panel de tu negocio</p>
      </div>

      <div class="af-glass space-y-5 rounded-2xl p-6 shadow-2xl shadow-black/40 sm:p-7">
        <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-4">
          <div class="space-y-1.5">
            <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">
              Correo electrónico
            </label>
            <input
              type="email"
              formControlName="email"
              placeholder="vos@tunegocio.com"
              class="af-input h-11 w-full rounded-xl px-3.5 text-sm"
            />
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">
              Contraseña
            </label>
            <input
              type="password"
              formControlName="password"
              placeholder="••••••••"
              class="af-input h-11 w-full rounded-xl px-3.5 text-sm"
            />
          </div>

          <button
            type="submit"
            [disabled]="form.invalid || submitting()"
            class="af-btn-primary h-11 w-full rounded-xl text-sm"
          >
            {{ submitting() ? 'Entrando...' : 'Entrar' }}
          </button>
        </form>

        <div class="relative">
          <div class="absolute inset-0 flex items-center">
            <div class="w-full border-t border-white/[0.08]"></div>
          </div>
          <div class="relative flex justify-center text-[11px] uppercase tracking-wider">
            <span class="bg-[#0D1220] px-2.5 text-slate-500">o probá al instante</span>
          </div>
        </div>

        <button
          type="button"
          [disabled]="demoLoading()"
          (click)="demoLogin()"
          class="af-btn-secondary h-11 w-full rounded-xl text-sm font-medium disabled:opacity-50"
        >
          {{ demoLoading() ? 'Ingresando...' : 'Entrar como Barbero Demo (1 clic)' }}
        </button>

        <p class="text-center text-sm text-slate-400">
          ¿Todavía no tenés cuenta?
          <a routerLink="/registro" class="font-semibold text-cyan-300 hover:text-cyan-200 hover:underline">
            Creá tu negocio gratis
          </a>
        </p>
      </div>
    </div>
  `,
})
export class LoginPage {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly submitting = signal(false);
  readonly demoLoading = signal(false);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  async submit(): Promise<void> {
    if (this.form.invalid) return;
    this.submitting.set(true);
    try {
      const { email, password } = this.form.getRawValue();
      const me = await this.auth.login(email, password);
      this.toast.success('¡Bienvenido de vuelta!');
      void this.router.navigate([me?.isSuperAdmin && !me.negocio ? '/superadmin' : '/panel']);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.submitting.set(false);
    }
  }

  async demoLogin(): Promise<void> {
    this.demoLoading.set(true);
    try {
      await this.auth.demoLogin('barbero');
      this.toast.success('Entraste a la cuenta Barbero Demo');
      void this.router.navigate(['/panel']);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.demoLoading.set(false);
    }
  }
}
