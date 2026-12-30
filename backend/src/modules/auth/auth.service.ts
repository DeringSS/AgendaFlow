import { Injectable } from '@nestjs/common';
import type { User } from '@supabase/supabase-js';
import { SupabaseService } from '../../config/supabase.service';
import { throwIfSupabaseError } from '../../common/filters/supabase-exception.filter';
import type { DemoLoginDto, LoginDto, RegisterDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(private readonly supabase: SupabaseService) {}

  async login(dto: LoginDto) {
    const { data, error } = await this.supabase.getAnonClient().auth.signInWithPassword({
      email: dto.email,
      password: dto.password,
    });
    throwIfSupabaseError(error);

    if (!data.session || !data.user) {
      throwIfSupabaseError({ message: 'Invalid login credentials' });
    }

    return {
      accessToken: data.session!.access_token,
      refreshToken: data.session!.refresh_token,
      user: {
        id: data.user!.id,
        email: data.user!.email,
        userMetadata: data.user!.user_metadata,
      },
    };
  }

  async register(dto: RegisterDto) {
    const { data, error } = await this.supabase.getAnonClient().auth.signUp({
      email: dto.email,
      password: dto.password,
      options: {
        data: { nombre_completo: dto.nombreCompleto },
      },
    });
    throwIfSupabaseError(error);

    return {
      accessToken: data.session?.access_token ?? null,
      refreshToken: data.session?.refresh_token ?? null,
      requiresEmailConfirmation: !data.session,
      user: data.user
        ? {
            id: data.user.id,
            email: data.user.email,
            userMetadata: data.user.user_metadata,
          }
        : null,
    };
  }

  async demoLogin(dto: DemoLoginDto) {
    const role = dto.role ?? 'barbero';
    const creds =
      role === 'superadmin'
        ? { email: 'admin@agendaflow.app', password: 'Admin1234!' }
        : { email: 'demo@agendaflow.app', password: 'Demo1234!' };

    return this.login(creds);
  }

  async getMe(user: User, accessToken: string) {
    const client = this.supabase.getUserClient(accessToken);

    const [superAdminRes, miembroRes] = await Promise.all([
      client.from('super_admins').select('user_id').eq('user_id', user.id).maybeSingle(),
      client
        .from('miembros_negocio')
        .select('*')
        .eq('user_id', user.id)
        .eq('activo', true)
        .limit(1)
        .maybeSingle(),
    ]);

    const isSuperAdmin = Boolean(superAdminRes.data);
    const miembro = miembroRes.data ?? null;

    if (!miembro) {
      return {
        user: { id: user.id, email: user.email, userMetadata: user.user_metadata },
        isSuperAdmin,
        miembro: null,
        miProfesionalId: null,
        negocio: null,
        suscripcion: null,
        plan: null,
        negocioOperativo: false,
        enPeriodoGracia: false,
        horasGraciaRestantes: 0,
        uso: { profesionalesActivos: 0, maxProfesionales: null },
      };
    }

    const [negocioRes, suscripcionRes, profCountRes, miProfRes] = await Promise.all([
      client.from('negocios').select('*').eq('id', miembro.negocio_id).maybeSingle(),
      client.from('suscripciones').select('*').eq('negocio_id', miembro.negocio_id).maybeSingle(),
      client
        .from('profesionales')
        .select('id', { count: 'exact', head: true })
        .eq('negocio_id', miembro.negocio_id)
        .eq('activo', true),
      client
        .from('profesionales')
        .select('id')
        .eq('negocio_id', miembro.negocio_id)
        .eq('user_id', user.id)
        .eq('activo', true)
        .maybeSingle(),
    ]);

    const negocio = negocioRes.data ?? null;
    const suscripcion = suscripcionRes.data ?? null;
    const planRes = suscripcion?.plan_id
      ? await client.from('planes').select('*').eq('id', suscripcion.plan_id).maybeSingle()
      : { data: null };
    const plan = planRes.data ?? null;

    const GRACE_MS = 48 * 60 * 60 * 1000;
    const now = Date.now();
    const finMs = suscripcion ? new Date(suscripcion.fecha_fin).getTime() : 0;

    const enPeriodoGracia = Boolean(
      negocio?.activo &&
        suscripcion?.estado === 'activa' &&
        finMs <= now &&
        finMs + GRACE_MS > now,
    );
    const horasGraciaRestantes = enPeriodoGracia
      ? Math.max(1, Math.ceil((finMs + GRACE_MS - now) / 3_600_000))
      : 0;
    const negocioOperativo = Boolean(
      negocio?.activo &&
        suscripcion &&
        ((suscripcion.estado === 'trial' && finMs > now) ||
          (suscripcion.estado === 'activa' && finMs + GRACE_MS > now)),
    );
    const maxProfesionales =
      plan?.max_profesionales ?? (suscripcion?.estado === 'trial' ? 7 : null);
    const profesionalesActivos = profCountRes.count ?? 0;

    return {
      user: { id: user.id, email: user.email, userMetadata: user.user_metadata },
      isSuperAdmin,
      miembro,
      miProfesionalId: miProfRes.data?.id ?? null,
      negocio,
      suscripcion,
      plan,
      negocioOperativo,
      enPeriodoGracia,
      horasGraciaRestantes,
      uso: { profesionalesActivos, maxProfesionales },
    };
  }
}
