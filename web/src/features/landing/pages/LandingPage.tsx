import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck2, CheckCircle2, Clock, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import { supabase } from '@/shared/lib/supabase';
import { formatPrecio } from '@/shared/utils/moneda';
import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { Badge } from '@/shared/components/ui/Badge';

const features = [
  {
    icon: ShieldCheck,
    title: 'Portal aislado por negocio',
    description: 'Cada negocio recibe su enlace único (/b/tu-negocio). Tus clientes nunca ven a la competencia.',
  },
  {
    icon: Clock,
    title: 'Vos controlás el tiempo y el precio',
    description: 'Definís cada servicio con su duración exacta y descanso. El sistema solo muestra horas donde cabe.',
  },
  {
    icon: CalendarCheck2,
    title: 'Cero reservas dobles',
    description: 'Validación atómica en PostgreSQL con restricciones GiST: dos clientes jamás toman el mismo espacio.',
  },
  {
    icon: Smartphone,
    title: 'Reservas en 4 toques desde el celular',
    description: 'Tus clientes agendan sin descargar apps ni crear cuentas. Reciben un enlace único para gestionar su cita.',
  },
];

export function LandingPage() {
  const { data: planes } = useQuery({
    queryKey: ['planes-publicos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('planes')
        .select('id, codigo, nombre, precio, moneda, duracion_dias, max_profesionales')
        .eq('activo', true)
        .order('precio', { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  return (
    <div>
      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 text-center sm:pt-24">
        <div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs">
          <Sparkles className="h-3.5 w-3.5 text-sky-600" />
          14 días de prueba gratis · Ideal para barberías y salones
        </div>

        <h1 className="mx-auto max-w-3xl text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Llená tu agenda sin contestar mensajes todo el día
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600">
          Compartí un solo enlace en Instagram o WhatsApp. Tus clientes ven tus precios y horarios reales y reservan en segundos.
        </p>

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link to="/demo" className="w-full sm:w-auto">
            <Button size="lg" className="w-full">
              <Sparkles className="h-4 w-4" />
              Probar Demo en 1 clic
            </Button>
          </Link>
          <Link to="/b/barberia-el-patron" className="w-full sm:w-auto">
            <Button size="lg" variant="outline" className="w-full">
              Ver portal de ejemplo
            </Button>
          </Link>
        </div>
      </section>

      {/* Features */}
      <section className="border-y border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-10 text-center">
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">Pensado para la operación real</h2>
            <p className="mt-2 text-slate-600">Todo lo esencial, sin complicaciones innecesarias.</p>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(({ icon: Icon, title, description }) => (
              <Card key={title} className="space-y-3 border-slate-200/80 bg-slate-50/50">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-semibold text-slate-900">{title}</h3>
                <p className="text-sm leading-relaxed text-slate-600">{description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Planes */}
      <section className="mx-auto max-w-4xl px-4 py-16">
        <div className="mb-10 text-center">
          <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">Planes simples y transparentes</h2>
          <p className="mt-2 text-slate-600">Activación rápida por SINPE Móvil o transferencia.</p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          {(planes ?? []).map((plan) => (
            <Card key={plan.id} className="flex flex-col justify-between gap-6 p-6">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-slate-900">{plan.nombre}</h3>
                  {plan.codigo === 'anual' && <Badge tone="success">Ahorro</Badge>}
                </div>
                <p className="mt-4 text-3xl font-extrabold text-slate-900">
                  {formatPrecio(plan.precio, plan.moneda)}
                  <span className="text-sm font-normal text-slate-500">
                    {' '}
                    / {plan.duracion_dias >= 360 ? 'año' : 'mes'}
                  </span>
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-slate-600">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Portal público aislado con tu marca
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Hasta {plan.max_profesionales ?? 'múltiples'} profesionales
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Citas ilimitadas y agenda en tiempo real
                  </li>
                </ul>
              </div>
              <Link to="/registro" className="block">
                <Button variant={plan.codigo === 'anual' ? 'primary' : 'outline'} className="w-full">
                  Empezar prueba de 14 días
                </Button>
              </Link>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
