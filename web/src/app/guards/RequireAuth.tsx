import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSession } from '@/features/auth/useSession';
import { Spinner } from '@/shared/components/ui/Spinner';

export function RequireAuth() {
  const { session, loading } = useSession();
  const location = useLocation();

  if (loading) return <Spinner fullScreen label="Verificando sesión..." />;
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  return <Outlet />;
}
