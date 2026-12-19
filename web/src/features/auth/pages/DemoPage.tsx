import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ExternalLink, Scissors, ShieldCheck, Sparkles } from 'lucide-react';
import { supabase } from '@/shared/lib/supabase';
import { getErrorMessage } from '@/shared/lib/errors';
import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';

export function DemoPage() {
  const navigate = useNavigate();
  const [loadingRole, setLoadingRole] = useState<'demo' | 'admin' | null>(null);

  const loginAs = async (role: 'demo' | 'admin') => {
    setLoadingRole(role);
    const creds =
      role === 'demo'
        ? { email: 'demo@agendaflow.app', password: 'Demo1234!', target: '/panel' }
        : { email: 'admin@agendaflow.app', password: 'Admin1234!', target: '/superadmin' };

    const { error } = await supabase.auth.signInWithPassword({
      email: creds.email,
      password: creds.password,
    });
    setLoadingRole(null);

    if (error) {
      toast.error(getErrorMessage(error));
      return;
    }

    toast.success(role === 'demo' ? 'Sesión iniciada como Barbero Demo' : 'Sesión iniciada como Super-Admin');
    navigate(creds.target);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <div className="mb-10 text-center">
        <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
          <Sparkles className="h-3.5 w-3.5" />
          Acceso Demo en 1 clic
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Probá AgendaFlow sin registrarte</h1>
        <p className="mt-2 text-slate-600">
          Explorá los tres roles de la plataforma usando los datos de ejemplo de{' '}
          <strong className="text-slate-900">Barbería El Patrón</strong>.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        <Card className="flex flex-col justify-between gap-5">
          <div>
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Scissors className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">Barbero / Admin</h2>
            <p className="mt-1 text-sm text-slate-600">
              Agenda del día en vivo, servicios, barberos, horarios y enlace compartible.
            </p>
          </div>
          <Button loading={loadingRole === 'demo'} onClick={() => loginAs('demo')} className="w-full">
            Entrar como Barbero Demo
          </Button>
        </Card>

        <Card className="flex flex-col justify-between gap-5">
          <div>
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-sky-600 text-white">
              <ExternalLink className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">Cliente Final</h2>
            <p className="mt-1 text-sm text-slate-600">
              Portal público aislado de Barbería El Patrón. Sin login ni descargas.
            </p>
          </div>
          <Link to="/b/barberia-el-patron" className="block">
            <Button variant="secondary" className="w-full">
              Abrir portal de reservas
            </Button>
          </Link>
        </Card>

        <Card className="flex flex-col justify-between gap-5">
          <div>
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">Super-Admin</h2>
            <p className="mt-1 text-sm text-slate-600">
              Gestión global de negocios, planes, pagos manuales SINPE y suscripciones.
            </p>
          </div>
          <Button
            variant="outline"
            loading={loadingRole === 'admin'}
            onClick={() => loginAs('admin')}
            className="w-full"
          >
            Entrar como Super-Admin
          </Button>
        </Card>
      </div>
    </div>
  );
}
