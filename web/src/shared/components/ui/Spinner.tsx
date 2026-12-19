import { Loader2 } from 'lucide-react';

interface SpinnerProps {
  label?: string;
  fullScreen?: boolean;
}

export function Spinner({ label = 'Cargando...', fullScreen = false }: SpinnerProps) {
  return (
    <div
      className={[
        'flex flex-col items-center justify-center gap-3 text-slate-500',
        fullScreen ? 'min-h-screen' : 'py-12',
      ].join(' ')}
    >
      <Loader2 className="h-7 w-7 animate-spin text-slate-900" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}
