import { Navigate, Outlet } from 'react-router-dom';
import { useSession } from '@/features/auth/useSession';
import { Spinner } from '@/shared/components/ui/Spinner';

export function RequireSuperAdmin() {
  const { session, isSuperAdmin, loading } = useSession();

  if (loading) return <Spinner fullScreen label="Verificando permisos..." />;
  if (!session) return <Navigate to="/login" replace />;
  if (!isSuperAdmin) return <Navigate to="/panel" replace />;

  return <Outlet />;
}
