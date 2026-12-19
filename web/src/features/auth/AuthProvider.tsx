import { createContext, useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/shared/lib/supabase';
import type { Database } from '@/shared/types/database.types';

export type NegocioRow = Database['public']['Tables']['negocios']['Row'];
export type MiembroRow = Database['public']['Tables']['miembros_negocio']['Row'];
export type SuscripcionRow = Database['public']['Tables']['suscripciones']['Row'];

export interface AuthContextValue {
  session: Session | null;
  user: User | null;
  isSuperAdmin: boolean;
  miembro: MiembroRow | null;
  negocio: NegocioRow | null;
  suscripcion: SuscripcionRow | null;
  negocioOperativo: boolean;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshContext: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [miembro, setMiembro] = useState<MiembroRow | null>(null);
  const [negocio, setNegocio] = useState<NegocioRow | null>(null);
  const [suscripcion, setSuscripcion] = useState<SuscripcionRow | null>(null);
  const [loading, setLoading] = useState(true);

  const loadUserContext = useCallback(async (userId: string) => {
    const [superAdminRes, miembroRes] = await Promise.all([
      supabase.from('super_admins').select('user_id').eq('user_id', userId).maybeSingle(),
      supabase
        .from('miembros_negocio')
        .select('*')
        .eq('user_id', userId)
        .eq('activo', true)
        .limit(1)
        .maybeSingle(),
    ]);

    setIsSuperAdmin(Boolean(superAdminRes.data));

    if (!miembroRes.data) {
      setMiembro(null);
      setNegocio(null);
      setSuscripcion(null);
      return;
    }

    setMiembro(miembroRes.data);

    const [negocioRes, suscripcionRes] = await Promise.all([
      supabase.from('negocios').select('*').eq('id', miembroRes.data.negocio_id).maybeSingle(),
      supabase
        .from('suscripciones')
        .select('*')
        .eq('negocio_id', miembroRes.data.negocio_id)
        .maybeSingle(),
    ]);

    setNegocio(negocioRes.data ?? null);
    setSuscripcion(suscripcionRes.data ?? null);
  }, []);

  const clearContext = useCallback(() => {
    setIsSuperAdmin(false);
    setMiembro(null);
    setNegocio(null);
    setSuscripcion(null);
  }, []);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      if (data.session?.user) {
        await loadUserContext(data.session.user.id);
      } else {
        clearContext();
      }
      if (active) setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) {
        setLoading(true);
        void loadUserContext(nextSession.user.id).finally(() => {
          if (active) setLoading(false);
        });
      } else {
        clearContext();
        setLoading(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [clearContext, loadUserContext]);

  const refreshContext = useCallback(async () => {
    if (session?.user) {
      await loadUserContext(session.user.id);
    }
  }, [loadUserContext, session?.user]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    clearContext();
  }, [clearContext]);

  const negocioOperativo = Boolean(
    negocio?.activo &&
      suscripcion &&
      (suscripcion.estado === 'trial' || suscripcion.estado === 'activa') &&
      new Date(suscripcion.fecha_fin).getTime() > Date.now(),
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        isSuperAdmin,
        miembro,
        negocio,
        suscripcion,
        negocioOperativo,
        loading,
        signOut,
        refreshContext,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
