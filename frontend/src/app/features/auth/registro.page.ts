import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { getApiErrorMessage } from '../../shared/utils/format.util';

@Component({
  selector: 'app-registro-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-4 py-12">
      <div class="mb-6 text-center">
        <div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-sm font-bold text-white">
          AF
        </div>
        <h1 class="text-2xl font-bold text-slate-900">Creá tu cuenta</h1>
        <p class="mt-1 text-sm text-slate-600">14 días de prueba gratis, sin tarjeta</p>
      </div>

      <div class="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-4">
          <div class="space-y-1.5">
            <label class="block text-sm font-medium text-slate-700">Tu nombre completo</label>
            <input
              type="text"
              formControlName="nombreCompleto"
              placeholder="Ej. Carlos Méndez"
              class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
            />
          </div>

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
              placeholder="Mínimo 8 caracteres"
              class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
            />
          </div>

          <button
            type="submit"
            [disabled]="form.invalid || submitting()"
            class="h-10 w-full rounded-lg bg-slate-900 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {{ submitting() ? 'Creando cuenta...' : 'Crear cuenta y continuar' }}
          </button>
        </form>

        <p class="text-center text-sm text-slate-600">
          ¿Ya tenés cuenta?
          <a routerLink="/login" class="font-semibold text-slate-900 hover:underline">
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

  readonly submitting = signal(false);

  readonly form = this.fb.nonNullable.group({
    nombreCompleto: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  async submit(): Promise<void> {
    if (this.form.invalid) return;
    this.submitting.set(true);
    try {
      const { nombreCompleto, email, password } = this.form.getRawValue();
      const res = await this.auth.register(nombreCompleto, email, password);
      if (res.requiresEmailConfirmation) {
        this.toast.success('Revisá tu correo para confirmar tu cuenta.');
        void this.router.navigate(['/login']);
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
