import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Plus } from 'lucide-react';
import { useSession } from '@/features/auth/useSession';
import { supabase } from '@/shared/lib/supabase';
import { formatHoraLocal, hoyEnZona } from '@/shared/utils/fechas';
import { formatPrecio } from '@/shared/utils/moneda';
import { Card } from '@/shared/components/ui/Card';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Spinner } from '@/shared/components/ui/Spinner';
import { EmptyState } from '@/shared/components/ui/EmptyState';

interface ResumenPanel {
  total: number;
  pendientes: number;
  confirmadas: number;
  completadas: number;
  canceladas: number;
  no_asistio: number;
  ingreso_estimado: number;
  ingreso_real: number;
}

const estadoBadge = (estado: string) => {
  switch (estado) {
    case 'confirmada':
      return <Badge tone="info">Confirmada</Badge>;
    case 'pendiente':
      return <Badge tone="warning">Pendiente</Badge>;
    case 'completada':
      return <Badge tone="success">Completada</Badge>;
    case 'no_asistio':
      return <Badge tone="danger">No asistió</Badge>;
    default:
      return <Badge tone="neutral">Cancelada</Badge>;
  }
};

export function PanelHoyPage() {
  const { negocio, negocioOperativo } = useSession();
  const hoy = hoyEnZona(negocio?.zona_horaria);

  const resumenQuery = useQuery({
    queryKey: ['resumen-panel', negocio?.id, hoy],
    enabled: Boolean(negocio?.id),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('resumen_panel', {
        p_negocio_id: negocio!.id,
        p_fecha: hoy,
      });
      if (error) throw error;
      return data as unknown as ResumenPanel;
    },
  });

  const proximasQuery = useQuery({
    queryKey: ['citas-proximas', negocio?.id],
    enabled: Boolean(negocio?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('citas')
        .select(
          'id, inicio_ts, fin_ts, estado, servicio_nombre_snapshot, precio_congelado, clientes(nombre, whatsapp), profesionales(nombre)',
        )
        .eq('negocio_id', negocio!.id)
        .gte('inicio_ts', new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString())
        .order('inicio_ts', { ascending: true })
        .limit(10);
      if (error) throw error;
      return data;
    },
  });

  if (resumenQuery.isLoading || proximasQuery.isLoading) {
    return <Spinner label="Cargando agenda..." />;
  }

  const resumen = resumenQuery.data;
  const citas = proximasQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Agenda de hoy</h1>
          <p className="text-sm text-slate-600">{hoy} · {negocio?.nombre}</p>
        </div>
        {negocioOperativo && (
          <Link to="/panel/citas/nueva">
            <Button>
              <Plus className="h-4 w-4" />
              Nueva cita
            </Button>
          </Link>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Citas hoy</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{resumen?.total ?? 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Confirmadas</p>
          <p className="mt-1 text-2xl font-bold text-sky-700">{resumen?.confirmadas ?? 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Completadas</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{resumen?.completadas ?? 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Ingreso estimado</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatPrecio(resumen?.ingreso_estimado ?? 0, negocio?.moneda)}
          </p>
        </Card>
      </div>

      {/* Próximas citas */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Próximas citas</h2>
        {citas.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="h-9 w-9" />}
            title="Sin citas próximas"
            description="Compartí el enlace de tu portal público para empezar a recibir reservas."
          />
        ) : (
          <div className="space-y-2.5">
            {citas.map((cita) => (
              <Card key={cita.id} className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      {formatHoraLocal(cita.inicio_ts, negocio?.zona_horaria)}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="font-medium text-slate-800">{cita.clientes?.nombre ?? 'Cliente'}</span>
                    {estadoBadge(cita.estado)}
                  </div>
                  <p className="text-sm text-slate-600">
                    {cita.servicio_nombre_snapshot} · con {cita.profesionales?.nombre ?? 'Profesional'}
                  </p>
                </div>
                <div className="text-sm font-semibold text-slate-900">
                  {formatPrecio(cita.precio_congelado, negocio?.moneda)}
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
