import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import QRCode from 'qrcode';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import { getApiErrorMessage, normalizarWhatsappCR } from '../../shared/utils/format.util';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

@Component({
  selector: 'app-negocio-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-[#1B1113]">Mi negocio</h1>
        <p class="text-sm text-[#524245]">
          Compartí tu enlace y código QR, personalizá tu marca y definí tus reglas de reserva.
        </p>
      </div>

      <!-- Enlace público y QR -->
      @if (auth.negocio(); as neg) {
        <div class="af-card flex flex-col gap-6 rounded-2xl p-6 sm:flex-row sm:items-center">
          <div class="flex shrink-0 flex-col items-center">
            @if (qrDataUrl()) {
              <img
                [src]="qrDataUrl()"
                alt="Código QR del portal de reservas"
                class="h-36 w-36 rounded-xl border border-[var(--af-border-strong)] bg-white p-2"
              />
            } @else {
              <div class="flex h-36 w-36 items-center justify-center rounded-xl border border-dashed border-[var(--af-border-strong)] bg-[#F4EEED] text-xs text-[#6E5B5F]">
                Generando QR...
              </div>
            }
          </div>

          <div class="min-w-0 flex-1 space-y-3">
            <div>
              <h2 class="text-base font-bold text-[#1B1113]">Tu enlace exclusivo de reservas</h2>
              <p class="mt-0.5 text-sm text-[#524245]">
                Pegalo en tu bio de Instagram, WhatsApp Business o imprimí el QR en tu local.
              </p>
            </div>
            <div class="truncate rounded-xl border border-[#CBD5E1] bg-[#EEF2F5] px-3.5 py-2 font-mono text-sm text-[#1C242B]">
              {{ portalUrl() }}
            </div>
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                (click)="copyUrl()"
                class="af-btn-primary h-9 rounded-lg px-3.5 text-xs"
              >
                Copiar enlace
              </button>
              <a
                [href]="'/b/' + neg.slug"
                target="_blank"
                rel="noreferrer"
                class="af-btn-secondary inline-flex h-9 items-center rounded-lg px-3.5 text-xs font-semibold"
              >
                Abrir portal ↗
              </a>
              <button
                type="button"
                [disabled]="!qrDataUrl()"
                (click)="downloadQr()"
                class="af-btn-secondary h-9 rounded-lg px-3.5 text-xs font-semibold disabled:opacity-50"
              >
                Descargar QR (PNG)
              </button>
              <button
                type="button"
                [disabled]="!qrDataUrl()"
                (click)="imprimirPosterQr()"
                class="af-btn-secondary h-9 rounded-lg px-3.5 text-xs font-semibold disabled:opacity-50"
              >
                Imprimir póster QR
              </button>
            </div>
          </div>
        </div>
      }

      <!-- Formulario -->
      <form [formGroup]="form" (ngSubmit)="save()" class="space-y-6">
        <div class="af-card space-y-4 rounded-2xl p-6">
          <h2 class="text-base font-bold text-[#1B1113]">Perfil y marca</h2>

          <div class="grid gap-4 sm:grid-cols-2">
            <div class="space-y-1.5 sm:col-span-2">
              <label for="neg-nombre" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Nombre comercial</label>
              <input
                id="neg-nombre"
                type="text"
                formControlName="nombre"
                class="af-input h-10 w-full rounded-xl px-3 text-sm"
              />
            </div>

            <div class="space-y-1.5 sm:col-span-2">
              <label for="neg-desc" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Descripción</label>
              <textarea
                id="neg-desc"
                rows="2"
                formControlName="descripcion"
                class="af-input w-full rounded-xl p-3 text-sm"
              ></textarea>
            </div>

            <div class="space-y-1.5">
              <label for="neg-wa" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">WhatsApp</label>
              <input
                id="neg-wa"
                type="tel"
                formControlName="whatsapp"
                placeholder="+50688881111"
                class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
              />
            </div>

            <div class="space-y-1.5">
              <label for="neg-tel" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Teléfono fijo</label>
              <input
                id="neg-tel"
                type="tel"
                formControlName="telefono"
                class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
              />
            </div>

            <div class="space-y-1.5 sm:col-span-2">
              <label for="neg-dir" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Dirección</label>
              <input
                id="neg-dir"
                type="text"
                formControlName="direccion"
                class="af-input h-10 w-full rounded-xl px-3 text-sm"
              />
            </div>

            <div class="space-y-1.5">
              <label for="neg-maps" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Enlace Google Maps</label>
              <input
                id="neg-maps"
                type="url"
                formControlName="google_maps_url"
                placeholder="https://maps.google.com/..."
                class="af-input h-10 w-full rounded-xl px-3 text-sm"
              />
            </div>

            <div class="space-y-1.5">
              <label for="neg-ig" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Instagram</label>
              <input
                id="neg-ig"
                type="text"
                formControlName="instagram"
                placeholder="@tunegocio"
                class="af-input h-10 w-full rounded-xl px-3 text-sm"
              />
            </div>

            <div class="space-y-1.5">
              <label for="neg-color-hex" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Color principal del portal</label>
              <div class="flex items-center gap-2">
                <input
                  id="neg-color-picker"
                  type="color"
                  formControlName="color_primario"
                  aria-label="Selector de color principal"
                  class="h-10 w-12 cursor-pointer rounded-xl border border-[var(--af-border-strong)] bg-white p-1"
                />
                <input
                  id="neg-color-hex"
                  type="text"
                  formControlName="color_primario"
                  class="af-input h-10 flex-1 rounded-xl px-3 font-mono text-sm uppercase"
                />
              </div>
            </div>

            <div class="sm:col-span-2">
              <div class="flex flex-col gap-2 rounded-xl border border-[var(--af-border)] bg-[#FAF7F6] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <label
                  class="flex items-start gap-2.5 text-sm text-[#1B1113]"
                  [class]="auth.tieneFeature('marca_blanca') ? 'cursor-pointer' : 'opacity-65'"
                >
                  <input
                    type="checkbox"
                    formControlName="ocultar_branding"
                    [disabled]="!auth.tieneFeature('marca_blanca')"
                    class="mt-0.5 h-4 w-4 rounded"
                  />
                  <span>
                    <span class="inline-flex flex-wrap items-center gap-2 font-semibold">
                      Marca blanca
                      @if (!auth.tieneFeature('marca_blanca')) {
                        <span class="rounded-full bg-[#5B0A14] px-2 py-0.5 text-[10px] font-bold text-[#FFE8EB]">
                          Estudio Pro
                        </span>
                      }
                    </span>
                    <span class="block text-xs text-[#524245]">
                      Ocultá el sello “Reservas impulsadas por AgendaFlow” en tu portal público y póster QR.
                    </span>
                  </span>
                </label>
                @if (!auth.tieneFeature('marca_blanca')) {
                  <a
                    routerLink="/panel/suscripcion"
                    class="af-btn-secondary inline-flex h-8 shrink-0 items-center justify-center rounded-lg px-3 text-xs font-semibold"
                  >
                    Mejorar plan
                  </a>
                }
              </div>
            </div>
          </div>
        </div>

        <div class="af-card space-y-4 rounded-2xl p-6">
          <h2 class="text-base font-bold text-[#1B1113]">Reglas de reserva</h2>

          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div class="space-y-1.5">
              <label for="neg-intervalo" class="block text-xs font-semibold text-[#524245]">Intervalo entre horas</label>
              <select
                id="neg-intervalo"
                formControlName="intervalo_slots_min"
                class="af-input h-10 w-full rounded-xl px-3 text-sm"
              >
                @for (opt of slotOptions; track opt) {
                  <option [ngValue]="opt">Cada {{ opt }} min</option>
                }
              </select>
            </div>

            <div class="space-y-1.5">
              <label for="neg-antic" class="block text-xs font-semibold text-[#524245]">Anticipación mínima (h)</label>
              <input
                id="neg-antic"
                type="number"
                min="0"
                max="168"
                formControlName="anticipacion_min_horas"
                class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
              />
            </div>

            <div class="space-y-1.5">
              <label for="neg-ventana" class="block text-xs font-semibold text-[#524245]">Ventana futura (días)</label>
              <input
                id="neg-ventana"
                type="number"
                min="1"
                max="365"
                formControlName="ventana_reserva_dias"
                class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
              />
            </div>

            <div class="space-y-1.5">
              <label for="neg-cancel" class="block text-xs font-semibold text-[#524245]">Límite cancelación (h)</label>
              <input
                id="neg-cancel"
                type="number"
                min="0"
                max="168"
                formControlName="cancelacion_limite_horas"
                class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
              />
            </div>
          </div>

          <label class="flex cursor-pointer items-center gap-2.5 pt-1 text-sm text-[#1B1113]">
            <input
              type="checkbox"
              formControlName="confirmacion_automatica"
              class="h-4 w-4 rounded"
            />
            Confirmar automáticamente las reservas nuevas del portal público
          </label>
        </div>

        <div class="flex justify-end">
          <button
            type="submit"
            [disabled]="!auth.negocioOperativo() || form.invalid || saving()"
            class="af-btn-primary h-11 rounded-xl px-6 text-sm"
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
    color_primario: ['#5b0a14', [Validators.required, Validators.pattern(/^#[0-9a-fA-F]{6}$/)]],
    intervalo_slots_min: [15, [Validators.required]],
    anticipacion_min_horas: [1, [Validators.required, Validators.min(0), Validators.max(168)]],
    ventana_reserva_dias: [30, [Validators.required, Validators.min(1), Validators.max(365)]],
    cancelacion_limite_horas: [2, [Validators.required, Validators.min(0), Validators.max(168)]],
    confirmacion_automatica: [true],
    ocultar_branding: [false],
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
      ocultar_branding: Boolean(neg.ocultar_branding),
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

  async imprimirPosterQr(): Promise<void> {
    const neg = this.auth.negocio();
    const url = this.portalUrl();
    if (!neg || !url) return;

    const win = window.open('', '_blank', 'width=820,height=980');
    if (!win) {
      this.toast.error('Permití ventanas emergentes para abrir el póster imprimible.');
      return;
    }

    let hiResQr = this.qrDataUrl();
    try {
      hiResQr = await QRCode.toDataURL(url, { width: 720, margin: 2 });
    } catch {
      // usar QR ya generado
    }

    const accent = /^#[0-9a-fA-F]{6}$/.test(neg.color_primario) ? neg.color_primario : '#5B0A14';
    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Póster QR — ${escapeHtml(neg.nombre)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 32px; background: #faf7f6; color: #1b1113; }
    .poster { max-width: 680px; margin: 0 auto; background: #fff; border: 3px solid ${accent}; border-radius: 20px; overflow: hidden; text-align: center; }
    .band { background: ${accent}; color: #fff; padding: 36px 28px; }
    .brand { margin: 0; font-size: 38px; font-weight: 800; letter-spacing: -0.02em; }
    .sub { margin: 10px 0 0; font-size: 16px; opacity: 0.92; }
    .body { padding: 40px 28px 34px; }
    .cta { margin: 0 0 22px; font-size: 24px; font-weight: 700; color: #1b1113; }
    .qr-wrap { display: inline-block; padding: 18px; border: 2px solid #e7dadb; border-radius: 18px; background: #fff; }
    .qr-wrap img { display: block; width: 320px; height: 320px; }
    .url { display: inline-block; margin-top: 22px; padding: 10px 18px; border-radius: 10px; background: #faf7f6; border: 1px solid #d9cbd0; font-family: ui-monospace, Menlo, monospace; font-size: 15px; font-weight: 600; color: ${accent}; }
    .meta { margin-top: 18px; font-size: 14px; color: #524245; line-height: 1.5; }
    .foot { margin-top: 24px; padding-top: 16px; border-top: 1px solid #eee4e6; font-size: 12px; color: #6e5b5f; }
    .no-print { margin: 20px auto 0; max-width: 680px; text-align: center; }
    @media print { body { background: #fff; padding: 0; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="poster">
    <div class="band">
      <h1 class="brand">${escapeHtml(neg.nombre)}</h1>
      <p class="sub">Agendá tu cita en línea en segundos — sin esperas</p>
    </div>
    <div class="body">
      <p class="cta">Escaneá este código con tu cámara</p>
      <div class="qr-wrap">
        <img src="${hiResQr}" alt="Código QR de reservas" />
      </div>
      <div>
        <span class="url">${escapeHtml(url)}</span>
      </div>
      ${
        neg.direccion || neg.instagram || neg.whatsapp
          ? `<p class="meta">${[
              neg.direccion ? escapeHtml(neg.direccion) : '',
              neg.instagram ? `Instagram: ${escapeHtml(neg.instagram)}` : '',
              neg.whatsapp ? `WhatsApp: ${escapeHtml(neg.whatsapp)}` : '',
            ]
              .filter(Boolean)
              .join('<br />')}</p>`
          : ''
      }
      ${
        neg.ocultar_branding
          ? ''
          : '<p class="foot">Powered by AgendaFlow · Reservas 24/7 sin descargar apps</p>'
      }
    </div>
  </div>
  <div class="no-print">
    <button onclick="window.print()" style="padding:12px 24px;border-radius:10px;border:0;background:${accent};color:#fff;font-size:15px;font-weight:700;cursor:pointer">Imprimir / Guardar PDF</button>
  </div>
</body>
</html>`;

    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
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
        ocultar_branding: raw.ocultar_branding,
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
