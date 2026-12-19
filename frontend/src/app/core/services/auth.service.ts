import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../config/environment';
import type {
  AuthMeResponse,
  AuthUser,
  LoginResponse,
  Negocio,
  RegisterResponse,
  Suscripcion,
} from '../models/api.models';

const TOKEN_KEY = 'agendaflow_access_token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/auth`;

  readonly token = signal<string | null>(this.readToken());
  readonly user = signal<AuthUser | null>(null);
  readonly isSuperAdmin = signal(false);
  readonly negocio = signal<Negocio | null>(null);
  readonly suscripcion = signal<Suscripcion | null>(null);
  readonly negocioOperativo = signal(false);
  readonly loading = signal(false);
  readonly initialized = signal(false);

  readonly isAuthenticated = computed(() => Boolean(this.token() && this.user()));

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

  async loadMe(): Promise<AuthMeResponse | null> {
    if (!this.token()) return null;
    this.loading.set(true);
    try {
      const me = await firstValueFrom(this.http.get<AuthMeResponse>(`${this.baseUrl}/me`));
      this.user.set(me.user);
      this.isSuperAdmin.set(me.isSuperAdmin);
      this.negocio.set(me.negocio);
      this.suscripcion.set(me.suscripcion);
      this.negocioOperativo.set(me.negocioOperativo);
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

  logout(): void {
    this.saveToken(null);
    this.user.set(null);
    this.isSuperAdmin.set(false);
    this.negocio.set(null);
    this.suscripcion.set(null);
    this.negocioOperativo.set(false);
  }
}
