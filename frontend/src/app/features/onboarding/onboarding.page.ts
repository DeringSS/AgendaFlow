import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import { getApiErrorMessage, normalizarWhatsappCR, slugify } from '../../shared/utils/format.util';

type SlugStatus = 'idle' | 'checking' | 'available' | 'unavailable';

@Component({
  selector: 'app-onboarding-page',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div class="min-h-screen bg-slate-50 px-4 py-10">
      <div class="mx-auto max-w-xl">
        <div class="mb-6 flex items-center justify-between">
          <div class="flex items-center gap-2 font-bold text-slate-900">
            <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
              AF
            </span>
            <span>AgendaFlow</span>
          </div>
          <button
            type="button"
            (click)="logout()"
            class="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-200/70"
          >
            Cerrar sesión
          </button>
        </div>

        <div class="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div class="mb-6">
            <span class="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
              14 días gratis
            </span>
            <h1 class="mt-3 text-2xl font-bold tracking-tight text-slate-900">Configurá tu negocio</h1>
            <p class="mt-1 text-sm text-slate-600">
              En un minuto tendrás tu enlace exclusivo para recibir citas en línea.
            </p>
          </div>

          <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-5">
            <div class="space-y-1.5">
              <label class="block text-sm font-medium text-slate-700">Nombre del negocio</label>
              <input
                type="text"
                formControlName="nombre"
                placeholder="Ej. Barbería El Patrón"
                class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
              />
              @if (form.controls.nombre.touched && form.controls.nombre.invalid) {
                <p class="text-xs font-medium text-rose-600">Ingresá entre 2 y 80 caracteres.</p>
              }
            </div>

            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <label class="block text-sm font-medium text-slate-700">Enlace público (slug)</label>
                @switch (slugStatus()) {
                  @case ('checking') {
                    <span class="text-xs text-slate-500">Verificando...</span>
                  }
                  @case ('available') {
                    <span class="text-xs font-semibold text-emerald-700">✓ Disponible</span>
                  }
                  @case ('unavailable') {
                    <span class="text-xs font-semibold text-rose-600">{{ slugError() }}</span>
                  }
                }
              </div>

              <div class="flex overflow-hidden rounded-lg border border-slate-300 focus-within:border-slate-900 focus-within:ring-2 focus-within:ring-slate-200">
                <span class="flex items-center border-r border-slate-200 bg-slate-50 px-3 text-xs text-slate-500 sm:text-sm">
                  /b/
                </span>
                <input
                  type="text"
                  formControlName="slug"
                  (input)="onSlugManualInput()"
                  placeholder="barberia-el-patron"
                  class="h-10 w-full px-3 text-sm focus:outline-none"
                />
              </div>

              <p class="text-xs text-slate-500">
                Vista previa:
                <span class="font-medium text-slate-700">{{ origin }}/b/{{ form.controls.slug.value || 'tu-negocio' }}</span>
              </p>
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div class="space-y-1.5">
                <label class="block text-sm font-medium text-slate-700">WhatsApp (opcional)</label>
                <input
                  type="tel"
                  formControlName="whatsapp"
                  placeholder="8888-1111"
                  class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
                />
                <p class="text-xs text-slate-500">8 dígitos locales o formato +506...</p>
              </div>

              <div class="space-y-1.5">
                <label class="block text-sm font-medium text-slate-700">Tu nombre profesional</label>
                <input
                  type="text"
                  formControlName="nombreProfesional"
                  placeholder="Ej. Carlos Méndez"
                  class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
                />
                <p class="text-xs text-slate-500">Opcional: se usa tu perfil si lo dejás vacío.</p>
              </div>
            </div>

            <button
              type="submit"
              [disabled]="form.invalid || slugStatus() === 'unavailable' || slugStatus() === 'checking' || submitting()"
              class="h-11 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {{ submitting() ? 'Creando negocio...' : 'Crear mi negocio y empezar' }}
            </button>
          </form>
        </div>
      </div>
    </div>
  `,
})
export class OnboardingPage implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PanelApiService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly origin = window.location.origin;
  readonly submitting = signal(false);
  readonly slugStatus = signal<SlugStatus>('idle');
  readonly slugError = signal('No disponible');

  private slugTouchedManually = false;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    slug: [
      '',
      [
        Validators.required,
        Validators.minLength(3),
        Validators.maxLength(50),
        Validators.pattern(/^[a-z0-9]+(-[a-z0-9]+)*$/),
      ],
    ],
    whatsapp: [''],
    nombreProfesional: [''],
  });

  ngOnInit(): void {
    if (this.auth.negocio()) {
      void this.router.navigate(['/panel']);
      return;
    }

    const metaName = this.auth.user()?.userMetadata?.['nombre_completo'];
    if (typeof metaName === 'string' && metaName.trim()) {
      this.form.controls.nombreProfesional.setValue(metaName.trim());
    }

    this.form.controls.nombre.valueChanges.subscribe((value) => {
      if (!this.slugTouchedManually) {
        const nextSlug = slugify(value);
        this.form.controls.slug.setValue(nextSlug, { emitEvent: true });
      }
    });

    this.form.controls.slug.valueChanges.subscribe((value) => {
      this.scheduleSlugCheck(value);
    });
  }

  ngOnDestroy(): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
  }

  onSlugManualInput(): void {
    this.slugTouchedManually = true;
    const normalized = slugify(this.form.controls.slug.value);
    if (normalized !== this.form.controls.slug.value) {
      this.form.controls.slug.setValue(normalized, { emitEvent: false });
      this.scheduleSlugCheck(normalized);
    }
  }

  private scheduleSlugCheck(slug: string): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);

    const trimmed = slug.trim().toLowerCase();
    if (!trimmed) {
      this.slugStatus.set('idle');
      return;
    }

    if (trimmed.length < 3 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(trimmed)) {
      this.slugStatus.set('unavailable');
      this.slugError.set('Solo minúsculas, números y guiones (mín. 3)');
      return;
    }

    this.slugStatus.set('checking');
    this.debounceTimer = setTimeout(async () => {
      try {
        const res = await this.api.verificarSlug(trimmed);
        if (this.form.controls.slug.value !== trimmed) return;
        if (res.disponible) {
          this.slugStatus.set('available');
        } else {
          this.slugStatus.set('unavailable');
          const motivos: Record<string, string> = {
            EN_USO: 'Ese enlace ya está en uso',
            RESERVADO: 'Palabra reservada por el sistema',
            FORMATO_INVALIDO: 'Formato inválido',
          };
          this.slugError.set(motivos[res.motivo ?? ''] ?? 'No disponible');
        }
      } catch {
        this.slugStatus.set('idle');
      }
    }, 400);
  }

  async submit(): Promise<void> {
    if (this.form.invalid || this.slugStatus() === 'unavailable') return;
    this.submitting.set(true);
    try {
      const raw = this.form.getRawValue();
      const whatsapp = normalizarWhatsappCR(raw.whatsapp) ?? undefined;
      const nombreProfesional = raw.nombreProfesional.trim() || undefined;

      await this.api.registrarNegocio({
        nombre: raw.nombre.trim(),
        slug: raw.slug.trim().toLowerCase(),
        whatsapp,
        nombreProfesional,
      });

      await this.auth.loadMe();
      this.toast.success('¡Negocio creado con 14 días de prueba!');
      void this.router.navigate(['/panel/servicios']);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.submitting.set(false);
    }
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
