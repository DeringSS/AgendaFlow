import { useContext } from 'react';
import { AuthContext, type AuthContextValue } from './AuthProvider';

export function useSession(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useSession debe usarse dentro de <AuthProvider>');
  }
  return ctx;
}
