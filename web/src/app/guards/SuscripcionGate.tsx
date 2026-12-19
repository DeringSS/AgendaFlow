import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { useSession } from '@/features/auth/useSession';

export function SuscripcionGate({ children }: { children: ReactNode }) {
  const { negocioOperativo, suscripcion } = useSession();

  return (
    <div className="space-y-4">
      {!negocioOperativo && (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm font-semibold">Tu suscripción no está activa ({suscripcion?.estado ?? 'sin plan'})</p>
              <p className="text-xs text-amber-800">
                El panel está en modo solo lectura y las reservas públicas están pausadas. Tus datos siguen seguros.
              </p>
            </div>
          </div>
          <Link
            to="/panel/suscripcion"
            className="inline-flex shrink-0 items-center justify-center rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
          >
            Ver plan
          </Link>
        </div>
      )}
      {children}
    </div>
  );
}
