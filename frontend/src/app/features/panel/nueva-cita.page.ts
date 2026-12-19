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
      <div class="flex items-center justify-between gap-3">
        <div>
          <a routerLink="/panel/agenda" class="text-xs font-medium text-slate-500 hover:text-slate-900">
            ← Volver a la agenda
          </a>
          <h1 class="mt-0.5 text-2xl font-bold text-slate-900">Nueva cita manual</h1>
          <p class="text-sm text-slate-600">
            Agendá un cliente que llamó o llegó directo al local.
          </p>
        </div>
      </div>

      @if (loading()) {
        <div class="py-12 text-center text-sm text-slate-500">Cargando catálogo...</div>
      } @else {
        <form
          [formGroup]="form"
          (ngSubmit)="submit()"
          class="space-y-5 rounded-2xl border border-slate-200 bg-white p-6"
        >
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="space-y-1.5">
              <label class="block text-sm font-medium text-slate-700">Servicio</label>
              <select
                formControlName="servicioId"
                class="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-slate-900 focus:outline-none"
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
              <label class="block text-sm font-medium text-slate-700">Profesional</label>
              <select
                formControlName="profesionalId"
                class="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-slate-900 focus:outline-none"
              >
                <option value="">Elegí un profesional...</option>
                @for (p of profesionales(); track p.id) {
                  <option [value]="p.id">{{ p.nombre }}</option>
                }
              </select>
            </div>

            <div class="space-y-1.5">
              <label class="block text-sm font-medium text-slate-700">Fecha</label>
              <input
                type="date"
                formControlName="fecha"
                class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div class="space-y-1.5">
              <label class="block text-sm font-medium text-slate-700">Hora</label>
              <input
                type="time"
                formControlName="hora"
                class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div class="space-y-4 border-t border-slate-100 pt-4">
            @if (clientes().length > 0) {
              <div class="space-y-1.5">
                <label class="block text-xs font-medium text-slate-600">
                  Autocompletar cliente existente (opcional)
                </label>
                <select
                  (change)="onSelectCliente($event)"
                  class="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 focus:border-slate-900 focus:outline-none"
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
                <label class="block text-sm font-medium text-slate-700">Nombre del cliente</label>
                <input
                  type="text"
                  formControlName="clienteNombre"
                  placeholder="Ej. Diego Vargas"
                  class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div class="space-y-1.5">
                <label class="block text-sm font-medium text-slate-700">WhatsApp</label>
                <input
                  type="tel"
                  formControlName="clienteWhatsapp"
                  placeholder="8888-7766"
                  class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <div class="space-y-1.5">
              <label class="block text-sm font-medium text-slate-700">Notas internas (opcional)</label>
              <textarea
                rows="2"
                formControlName="notasInternas"
                placeholder="Solo visible en tu panel"
                class="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-slate-900 focus:outline-none"
              ></textarea>
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <a
              routerLink="/panel/agenda"
              class="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </a>
            <button
              type="submit"
              [disabled]="!auth.negocioOperativo() || form.invalid || submitting()"
              class="h-10 rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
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
