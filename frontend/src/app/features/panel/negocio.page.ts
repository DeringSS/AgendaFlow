import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import QRCode from 'qrcode';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import { getApiErrorMessage, normalizarWhatsappCR } from '../../shared/utils/format.util';

@Component({
  selector: 'app-negocio-page',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Mi negocio</h1>
        <p class="text-sm text-slate-600">
          Compartí tu enlace y código QR, personalizá tu marca y definí tus reglas de reserva.
        </p>
      </div>

      <!-- Enlace público y QR -->
      @if (auth.negocio(); as neg) {
        <div class="flex flex-col gap-6 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
          <div class="flex shrink-0 flex-col items-center">
            @if (qrDataUrl()) {
              <img
                [src]="qrDataUrl()"
                alt="Código QR del portal de reservas"
                class="h-36 w-36 rounded-xl border border-slate-200 p-1"
              />
            } @else {
              <div class="flex h-36 w-36 items-center justify-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-400">
                Generando QR...
              </div>
            }
          </div>

          <div class="min-w-0 flex-1 space-y-3">
            <div>
              <h2 class="text-base font-bold text-slate-900">Tu enlace exclusivo de reservas</h2>
              <p class="mt-0.5 text-sm text-slate-600">
                Pegalo en tu bio de Instagram, WhatsApp Business o imprimí el QR en tu local.
              </p>
            </div>
            <div class="truncate rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800">
              {{ portalUrl() }}
            </div>
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                (click)="copyUrl()"
                class="h-9 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Copiar enlace
              </button>
              <a
                [href]="'/b/' + neg.slug"
                target="_blank"
                rel="noreferrer"
                class="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                Abrir portal ↗
              </a>
              <button
                type="button"
                [disabled]="!qrDataUrl()"
                (click)="downloadQr()"
                class="h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                Descargar QR (PNG)
              </button>
            </div>
          </div>
        </div>
      }

      <!-- Formulario -->
      <form [formGroup]="form" (ngSubmit)="save()" class="space-y-6">
        <div class="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 class="text-base font-semibold text-slate-900">Perfil y marca</h2>

          <div class="grid gap-4 sm:grid-cols-2">
            <div class="space-y-1.5 sm:col-span-2">
              <label class="block text-sm font-medium text-slate-700">Nombre comercial</label>
              <input
                type="text"
                formControlName="nombre"
                class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div class="space-y-1.5 sm:col-span-2">
              <label class="block text-sm font-medium text-slate-700">Descripción</label>
              <textarea
                rows="2"
                formControlName="descripcion"
                class="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-slate-900 focus:outline-none"
              ></textarea>
            </div>

            <div class="space-y-1.5">
              <label class="block text-sm font-medium text-slate-700">WhatsApp</label>
              <input
                type="tel"
                formControlName="whatsapp"
                placeholder="+50688881111"
                class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div class="space-y-1.5">
              <label class="block text-sm font-medium text-slate-700">Teléfono fijo</label>
              <input
                type="tel"
                formControlName="telefono"
                class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div class="space-y-1.5 sm:col-span-2">
              <label class="block text-sm font-medium text-slate-700">Dirección</label>
              <input
                type="text"
                formControlName="direccion"
                class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div class="space-y-1.5">
              <label class="block text-sm font-medium text-slate-700">Enlace Google Maps</label>
              <input
                type="url"
                formControlName="google_maps_url"
                placeholder="https://maps.google.com/..."
                class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div class="space-y-1.5">
              <label class="block text-sm font-medium text-slate-700">Instagram</label>
              <input
                type="text"
                formControlName="instagram"
                placeholder="@tunegocio"
                class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div class="space-y-1.5">
              <label class="block text-sm font-medium text-slate-700">Color principal del portal</label>
              <div class="flex items-center gap-2">
                <input
                  type="color"
                  formControlName="color_primario"
                  class="h-10 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                />
                <input
                  type="text"
                  formControlName="color_primario"
                  class="h-10 flex-1 rounded-lg border border-slate-300 px-3 font-mono text-sm uppercase focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        <div class="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 class="text-base font-semibold text-slate-900">Reglas de reserva</h2>

          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div class="space-y-1.5">
              <label class="block text-xs font-medium text-slate-600">Intervalo entre horas</label>
              <select
                formControlName="intervalo_slots_min"
                class="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-slate-900 focus:outline-none"
              >
                @for (opt of slotOptions; track opt) {
                  <option [ngValue]="opt">Cada {{ opt }} min</option>
                }
              </select>
            </div>

            <div class="space-y-1.5">
              <label class="block text-xs font-medium text-slate-600">Anticipación mínima (h)</label>
              <input
                type="number"
                min="0"
                max="168"
                formControlName="anticipacion_min_horas"
                class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div class="space-y-1.5">
              <label class="block text-xs font-medium text-slate-600">Ventana futura (días)</label>
              <input
                type="number"
                min="1"
                max="365"
                formControlName="ventana_reserva_dias"
                class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div class="space-y-1.5">
              <label class="block text-xs font-medium text-slate-600">Límite cancelación (h)</label>
              <input
                type="number"
                min="0"
                max="168"
                formControlName="cancelacion_limite_horas"
                class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <label class="flex items-center gap-2.5 pt-1 text-sm text-slate-700">
            <input
              type="checkbox"
              formControlName="confirmacion_automatica"
              class="h-4 w-4 rounded border-slate-300"
            />
            Confirmar automáticamente las reservas nuevas del portal público
          </label>
        </div>

        <div class="flex justify-end">
          <button
            type="submit"
            [disabled]="!auth.negocioOperativo() || form.invalid || saving()"
            class="h-11 rounded-xl bg-slate-900 px-6 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {{ saving() ? 'Guardando cambios...' : 'Guardar configuración' }}
          </button>
        </div>
      </form>
    </div>
  `,
})
export class NegocioPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(PanelApiService);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);

  readonly slotOptions = [5, 10, 15, 20, 30, 60];
  readonly saving = signal(false);
  readonly portalUrl = signal('');
  readonly qrDataUrl = signal('');

  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    descripcion: ['', [Validators.maxLength(500)]],
    whatsapp: [''],
    telefono: [''],
    direccion: ['', [Validators.maxLength(200)]],
    google_maps_url: [''],
    instagram: ['', [Validators.maxLength(60)]],
    color_primario: ['#0f172a', [Validators.required, Validators.pattern(/^#[0-9a-fA-F]{6}$/)]],
    intervalo_slots_min: [15, [Validators.required]],
    anticipacion_min_horas: [1, [Validators.required, Validators.min(0), Validators.max(168)]],
    ventana_reserva_dias: [30, [Validators.required, Validators.min(1), Validators.max(365)]],
    cancelacion_limite_horas: [2, [Validators.required, Validators.min(0), Validators.max(168)]],
    confirmacion_automatica: [true],
  });

  async ngOnInit(): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg) return;

    this.form.patchValue({
      nombre: neg.nombre,
      descripcion: neg.descripcion ?? '',
      whatsapp: neg.whatsapp ?? '',
      telefono: neg.telefono ?? '',
      direccion: neg.direccion ?? '',
      google_maps_url: neg.google_maps_url ?? '',
      instagram: neg.instagram ?? '',
      color_primario: neg.color_primario,
      intervalo_slots_min: neg.intervalo_slots_min,
      anticipacion_min_horas: neg.anticipacion_min_horas,
      ventana_reserva_dias: neg.ventana_reserva_dias,
      cancelacion_limite_horas: neg.cancelacion_limite_horas,
      confirmacion_automatica: neg.confirmacion_automatica,
    });

    const url = `${window.location.origin}/b/${neg.slug}`;
    this.portalUrl.set(url);
    try {
      const dataUrl = await QRCode.toDataURL(url, { width: 320, margin: 2 });
      this.qrDataUrl.set(dataUrl);
    } catch {
      // ignore QR errors
    }
  }

  async copyUrl(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.portalUrl());
      this.toast.success('Enlace copiado al portapapeles');
    } catch {
      this.toast.show(this.portalUrl(), 'info');
    }
  }

  downloadQr(): void {
    const slug = this.auth.negocio()?.slug ?? 'agendaflow';
    const dataUrl = this.qrDataUrl();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `qr-${slug}.png`;
    link.click();
  }

  async save(): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg || this.form.invalid) return;

    const raw = this.form.getRawValue();
    this.saving.set(true);
    try {
      await this.api.actualizarNegocio(neg.id, {
        nombre: raw.nombre.trim(),
        descripcion: raw.descripcion.trim() || null,
        whatsapp: normalizarWhatsappCR(raw.whatsapp),
        telefono: raw.telefono.trim() || null,
        direccion: raw.direccion.trim() || null,
        google_maps_url: raw.google_maps_url.trim() || null,
        instagram: raw.instagram.trim() || null,
        color_primario: raw.color_primario,
        intervalo_slots_min: Number(raw.intervalo_slots_min),
        anticipacion_min_horas: Number(raw.anticipacion_min_horas),
        ventana_reserva_dias: Number(raw.ventana_reserva_dias),
        cancelacion_limite_horas: Number(raw.cancelacion_limite_horas),
        confirmacion_automatica: raw.confirmacion_automatica,
      });
      await this.auth.loadMe();
      this.toast.success('Configuración guardada');
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
