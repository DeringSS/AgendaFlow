import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { getApiErrorMessage } from '../../shared/utils/format.util';
import { DsafLogoComponent } from '../../shared/components/dsaf-logo.component';

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, DsafLogoComponent],
  template: `
    <div class="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-4 py-12">
      <div class="mb-7 text-center">
        <app-dsaf-logo size="lg" variant="light" class="mx-auto mb-4 inline-flex" />
        <h1 class="ts-title text-3xl text-[#1B1113]">Iniciar sesión</h1>
        <p class="mt-1.5 text-sm text-[#524245]">Accedé al panel de tu negocio</p>
      </div>

      <div class="af-card space-y-5 rounded-lg p-6 sm:p-7">
        <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-4">
          <div class="space-y-1.5">
            <label for="login-email" class="block text-sm font-medium text-[#1B1113]">
              Correo electrónico
            </label>
            <input
              id="login-email"
              type="email"
              autocomplete="email"
              formControlName="email"
              placeholder="vos@tunegocio.com"
              class="af-input h-11 w-full rounded-md px-3.5 text-sm"
            />
          </div>

          <div class="space-y-1.5">
            <label for="login-password" class="block text-sm font-medium text-[#1B1113]">
              Contraseña
            </label>
            <input
              id="login-password"
              type="password"
              autocomplete="current-password"
              formControlName="password"
              placeholder="••••••••"
              class="af-input h-11 w-full rounded-md px-3.5 text-sm"
            />
          </div>

          <button
            type="submit"
            [disabled]="form.invalid || submitting()"
            class="ts-button w-full"
          >
            {{ submitting() ? 'Entrando...' : 'Entrar' }}
          </button>
        </form>

        <p class="text-center text-sm text-[#524245]">
          ¿Todavía no tenés cuenta?
          <a
            routerLink="/registro"
            [queryParams]="redirectParam() ? { redirect: redirectParam() } : null"
            class="font-semibold text-[#8F0417] underline-offset-4 hover:underline"
          >
            Registrarse gratis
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
  private readonly route = inject(ActivatedRoute);

  readonly submitting = signal(false);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  redirectParam(): string | null {
    const target = this.route.snapshot.queryParamMap.get('redirect');
    if (target && target.startsWith('/') && !target.startsWith('//')) return target;
    return null;
  }

  async submit(): Promise<void> {
    if (this.form.invalid) return;
    this.submitting.set(true);
    try {
      const { email, password } = this.form.getRawValue();
      const me = await this.auth.login(email, password);
      this.toast.success('¡Bienvenido de vuelta!');
      const redirect = this.redirectParam();
      if (redirect) {
        void this.router.navigateByUrl(redirect);
      } else {
        void this.router.navigate([me?.isSuperAdmin && !me.negocio ? '/superadmin' : '/panel']);
      }
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.submitting.set(false);
    }
  }
}
