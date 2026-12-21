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
      <div class="mb-7 text-center">
        <div class="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0D1220] font-display text-sm font-bold text-cyan-300 ring-1 ring-cyan-400/40 shadow-[0_0_28px_-6px_rgba(34,211,238,0.65)]">
          AF
        </div>
        <h1 class="font-display text-2xl font-bold text-white">Creá tu cuenta</h1>
        <p class="mt-1 text-sm text-slate-400">14 días de prueba gratis, sin tarjeta</p>
      </div>

      <div class="af-glass space-y-5 rounded-2xl p-6 shadow-2xl shadow-black/40 sm:p-7">
        <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-4">
          <div class="space-y-1.5">
            <label class="block text-xs font-medium uppercase tracking-wider text-slate-400">
              Tu nombre completo
            </label>
            <input
              type="text"
              formControlName="nombreCompleto"
              placeholder="Ej. Carlos Méndez"
              class="af-input h-11 w-full rounded-xl px-3.5 text-sm"
            />
          </div>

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
              placeholder="Mínimo 8 caracteres"
              class="af-input h-11 w-full rounded-xl px-3.5 text-sm"
            />
          </div>

          <button
            type="submit"
            [disabled]="form.invalid || submitting()"
            class="af-btn-primary h-11 w-full rounded-xl text-sm"
          >
            {{ submitting() ? 'Creando cuenta...' : 'Crear cuenta y continuar' }}
          </button>
        </form>

        <p class="text-center text-sm text-slate-400">
          ¿Ya tenés cuenta?
          <a routerLink="/login" class="font-semibold text-cyan-300 hover:text-cyan-200 hover:underline">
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
