import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { getApiErrorMessage } from '../../shared/utils/format.util';
import { DsafLogoComponent } from '../../shared/components/dsaf-logo.component';

@Component({
  selector: 'app-registro-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, DsafLogoComponent],
  template: `
    <div class="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-4 py-12">
      <div class="mb-7 text-center">
        <app-dsaf-logo size="lg" variant="light" class="mx-auto mb-4 inline-flex" />
        <h1 class="ts-title text-3xl text-[#1B1113]">Creá tu cuenta</h1>
        <p class="mt-1.5 text-sm text-[#524245]">14 días de prueba gratis, sin tarjeta</p>
      </div>

      <div class="af-card space-y-5 rounded-lg p-6 sm:p-7">
        <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-4">
          <div class="space-y-1.5">
            <label for="registro-nombre" class="block text-sm font-medium text-[#1B1113]">
              Tu nombre completo
            </label>
            <input
              id="registro-nombre"
              type="text"
              autocomplete="name"
              formControlName="nombreCompleto"
              placeholder="Ej. Carlos Méndez"
              class="af-input h-11 w-full rounded-md px-3.5 text-sm"
            />
          </div>

          <div class="space-y-1.5">
            <label for="registro-email" class="block text-sm font-medium text-[#1B1113]">
              Correo electrónico
            </label>
            <input
              id="registro-email"
              type="email"
              autocomplete="email"
              formControlName="email"
              placeholder="vos@tunegocio.com"
              class="af-input h-11 w-full rounded-md px-3.5 text-sm"
            />
          </div>

          <div class="space-y-1.5">
            <label for="registro-password" class="block text-sm font-medium text-[#1B1113]">
              Contraseña
            </label>
            <input
              id="registro-password"
              type="password"
              autocomplete="new-password"
              formControlName="password"
              placeholder="Mínimo 8 caracteres"
              class="af-input h-11 w-full rounded-md px-3.5 text-sm"
            />
          </div>

          <button
            type="submit"
            [disabled]="form.invalid || submitting()"
            class="ts-button w-full"
          >
            {{ submitting() ? 'Creando cuenta...' : 'Crear cuenta y continuar' }}
          </button>
        </form>

        <p class="text-center text-sm text-[#524245]">
          ¿Ya tenés cuenta?
          <a
            routerLink="/login"
            [queryParams]="redirectParam() ? { redirect: redirectParam() } : null"
            class="font-semibold text-[#8F0417] underline-offset-4 hover:underline"
          >
            Iniciá sesión
          </a>
        </p>
      </div>
    </div>
  `,
})
export class RegistroPage {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly submitting = signal(false);

  readonly form = this.fb.nonNullable.group({
    nombreCompleto: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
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
      const { nombreCompleto, email, password } = this.form.getRawValue();
      const res = await this.auth.register(nombreCompleto, email, password);
      const redirect = this.redirectParam();
      if (res.requiresEmailConfirmation) {
        this.toast.success('Revisá tu correo para confirmar tu cuenta.');
        void this.router.navigate(['/login'], {
          queryParams: redirect ? { redirect } : undefined,
        });
      } else if (redirect) {
        this.toast.success('¡Cuenta creada! Confirmá tu invitación.');
        void this.router.navigateByUrl(redirect);
      } else {
        this.toast.success('¡Cuenta creada! Configuremos tu negocio.');
        void this.router.navigate(['/onboarding']);
      }
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.submitting.set(false);
    }
  }
}
