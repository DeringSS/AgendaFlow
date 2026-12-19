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
      <div class="mb-6 text-center">
        <div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-sm font-bold text-white">
          AF
        </div>
        <h1 class="text-2xl font-bold text-slate-900">Iniciar sesión</h1>
        <p class="mt-1 text-sm text-slate-600">Accedé al panel de tu negocio</p>
      </div>

      <div class="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-4">
          <div class="space-y-1.5">
            <label class="block text-sm font-medium text-slate-700">Correo electrónico</label>
            <input
              type="email"
              formControlName="email"
              placeholder="vos@tunegocio.com"
              class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
            />
          </div>

          <div class="space-y-1.5">
            <label class="block text-sm font-medium text-slate-700">Contraseña</label>
            <input
              type="password"
              formControlName="password"
              placeholder="••••••••"
              class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
            />
          </div>

          <button
            type="submit"
            [disabled]="form.invalid || submitting()"
            class="h-10 w-full rounded-lg bg-slate-900 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {{ submitting() ? 'Entrando...' : 'Entrar' }}
          </button>
        </form>

        <div class="relative">
          <div class="absolute inset-0 flex items-center">
            <div class="w-full border-t border-slate-200"></div>
          </div>
          <div class="relative flex justify-center text-xs uppercase">
            <span class="bg-white px-2 text-slate-500">o probá al instante</span>
          </div>
        </div>

        <button
          type="button"
          [disabled]="demoLoading()"
          (click)="demoLogin()"
          class="h-10 w-full rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
        >
          {{ demoLoading() ? 'Ingresando...' : 'Entrar como Barbero Demo (1 clic)' }}
        </button>

        <p class="text-center text-sm text-slate-600">
          ¿Todavía no tenés cuenta?
          <a routerLink="/registro" class="font-semibold text-slate-900 hover:underline">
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
