import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import { getApiErrorMessage, normalizarWhatsappCR, slugify } from '../../shared/utils/format.util';
import { DsafLogoComponent } from '../../shared/components/dsaf-logo.component';

type SlugStatus = 'idle' | 'checking' | 'available' | 'unavailable';

@Component({
  selector: 'app-onboarding-page',
  standalone: true,
  imports: [ReactiveFormsModule, DsafLogoComponent],
  template: `
    <div class="min-h-screen bg-[var(--af-bg)] px-4 py-10 text-[var(--af-ink)]">
      <div class="mx-auto max-w-xl">
        <div class="mb-7 flex items-center justify-between">
          <div class="flex items-center gap-3 font-bold text-[#1B1113]">
            <app-dsaf-logo size="md" variant="light" />
            <span class="hidden h-5 w-px bg-[var(--af-border-strong)] sm:inline-block" aria-hidden="true"></span>
            <span class="hidden sm:inline">Agenda<span class="text-[#E11D3A]">Flow</span></span>
          </div>
          <button
            type="button"
            (click)="logout()"
            class="af-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold"
          >
            Cerrar sesión
          </button>
        </div>

        <div class="af-card rounded-2xl p-6 sm:p-8">
          <div class="mb-6">
            <span class="inline-flex items-center gap-1.5 rounded-full border border-[#B6DFD0] bg-[#EAF6F1] px-2.5 py-0.5 text-xs font-semibold text-[#0F6B4B]">
              <span class="h-1.5 w-1.5 rounded-full bg-[#0F6B4B]" aria-hidden="true"></span>
              14 días gratis
            </span>
            <h1 class="font-editorial mt-3 text-3xl font-bold text-[#1B1113]">
              Configurá tu negocio
            </h1>
            <p class="mt-1 text-sm text-[#524245]">
              En un minuto tendrás tu enlace exclusivo para recibir citas en línea.
            </p>
          </div>

          <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-5">
            <div class="space-y-1.5">
              <label for="onb-nombre" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">
                Nombre del negocio
              </label>
              <input
                id="onb-nombre"
                type="text"
                formControlName="nombre"
                placeholder="Ej. Barbería El Patrón"
                class="af-input h-11 w-full rounded-xl px-3.5 text-sm"
              />
              @if (form.controls.nombre.touched && form.controls.nombre.invalid) {
                <p class="text-xs font-medium text-[#8F0417]">Ingresá entre 2 y 80 caracteres.</p>
              }
            </div>

            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <label for="onb-slug" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">
                  Enlace público (slug)
                </label>
                @switch (slugStatus()) {
                  @case ('checking') {
                    <span class="text-xs font-medium text-[#8F0417]">Verificando...</span>
                  }
                  @case ('available') {
                    <span class="text-xs font-semibold text-[#0F6B4B]">✓ Disponible</span>
                  }
                  @case ('unavailable') {
                    <span class="text-xs font-semibold text-[#8F0417]">{{ slugError() }}</span>
                  }
                }
              </div>

              <div class="flex overflow-hidden rounded-xl border border-[var(--af-border-strong)] bg-white focus-within:border-[#E11D3A] focus-within:ring-2 focus-within:ring-[#E11D3A]/20">
                <span class="flex items-center border-r border-[var(--af-border)] bg-[#F4EEED] px-3 font-mono text-xs text-[#524245] sm:text-sm">
                  /b/
                </span>
                <input
                  id="onb-slug"
                  type="text"
                  formControlName="slug"
                  (input)="onSlugManualInput()"
                  placeholder="barberia-el-patron"
                  class="h-11 w-full bg-transparent px-3 font-mono text-sm text-[#1B1113] placeholder:text-[#6E5B5F] focus:outline-none"
                />
              </div>

              <p class="text-xs text-[#6E5B5F]">
                Vista previa:
                <span class="font-mono text-[#8F0417]">{{ origin }}/b/{{ form.controls.slug.value || 'tu-negocio' }}</span>
              </p>
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div class="space-y-1.5">
                <label for="onb-whatsapp" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">
                  WhatsApp (opcional)
                </label>
                <input
                  id="onb-whatsapp"
                  type="tel"
                  autocomplete="tel"
                  formControlName="whatsapp"
                  placeholder="8888-1111"
                  class="af-input h-11 w-full rounded-xl px-3.5 text-sm"
                />
                <p class="text-xs text-[#6E5B5F]">8 dígitos locales o formato +506...</p>
              </div>

              <div class="space-y-1.5">
                <label for="onb-prof" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">
                  Tu nombre profesional
                </label>
                <input
                  id="onb-prof"
                  type="text"
                  autocomplete="name"
                  formControlName="nombreProfesional"
                  placeholder="Ej. Carlos Méndez"
                  class="af-input h-11 w-full rounded-xl px-3.5 text-sm"
                />
                <p class="text-xs text-[#6E5B5F]">Opcional: usa tu perfil si queda vacío.</p>
              </div>
            </div>

            <button
              type="submit"
              [disabled]="form.invalid || slugStatus() === 'unavailable' || slugStatus() === 'checking' || submitting()"
              class="af-btn-primary h-11 w-full rounded-xl text-sm"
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
