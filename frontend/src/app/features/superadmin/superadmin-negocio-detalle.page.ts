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
      <a routerLink="/superadmin" class="inline-block text-xs font-semibold text-[#334155] underline-offset-4 hover:text-[#1C242B] hover:underline">
        ← Volver al panel Super-Admin
      </a>

      @if (loading()) {
        <div class="py-12 text-center text-sm text-[#6E5B5F]">Cargando detalle del negocio...</div>
      } @else if (!detalle()) {
        <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-12 text-center text-sm text-[#524245]">
          Negocio no encontrado.
        </div>
      } @else {
        @let d = detalle()!;
        <!-- Header -->
        <div class="af-card flex flex-col justify-between gap-4 rounded-2xl p-6 sm:flex-row sm:items-center">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-2xl font-bold text-[#1B1113]">{{ d.negocio.nombre }}</h1>
              <span
                class="rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase"
                [class]="estadoBadgeClass(d.suscripcion?.estado ?? null)"
              >
                {{ d.suscripcion?.estado ?? 'sin plan' }}
              </span>
              @if (!d.negocio.activo) {
                <span class="rounded-full bg-[#5B0A14] px-2.5 py-0.5 text-xs font-semibold text-[#FFE8EB]">
                  Desactivado
                </span>
              }
            </div>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6E5B5F]">
              <a
                [href]="'/b/' + d.negocio.slug"
                target="_blank"
                rel="noreferrer"
                class="font-mono font-medium text-[#334155] underline-offset-4 hover:text-[#1C242B] hover:underline"
              >
                /b/{{ d.negocio.slug }} ↗
              </a>
              @if (d.suscripcion?.fecha_fin) {
                <span class="font-mono">• Vence: {{ formatFechaCorta(d.suscripcion!.fecha_fin) }}</span>
              }
              @if (d.negocio.whatsapp) {
                <span class="font-mono">• WhatsApp: {{ d.negocio.whatsapp }}</span>
              }
            </div>
          </div>

          <button
            type="button"
            [disabled]="togglingActivo()"
            (click)="toggleActivo()"
            class="h-10 shrink-0 rounded-xl border px-4 text-xs font-semibold transition-colors disabled:opacity-50"
            [class]="
              d.negocio.activo
                ? 'af-btn-danger'
                : 'border-[#B6DFD0] bg-[#EAF6F1] text-[#0F6B4B] hover:bg-[#d7efe5]'
            "
          >
            {{ d.negocio.activo ? 'Desactivar negocio' : 'Reactivar negocio' }}
          </button>
        </div>

        <div class="grid gap-5 lg:grid-cols-2">
          <!-- Control de cuenta y suscripción -->
          <form
            [formGroup]="estadoForm"
            (ngSubmit)="cambiarEstado()"
            class="af-card space-y-4 rounded-2xl p-6"
          >
            <div>
              <h2 class="text-base font-bold text-[#1B1113]">Control de cuenta y suscripción</h2>
              <p class="text-xs text-[#524245]">
                Administrá el estado operativo de la cuenta (ej. activar, suspender o volver a trial).
              </p>
            </div>

            <div class="space-y-1.5">
              <label for="sa-estado" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Estado</label>
              <select
                id="sa-estado"
                formControlName="estado"
                class="af-input h-10 w-full rounded-xl px-3 text-sm"
              >
                <option value="trial">Trial</option>
                <option value="activa">Activa</option>
                <option value="vencida">Vencida</option>
                <option value="suspendida">Suspendida</option>
                <option value="cancelada">Cancelada</option>
              </select>
            </div>

            <div class="space-y-1.5">
              <label for="sa-notas" class="block text-xs font-semibold uppercase tracking-wider text-[#524245]">Notas internas</label>
              <textarea
                id="sa-notas"
                rows="3"
                formControlName="notas"
                placeholder="Motivo del ajuste o seguimiento"
                class="af-input w-full rounded-xl p-3 text-sm"
              ></textarea>
            </div>

            <button
              type="submit"
              [disabled]="estadoForm.invalid || savingEstado()"
              class="af-btn-primary h-10 w-full rounded-xl text-sm"
            >
              {{ savingEstado() ? 'Guardando...' : 'Actualizar estado' }}
            </button>
          </form>

          <!-- Nota clara de separación de roles -->
          <div class="flex flex-col justify-between gap-4 rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] p-6">
            <div class="space-y-2">
              <h2 class="text-base font-bold text-[#1C242B]">Facturación gestionada por el negocio</h2>
              <p class="text-sm text-[#334155]">
                Los pagos de suscripción (<strong>tarjeta vía ONVO Pay</strong>) los realiza el
                administrador de cada negocio desde su propio panel
                (<strong class="font-mono text-[#1C242B]">/panel/suscripcion</strong>).
              </p>
              <p class="text-xs text-[#64748B]">
                Desde aquí como Super-Admin gestionás el estado de la cuenta, revisás el historial de cobros
                y auditás los eventos firmados por ONVO Pay.
              </p>
            </div>

            <button
              type="button"
              (click)="mostrarCortesia.set(!mostrarCortesia())"
              class="af-btn-secondary inline-flex h-9 w-fit items-center justify-center rounded-lg px-3 text-xs font-semibold"
            >
              {{
                mostrarCortesia()
                  ? 'Ocultar conciliación / cortesía'
                  : 'Otorgar cortesía / conciliación manual (solo Super-Admin)'
              }}
            </button>
          </div>
        </div>

        <!-- Conciliación manual / cortesía (colapsado por defecto) -->
        @if (mostrarCortesia()) {
          <form
            [formGroup]="cortesiaForm"
            (ngSubmit)="registrarCortesia()"
            class="space-y-4 rounded-2xl border border-[#F2D39C] bg-[#FEF6E7] p-6"
          >
            <div>
              <h2 class="text-base font-bold text-[#78350F]">Cortesía o conciliación manual</h2>
              <p class="text-xs text-[#92400E]">
                Exclusivo para casos administrativos (extensión gratuita o ajuste fuera de la pasarela). No solicita datos de pago.
              </p>
            </div>

            <div class="grid gap-3 sm:grid-cols-3">
              <div class="space-y-1.5">
                <label for="sa-plan" class="block text-xs font-semibold uppercase tracking-wider text-[#78350F]">Plan a otorgar</label>
                <select
                  id="sa-plan"
                  formControlName="planId"
                  class="af-input h-10 w-full rounded-xl px-3 text-sm"
                >
                  @for (plan of planes(); track plan.id) {
                    <option [value]="plan.id">
                      {{ plan.nombre }} · hasta {{ plan.max_profesionales ?? '∞' }} prof. ({{ plan.duracion_dias }} días)
                    </option>
                  }
                </select>
              </div>

              <div class="space-y-1.5">
                <label for="sa-monto" class="block text-xs font-semibold uppercase tracking-wider text-[#78350F]">Monto contable (0 = cortesía)</label>
                <input
                  id="sa-monto"
                  type="number"
                  min="0"
                  formControlName="monto"
                  class="af-input h-10 w-full rounded-xl px-3 font-mono text-sm"
                />
              </div>

              <div class="space-y-1.5">
                <label for="sa-ref" class="block text-xs font-semibold uppercase tracking-wider text-[#78350F]">Motivo / referencia interna</label>
                <input
                  id="sa-ref"
                  type="text"
                  formControlName="referencia"
                  placeholder="Ej. Cortesía apertura / ajuste"
                  class="af-input h-10 w-full rounded-xl px-3 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              [disabled]="cortesiaForm.invalid || savingCortesia()"
              class="h-10 rounded-xl bg-[#92400E] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#78350F] disabled:opacity-50"
            >
              {{ savingCortesia() ? 'Aplicando ajuste...' : 'Aplicar extensión / cortesía' }}
            </button>
          </form>
        }

        <!-- Historial de pagos (solo lectura) -->
        <section class="space-y-3">
          <h2 class="text-lg font-bold text-[#1B1113]">Historial de pagos</h2>
          @if (d.pagos.length === 0) {
            <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-10 text-center text-sm text-[#524245]">
              No hay pagos registrados para este negocio.
            </div>
          } @else {
            <div class="space-y-2.5">
              @for (pago of d.pagos; track pago.id) {
                <div class="af-card flex flex-col justify-between gap-2 rounded-2xl p-4 sm:flex-row sm:items-center">
                  <div>
                    <p class="flex flex-wrap items-center gap-2 text-sm font-bold text-[#1B1113]">
                      <span>{{ pago.planes?.nombre ?? 'Suscripción' }} · {{ pago.metodo.toUpperCase() }}</span>
                      @if (pago.provider && pago.provider !== 'manual') {
                        <span class="rounded border border-[#DCE4EC] bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#334155]">
                          {{ pago.provider }}
                        </span>
                      }
                    </p>
                    <p class="font-mono text-xs text-[#6E5B5F]">
                      {{ formatFechaCorta(pago.periodo_desde) }} → {{ formatFechaCorta(pago.periodo_hasta) }}
                      @if (pago.referencia) {
                        • Ref: {{ pago.referencia }}
                      }
                    </p>
                  </div>
                  <p class="font-mono text-sm font-semibold text-[#1C242B]">
                    {{ formatPrecio(pago.monto, pago.moneda ?? d.negocio.moneda) }}
                  </p>
                </div>
              }
            </div>
          }
        </section>

        <!-- Bitácora inmutable de auditoría -->
        <section class="space-y-3">
          <h2 class="text-lg font-bold text-[#1B1113]">Bitácora de auditoría de pagos (inmutable)</h2>
          @if (auditoria().length === 0) {
            <div class="af-card rounded-2xl border-dashed border-[var(--af-border-strong)] px-6 py-8 text-center text-sm text-[#524245]">
              Sin eventos de facturación registrados todavía.
            </div>
          } @else {
            <div class="space-y-2">
              @for (ev of auditoria(); track ev.id) {
                <div class="af-card flex flex-col justify-between gap-2 rounded-xl px-4 py-3 text-xs sm:flex-row sm:items-center">
                  <div class="space-y-0.5">
                    <p class="font-mono font-semibold text-[#1B1113]">
                      {{ ev.action }}
                      <span class="ml-1.5 rounded border border-[#DCE4EC] bg-[#F1F5F9] px-1.5 py-0.5 font-sans text-[10px] font-semibold uppercase text-[#334155]">
                        {{ ev.provider }}
                      </span>
                    </p>
                    <p class="font-mono text-[#6E5B5F]">
                      @if (ev.event_id) {
                        ID: {{ ev.event_id }}
                      }
                      @if (ev.ip_address) {
                        • IP: {{ ev.ip_address }}
                      }
                    </p>
                  </div>
                  <span class="shrink-0 font-mono text-[#6E5B5F]">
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
  readonly savingCortesia = signal(false);
  readonly savingEstado = signal(false);
  readonly togglingActivo = signal(false);
  readonly mostrarCortesia = signal(false);

  readonly negocioId = signal('');
  readonly detalle = signal<SuperAdminNegocioDetalle | null>(null);
  readonly planes = signal<Plan[]>([]);
  readonly auditoria = signal<BillingAuditEntry[]>([]);

  readonly formatPrecio = formatPrecio;
  readonly formatFechaCorta = formatFechaCorta;
  readonly formatFechaHoraLocal = formatFechaHoraLocal;

  readonly cortesiaForm = this.fb.nonNullable.group({
    planId: ['', Validators.required],
    monto: [0, [Validators.required, Validators.min(0)]],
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

      if (planes.length > 0 && !this.cortesiaForm.controls.planId.value) {
        this.cortesiaForm.patchValue({ planId: planes[0].id });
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

  async registrarCortesia(): Promise<void> {
    if (this.cortesiaForm.invalid) return;
    const raw = this.cortesiaForm.getRawValue();
    this.savingCortesia.set(true);
    try {
      await this.saApi.registrarPago(this.negocioId(), {
        planId: raw.planId,
        monto: Number(raw.monto),
        metodo: 'otro',
        referencia: raw.referencia.trim() || 'Cortesía / ajuste administrativo',
      });
      this.toast.success('Ajuste administrativo aplicado');
      this.cortesiaForm.controls.referencia.setValue('');
      this.mostrarCortesia.set(false);
      await this.load();
    } catch (err) {
      this.toast.error(getApiErrorMessage(err));
    } finally {
      this.savingCortesia.set(false);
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
        return 'bg-[#EAF6F1] text-[#0F6B4B] border border-[#B6DFD0]';
      case 'trial':
        return 'bg-[#EEF2F5] text-[#1C242B] border border-[#CBD5E1]';
      case 'vencida':
      case 'suspendida':
        return 'bg-[#5B0A14] text-[#FFE8EB]';
      default:
        return 'bg-[#F4EEED] text-[#524245] border border-[var(--af-border)]';
    }
  }
}
