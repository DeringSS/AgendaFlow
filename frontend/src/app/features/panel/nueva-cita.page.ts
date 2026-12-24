import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { PanelApiService } from '../../core/services/panel-api.service';
import { ToastService } from '../../core/services/toast.service';
import type { Cliente, Profesional, Servicio } from '../../core/models/api.models';
import {
  formatDuracion,
  formatPrecio,
  getApiErrorMessage,
  hoyEnZona,
  normalizarWhatsappCR,
} from '../../shared/utils/format.util';

@Component({
  selector: 'app-nueva-cita-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="mx-auto max-w-2xl space-y-6">
      <div>
        <a routerLink="/panel/agenda" class="text-xs font-semibold text-[#8F0417] underline-offset-4 hover:underline">
          ← Volver a la agenda
        </a>
        <h1 class="mt-1 text-2xl font-bold text-[#1B1113]">Nueva cita manual</h1>
        <p class="text-sm text-[#524245]">
          Agendá un cliente que llamó o llegó directo al local.
        </p>
      </div>

      @if (loading()) {
        <div class="py-12 text-center text-sm text-[#6E5B5F]">Cargando catálogo...</div>
      } @else {
        <form
          [formGroup]="form"
          (ngSubmit)="submit()"
          class="af-card space-y-5 rounded-2xl p-6"
        >
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="space-y-1.5">
              <label for="nc-servicio" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Servicio</label>
              <select
                id="nc-servicio"
                formControlName="servicioId"
                class="af-input h-10 w-full rounded-xl px-3 text-sm"
              >
                <option value="">Elegí un servicio...</option>
                @for (s of servicios(); track s.id) {
                  <option [value]="s.id">
                    {{ s.nombre }} ({{ formatDuracion(s.duracion_min) }} · {{ formatPrecio(s.precio, auth.negocio()?.moneda) }})
                  </option>
                }
              </select>
            </div>

            <div class="space-y-1.5">
              <label for="nc-prof" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Profesional</label>
              <select
                id="nc-prof"
                formControlName="profesionalId"
                class="af-input h-10 w-full rounded-xl px-3 text-sm"
              >
                <option value="">Elegí un profesional...</option>
                @for (p of profesionales(); track p.id) {
                  <option [value]="p.id">{{ p.nombre }}</option>
                }
              </select>
            </div>

            <div class="space-y-1.5">
              <label for="nc-fecha" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Fecha</label>
              <input
                id="nc-fecha"
                type="date"
                formControlName="fecha"
                class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
              />
            </div>

            <div class="space-y-1.5">
              <label for="nc-hora" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Hora</label>
              <input
                id="nc-hora"
                type="time"
                formControlName="hora"
                class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
              />
            </div>
          </div>

          <div class="space-y-4 border-t border-[var(--af-border)] pt-4">
            @if (clientes().length > 0) {
              <div class="space-y-1.5">
                <label for="nc-cli-auto" class="block text-xs font-semibold text-[#524245]">
                  Autocompletar cliente existente (opcional)
                </label>
                <select
                  id="nc-cli-auto"
                  (change)="onSelectCliente($event)"
                  class="af-input h-10 w-full rounded-xl px-3 text-sm"
                >
                  <option value="">Nuevo cliente / escribir manualmente...</option>
                  @for (c of clientes(); track c.id) {
                    <option [value]="c.id">{{ c.nombre }} ({{ c.whatsapp }})</option>
                  }
                </select>
              </div>
            }

            <div class="grid gap-4 sm:grid-cols-2">
              <div class="space-y-1.5">
                <label for="nc-cli-nombre" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Nombre del cliente</label>
                <input
                  id="nc-cli-nombre"
                  type="text"
                  formControlName="clienteNombre"
                  placeholder="Ej. Diego Vargas"
                  class="af-input h-10 w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div class="space-y-1.5">
                <label for="nc-cli-wa" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">WhatsApp</label>
                <input
                  id="nc-cli-wa"
                  type="tel"
                  formControlName="clienteWhatsapp"
                  placeholder="8888-7766"
                  class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
                />
              </div>
            </div>

            <div class="space-y-1.5">
              <label for="nc-notas" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Notas internas (opcional)</label>
              <textarea
                id="nc-notas"
                rows="2"
                formControlName="notasInternas"
                placeholder="Solo visible en tu panel"
                class="af-input w-full rounded-xl p-3 text-sm"
              ></textarea>
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <a
              routerLink="/panel/agenda"
              class="af-btn-secondary inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold"
            >
              Cancelar
            </a>
            <button
              type="submit"
              [disabled]="!auth.negocioOperativo() || form.invalid || submitting()"
              class="af-btn-primary h-10 rounded-xl px-5 text-sm"
            >
              {{ submitting() ? 'Agendando...' : 'Agendar cita' }}
            </button>
          </div>
        </form>
      }
    </div>
  `,
})
export class NuevaCitaPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(PanelApiService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly servicios = signal<Servicio[]>([]);
  readonly profesionales = signal<Profesional[]>([]);
  readonly clientes = signal<Cliente[]>([]);

  readonly formatPrecio = formatPrecio;
  readonly formatDuracion = formatDuracion;

  readonly form = this.fb.nonNullable.group({
    servicioId: ['', Validators.required],
    profesionalId: ['', Validators.required],
    fecha: [hoyEnZona(), Validators.required],
    hora: ['10:00', Validators.required],
    clienteNombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    clienteWhatsapp: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(20)]],
    notasInternas: ['', [Validators.maxLength(500)]],
  });

  async ngOnInit(): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg) {
      this.loading.set(false);
      return;
    }

    this.form.controls.fecha.setValue(hoyEnZona(neg.zona_horaria));
    try {
      const [servs, profs, clis] = await Promise.all([
        this.api.listarServicios(neg.id),
        this.api.listarProfesionales(neg.id),
        this.api.listarClientes(neg.id),
      ]);
      const activeServs = servs.filter((s) => s.activo);
      const activeProfs = profs.filter((p) => p.activo);
      this.servicios.set(activeServs);
      this.profesionales.set(activeProfs);
      this.clientes.set(clis);

      if (activeServs.length > 0) this.form.controls.servicioId.setValue(activeServs[0].id);
      if (activeProfs.length > 0) this.form.controls.profesionalId.setValue(activeProfs[0].id);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  onSelectCliente(event: Event): void {
    const id = (event.target as HTMLSelectElement).value;
    if (!id) return;
    const cli = this.clientes().find((c) => c.id === id);
    if (!cli) return;
    this.form.patchValue({
      clienteNombre: cli.nombre,
      clienteWhatsapp: cli.whatsapp,
    });
  }

  async submit(): Promise<void> {
    const neg = this.auth.negocio();
    if (!neg || this.form.invalid) return;

    const raw = this.form.getRawValue();
    const whatsapp = normalizarWhatsappCR(raw.clienteWhatsapp);
    if (!whatsapp) {
      this.toast.error('Ingresá un número de WhatsApp válido.');
      return;
    }

    const inicioIso = new Date(`${raw.fecha}T${raw.hora}:00`).toISOString();
    this.submitting.set(true);
    try {
      await this.api.crearCitaManual({
        negocioId: neg.id,
        servicioId: raw.servicioId,
        profesionalId: raw.profesionalId,
        inicio: inicioIso,
        clienteNombre: raw.clienteNombre.trim(),
        clienteWhatsapp: whatsapp,
        notasInternas: raw.notasInternas.trim() || undefined,
      });
      this.toast.success('Cita agendada');
      void this.router.navigate(['/panel/agenda']);
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.submitting.set(false);
    }
  }
}
