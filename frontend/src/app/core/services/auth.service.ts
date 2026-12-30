import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../config/environment';
import type {
  AuthMeResponse,
  AuthUser,
  LoginResponse,
  Negocio,
  NegocioResumen,
  Plan,
  PlanFeatureKey,
  RegisterResponse,
  Suscripcion,
  UsoPlan,
} from '../models/api.models';

const TOKEN_KEY = 'agendaflow_access_token';
const ACTIVE_NEGOCIO_KEY = 'agendaflow_active_negocio_id';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/auth`;

  readonly token = signal<string | null>(this.readToken());
  readonly user = signal<AuthUser | null>(null);
  readonly isSuperAdmin = signal(false);
  readonly miembro = signal<AuthMeResponse['miembro']>(null);
  readonly miProfesionalId = signal<string | null>(null);
  readonly negocios = signal<NegocioResumen[]>([]);
  readonly negocio = signal<Negocio | null>(null);
  readonly suscripcion = signal<Suscripcion | null>(null);
  readonly plan = signal<Plan | null>(null);
  readonly features = signal<Record<string, boolean>>({});
  readonly negocioOperativo = signal(false);
  readonly enPeriodoGracia = signal(false);
  readonly horasGraciaRestantes = signal(0);
  readonly uso = signal<UsoPlan>({ profesionalesActivos: 0, maxProfesionales: null });
  readonly loading = signal(false);
  readonly initialized = signal(false);

  readonly isAuthenticated = computed(() => Boolean(this.token() && this.user()));
  readonly rol = computed(() => this.miembro()?.rol ?? null);
  readonly esAdmin = computed(() => this.rol() === 'owner' || this.rol() === 'admin');
  readonly esProfesional = computed(() => this.rol() === 'profesional');
  readonly diasRestantes = computed(() => {
    const fin = this.suscripcion()?.fecha_fin;
    if (!fin) return 0;
    const diff = new Date(fin).getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  });
  readonly porVencer = computed(
    () =>
      this.negocioOperativo() &&
      !this.enPeriodoGracia() &&
      this.diasRestantes() > 0 &&
      this.diasRestantes() <= 5,
  );

  private readToken(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }

  private saveToken(token: string | null): void {
    this.token.set(token);
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      // ignore storage errors
    }
  }

  private readActiveNegocioId(): string | null {
    try {
      return localStorage.getItem(ACTIVE_NEGOCIO_KEY);
    } catch {
      return null;
    }
  }

  private saveActiveNegocioId(id: string | null): void {
    try {
      if (id) localStorage.setItem(ACTIVE_NEGOCIO_KEY, id);
      else localStorage.removeItem(ACTIVE_NEGOCIO_KEY);
    } catch {
      // ignore storage errors
    }
  }

  async ensureInitialized(): Promise<void> {
    if (this.initialized()) return;
    const existing = this.token();
    if (!existing) {
      this.initialized.set(true);
      return;
    }
    await this.loadMe();
    this.initialized.set(true);
  }

  async loadMe(negocioId?: string): Promise<AuthMeResponse | null> {
    if (!this.token()) return null;
    this.loading.set(true);
    try {
      const targetId = negocioId ?? this.readActiveNegocioId() ?? undefined;
      const params: Record<string, string> = targetId ? { negocioId: targetId } : {};
      const me = await firstValueFrom(
        this.http.get<AuthMeResponse>(`${this.baseUrl}/me`, { params }),
      );
      this.user.set(me.user);
      this.isSuperAdmin.set(me.isSuperAdmin);
      this.miembro.set(me.miembro ?? null);
      this.miProfesionalId.set(me.miProfesionalId ?? null);
      this.negocios.set(me.negocios ?? (me.negocio ? [{
        id: me.negocio.id,
        nombre: me.negocio.nombre,
        slug: me.negocio.slug,
        rol: me.miembro?.rol ?? 'owner',
        activo: me.negocio.activo,
      }] : []));
      this.negocio.set(me.negocio);
      this.saveActiveNegocioId(me.negocio?.id ?? null);
      this.suscripcion.set(me.suscripcion);
      this.plan.set(me.plan ?? null);
      this.features.set(me.features ?? {});
      this.negocioOperativo.set(me.negocioOperativo);
      this.enPeriodoGracia.set(Boolean(me.enPeriodoGracia));
      this.horasGraciaRestantes.set(me.horasGraciaRestantes ?? 0);
      this.uso.set(me.uso ?? { profesionalesActivos: 0, maxProfesionales: null });
      return me;
    } catch {
      this.logout();
      return null;
    } finally {
      this.loading.set(false);
    }
  }

  async login(email: string, password: string): Promise<AuthMeResponse | null> {
    const res = await firstValueFrom(
      this.http.post<LoginResponse>(`${this.baseUrl}/login`, { email, password }),
    );
    this.saveToken(res.accessToken);
    this.user.set(res.user);
    this.initialized.set(true);
    return this.loadMe();
  }

  async demoLogin(role: 'barbero' | 'superadmin'): Promise<AuthMeResponse | null> {
    const res = await firstValueFrom(
      this.http.post<LoginResponse>(`${this.baseUrl}/demo`, { role }),
    );
    this.saveToken(res.accessToken);
    this.user.set(res.user);
    this.initialized.set(true);
    return this.loadMe();
  }

  async register(nombreCompleto: string, email: string, password: string): Promise<RegisterResponse> {
    const res = await firstValueFrom(
      this.http.post<RegisterResponse>(`${this.baseUrl}/register`, {
        nombreCompleto,
        email,
        password,
      }),
    );
    if (res.accessToken && res.user) {
      this.saveToken(res.accessToken);
      this.user.set(res.user);
      this.initialized.set(true);
      await this.loadMe();
    }
    return res;
  }

  async switchNegocio(negocioId: string): Promise<AuthMeResponse | null> {
    this.saveActiveNegocioId(negocioId);
    return this.loadMe(negocioId);
  }

  tieneFeature(key: PlanFeatureKey): boolean {
    const map = this.features();
    if (Object.keys(map).length > 0) {
      return Boolean(map[key]);
    }
    const planFeatures = this.plan()?.features;
    if (planFeatures && Object.keys(planFeatures).length > 0) {
      return Boolean(planFeatures[key]);
    }
    return false;
  }

  logout(): void {
    this.saveToken(null);
    this.saveActiveNegocioId(null);
    this.user.set(null);
    this.isSuperAdmin.set(false);
    this.miembro.set(null);
    this.miProfesionalId.set(null);
    this.negocios.set([]);
    this.negocio.set(null);
    this.suscripcion.set(null);
    this.plan.set(null);
    this.features.set({});
    this.negocioOperativo.set(false);
    this.enPeriodoGracia.set(false);
    this.horasGraciaRestantes.set(0);
    this.uso.set({ profesionalesActivos: 0, maxProfesionales: null });
  }
}
