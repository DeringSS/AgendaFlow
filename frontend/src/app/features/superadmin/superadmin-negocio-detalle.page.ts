import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PanelApiService } from '../../core/services/panel-api.service';
import { SuperAdminApiService } from '../../core/services/superadmin-api.service';
import { ToastService } from '../../core/services/toast.service';
import type {
  BillingAuditEntry,
  Plan,
  SuperAdminNegocioDetalle,
} from '../../core/models/api.models';
import {
  formatFechaCorta,
  formatFechaHoraLocal,
  formatPrecio,
  getApiErrorMessage,
} from '../../shared/utils/format.util';

@Component({
  selector: 'app-superadmin-negocio-detalle-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="space-y-6">
      <a routerLink="/superadmin" class="inline-block text-xs font-medium text-slate-500 hover:text-slate-900">
        ← Volver al panel Super-Admin
      </a>

      @if (loading()) {
        <div class="py-12 text-center text-sm text-slate-500">Cargando detalle del negocio...</div>
      } @else if (!detalle()) {
        <div class="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500">
          Negocio no encontrado.
        </div>
      } @else {
        @let d = detalle()!;
        <!-- Header -->
        <div class="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-2xl font-bold text-slate-900">{{ d.negocio.nombre }}</h1>
              <span
                class="rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase"
                [class]="estadoBadgeClass(d.suscripcion?.estado ?? null)"
              >
                {{ d.suscripcion?.estado ?? 'sin plan' }}
              </span>
              @if (!d.negocio.activo) {
                <span class="rounded-full bg-rose-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                  Desactivado
                </span>
              }
            </div>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
              <a
                [href]="'/b/' + d.negocio.slug"
                target="_blank"
                rel="noreferrer"
                class="font-mono text-sky-700 hover:underline"
              >
                /b/{{ d.negocio.slug }} ↗
              </a>
              @if (d.suscripcion?.fecha_fin) {
                <span>• Vence: {{ formatFechaCorta(d.suscripcion!.fecha_fin) }}</span>
              }
              @if (d.negocio.whatsapp) {
                <span>• WhatsApp: {{ d.negocio.whatsapp }}</span>
              }
            </div>
          </div>

          <button
            type="button"
            [disabled]="togglingActivo()"
            (click)="toggleActivo()"
            class="h-10 shrink-0 rounded-lg px-4 text-xs font-semibold text-white disabled:opacity-50"
            [class]="d.negocio.activo ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'"
          >
            {{ d.negocio.activo ? 'Desactivar negocio' : 'Reactivar negocio' }}
          </button>
        </div>

        <div class="grid gap-5 lg:grid-cols-2">
          <!-- Registrar pago -->
          <form
            [formGroup]="pagoForm"
            (ngSubmit)="registrarPago()"
            class="space-y-4 rounded-2xl border border-slate-200 bg-white p-6"
          >
            <div>
              <h2 class="text-base font-bold text-slate-900">Registrar pago y renovar</h2>
              <p class="text-xs text-slate-500">
                Suma la duración del plan y activa automáticamente la suscripción.
              </p>
            </div>

            <div class="space-y-1.5">
              <label class="block text-sm font-medium text-slate-700">Plan</label>
              <select
                formControlName="planId"
                (change)="onPlanChange()"
                class="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-slate-900 focus:outline-none"
              >
                @for (plan of planes(); track plan.id) {
                  <option [value]="plan.id">
                    {{ plan.nombre }} — {{ formatPrecio(plan.precio, plan.moneda) }} ({{ plan.duracion_dias }} días)
                  </option>
                }
              </select>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div class="space-y-1.5">
                <label class="block text-sm font-medium text-slate-700">Monto</label>
                <input
                  type="number"
                  min="0"
                  formControlName="monto"
                  class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div class="space-y-1.5">
                <label class="block text-sm font-medium text-slate-700">Método</label>
                <select
                  formControlName="metodo"
                  class="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-slate-900 focus:outline-none"
                >
                  <option value="sinpe">SINPE Móvil</option>
                  <option value="transferencia">Transferencia</option>
                  <option value="tarjeta">Tarjeta</option>
                  <option value="otro">Otro</option>
                </select>
              </div>
            </div>

            <div class="space-y-1.5">
              <label class="block text-sm font-medium text-slate-700">Referencia / comprobante</label>
              <input
                type="text"
                formControlName="referencia"
                placeholder="Ej. SINPE-123456"
                class="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              [disabled]="pagoForm.invalid || savingPago()"
              class="h-10 w-full rounded-lg bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {{ savingPago() ? 'Registrando pago...' : 'Registrar pago y activar' }}
            </button>
          </form>

          <!-- Control manual de estado -->
          <form
            [formGroup]="estadoForm"
            (ngSubmit)="cambiarEstado()"
            class="space-y-4 rounded-2xl border border-slate-200 bg-white p-6"
          >
            <div>
              <h2 class="text-base font-bold text-slate-900">Control manual de suscripción</h2>
              <p class="text-xs text-slate-500">
                Cambiá el estado directamente (ej. suspender o volver a trial).
              </p>
            </div>

            <div class="space-y-1.5">
              <label class="block text-sm font-medium text-slate-700">Estado</label>
              <select
                formControlName="estado"
                class="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-slate-900 focus:outline-none"
              >
                <option value="trial">Trial</option>
                <option value="activa">Activa</option>
                <option value="vencida">Vencida</option>
                <option value="suspendida">Suspendida</option>
                <option value="cancelada">Cancelada</option>
              </select>
            </div>

            <div class="space-y-1.5">
              <label class="block text-sm font-medium text-slate-700">Notas internas</label>
              <textarea
                rows="3"
                formControlName="notas"
                placeholder="Motivo del ajuste o seguimiento"
                class="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-slate-900 focus:outline-none"
              ></textarea>
            </div>

            <button
              type="submit"
              [disabled]="estadoForm.invalid || savingEstado()"
              class="h-10 w-full rounded-lg bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {{ savingEstado() ? 'Guardando...' : 'Actualizar estado' }}
            </button>
          </form>
        </div>

        <!-- Historial de pagos -->
        <section class="space-y-3">
          <h2 class="text-lg font-semibold text-slate-900">Historial de pagos</h2>
          @if (d.pagos.length === 0) {
            <div class="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-sm text-slate-500">
              No hay pagos registrados para este negocio.
            </div>
          } @else {
            <div class="space-y-2.5">
              @for (pago of d.pagos; track pago.id) {
                <div class="flex flex-col justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
                  <div>
                    <p class="text-sm font-semibold text-slate-900">
                      {{ pago.planes?.nombre ?? 'Suscripción' }} · {{ pago.metodo.toUpperCase() }}
                    </p>
                    <p class="text-xs text-slate-500">
                      {{ formatFechaCorta(pago.periodo_desde) }} → {{ formatFechaCorta(pago.periodo_hasta) }}
                      @if (pago.referencia) {
                        • Ref: {{ pago.referencia }}
                      }
                    </p>
                  </div>
                  <p class="text-sm font-bold text-slate-900">
                    {{ formatPrecio(pago.monto, d.negocio.moneda) }}
                  </p>
                </div>
              }
            </div>
          }
        </section>

        <!-- Bitácora inmutable de auditoría (Capa 9) -->
        <section class="space-y-3">
          <h2 class="text-lg font-semibold text-slate-900">Bitácora de auditoría de pagos (inmutable)</h2>
          @if (auditoria().length === 0) {
            <div class="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-8 text-center text-sm text-slate-500">
              Sin eventos de facturación registrados todavía.
            </div>
          } @else {
            <div class="space-y-2">
              @for (ev of auditoria(); track ev.id) {
                <div class="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs sm:flex-row sm:items-center">
                  <div class="space-y-0.5">
                    <p class="font-mono font-semibold text-slate-900">
                      {{ ev.action }}
                      <span class="ml-1 rounded bg-slate-100 px-1.5 py-0.5 font-sans text-[10px] uppercase text-slate-600">
                        {{ ev.provider }}
                      </span>
                    </p>
                    <p class="text-slate-500">
                      @if (ev.event_id) {
                        ID: {{ ev.event_id }}
                      }
                      @if (ev.ip_address) {
                        • IP: {{ ev.ip_address }}
                      }
                    </p>
                  </div>
                  <span class="shrink-0 text-slate-500">
                    {{ formatFechaHoraLocal(ev.created_at) }}
                  </span>
                </div>
              }
            </div>
          }
        </section>
      }
    </div>
  `,
})
export class SuperAdminNegocioDetallePage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly saApi = inject(SuperAdminApiService);
  private readonly panelApi = inject(PanelApiService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly savingPago = signal(false);
  readonly savingEstado = signal(false);
  readonly togglingActivo = signal(false);

  readonly negocioId = signal('');
  readonly detalle = signal<SuperAdminNegocioDetalle | null>(null);
  readonly planes = signal<Plan[]>([]);
  readonly auditoria = signal<BillingAuditEntry[]>([]);

  readonly formatPrecio = formatPrecio;
  readonly formatFechaCorta = formatFechaCorta;
  readonly formatFechaHoraLocal = formatFechaHoraLocal;

  readonly pagoForm = this.fb.nonNullable.group({
    planId: ['', Validators.required],
    monto: [12000, [Validators.required, Validators.min(0)]],
    metodo: ['sinpe', Validators.required],
    referencia: [''],
  });

  readonly estadoForm = this.fb.nonNullable.group({
    estado: ['activa' as 'trial' | 'activa' | 'vencida' | 'suspendida' | 'cancelada', Validators.required],
    notas: [''],
  });

  async ngOnInit(): Promise<void> {
    this.negocioId.set(this.route.snapshot.paramMap.get('id') ?? '');
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const [detalle, planes, audit] = await Promise.all([
        this.saApi.obtenerDetalleNegocio(this.negocioId()),
        this.panelApi.listarPlanes(),
        this.panelApi.listarAuditoriaBilling(this.negocioId()).catch(() => []),
      ]);
      this.detalle.set(detalle);
      this.planes.set(planes);
      this.auditoria.set(audit);

      if (planes.length > 0 && !this.pagoForm.controls.planId.value) {
        this.pagoForm.patchValue({ planId: planes[0].id, monto: planes[0].precio });
      }
      if (detalle.suscripcion) {
        this.estadoForm.patchValue({
          estado: detalle.suscripcion.estado,
          notas: detalle.suscripcion.notas ?? '',
        });
      }
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
      this.detalle.set(null);
    } finally {
      this.loading.set(false);
    }
  }

  onPlanChange(): void {
    const plan = this.planes().find((p) => p.id === this.pagoForm.controls.planId.value);
    if (plan) {
      this.pagoForm.controls.monto.setValue(plan.precio);
    }
  }

  async registrarPago(): Promise<void> {
    if (this.pagoForm.invalid) return;
    const raw = this.pagoForm.getRawValue();
    this.savingPago.set(true);
    try {
      await this.saApi.registrarPago(this.negocioId(), {
        planId: raw.planId,
        monto: Number(raw.monto),
        metodo: raw.metodo,
        referencia: raw.referencia.trim() || undefined,
      });
      this.toast.success('Pago registrado y suscripción activada');
      this.pagoForm.controls.referencia.setValue('');
      await this.load();
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.savingPago.set(false);
    }
  }

  async cambiarEstado(): Promise<void> {
    if (this.estadoForm.invalid) return;
    const raw = this.estadoForm.getRawValue();
    this.savingEstado.set(true);
    try {
      await this.saApi.cambiarEstadoSuscripcion(this.negocioId(), {
        estado: raw.estado,
        notas: raw.notas.trim() || undefined,
      });
      this.toast.success('Estado de suscripción actualizado');
      await this.load();
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.savingEstado.set(false);
    }
  }

  async toggleActivo(): Promise<void> {
    const d = this.detalle();
    if (!d) return;
    const next = !d.negocio.activo;
    if (!next && !confirm(`¿Desactivar "${d.negocio.nombre}"? Su portal público dejará de aceptar reservas.`)) {
      return;
    }
    this.togglingActivo.set(true);
    try {
      await this.saApi.cambiarActivo(d.negocio.id, next);
      this.toast.success(next ? 'Negocio reactivado' : 'Negocio desactivado');
      await this.load();
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.togglingActivo.set(false);
    }
  }

  estadoBadgeClass(estado: string | null): string {
    switch (estado) {
      case 'activa':
        return 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200';
      case 'trial':
        return 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200';
      case 'vencida':
      case 'suspendida':
        return 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200';
      default:
        return 'bg-slate-100 text-slate-600';
    }
  }
}
