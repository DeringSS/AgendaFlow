import { Navigate, Outlet } from 'react-router-dom';
import { useSession } from '@/features/auth/useSession';
import { Spinner } from '@/shared/components/ui/Spinner';

export function RequireNegocio() {
  const { negocio, isSuperAdmin, loading } = useSession();

  if (loading) return <Spinner fullScreen label="Cargando negocio..." />;
  if (!negocio) {
    return <Navigate to={isSuperAdmin ? '/superadmin' : '/onboarding'} replace />;
  }

  return <Outlet />;
}
