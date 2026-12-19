import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Clock, MapPin, Phone, Scissors, UserRound } from 'lucide-react';
import { supabase } from '@/shared/lib/supabase';
import { formatDuracion, formatPrecio } from '@/shared/utils/moneda';
import { Spinner } from '@/shared/components/ui/Spinner';
import { Card } from '@/shared/components/ui/Card';
import { Button } from '@/shared/components/ui/Button';
import { EmptyState } from '@/shared/components/ui/EmptyState';

interface PortalPayload {
  disponible: boolean;
  negocio: {
    id: string;
    slug: string;
    nombre: string;
    descripcion: string | null;
    logo_url: string | null;
    portada_url: string | null;
    whatsapp: string | null;
    direccion: string | null;
    google_maps_url: string | null;
    instagram: string | null;
    color_primario: string;
    moneda: string;
    zona_horaria: string;
    ventana_reserva_dias: number;
  };
  servicios: Array<{
    id: string;
    nombre: string;
    descripcion: string | null;
    duracion_min: number;
    precio: number;
  }>;
  profesionales: Array<{
    id: string;
    nombre: string;
    foto_url: string | null;
    bio: string | null;
    servicio_ids: string[];
  }>;
}

export function PortalNegocioPage() {
  const { slug = '' } = useParams();

  const { data, isLoading, error } = useQuery({
    queryKey: ['portal', slug],
    enabled: Boolean(slug),
    queryFn: async () => {
      const { data: payload, error: rpcError } = await supabase.rpc('obtener_portal', {
        p_slug: slug,
      });
      if (rpcError) throw rpcError;
      return payload as unknown as PortalPayload | null;
    },
  });

  if (isLoading) return <Spinner label="Cargando negocio..." />;

  if (error || !data) {
    return (
      <EmptyState
        icon={<AlertCircle className="h-10 w-10" />}
        title="Negocio no encontrado"
        description="Revisá que el enlace esté bien escrito o pedile al negocio su enlace actualizado."
      />
    );
  }

  const { negocio, disponible, servicios, profesionales } = data;

  return (
    <div style={{ ['--brand-primary' as string]: negocio.color_primario }} className="space-y-6">
      {/* Encabezado de marca */}
      <Card className="overflow-hidden p-0">
        <div
          className="px-6 py-8 text-white"
          style={{ backgroundColor: negocio.color_primario || '#0f172a' }}
        >
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-xl font-bold backdrop-blur">
              {negocio.logo_url ? (
                <img src={negocio.logo_url} alt={negocio.nombre} className="h-full w-full rounded-2xl object-cover" />
              ) : (
                negocio.nombre.charAt(0).toUpperCase()
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-bold tracking-tight">{negocio.nombre}</h1>
              {negocio.descripcion && (
                <p className="mt-1 text-sm text-white/85">{negocio.descripcion}</p>
              )}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-white/85">
            {negocio.direccion && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" />
                {negocio.direccion}
              </span>
            )}
            {negocio.whatsapp && (
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5" />
                {negocio.whatsapp}
              </span>
            )}
          </div>
        </div>

        {disponible && (
          <div className="flex flex-col gap-3 bg-white px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-600">Elegí tu servicio y reservá en menos de 1 minuto.</p>
            <Link to={`/b/${negocio.slug}/reservar`}>
              <Button className="w-full sm:w-auto">Agendar cita</Button>
            </Link>
          </div>
        )}
      </Card>

      {!disponible ? (
        <EmptyState
          icon={<AlertCircle className="h-10 w-10 text-amber-500" />}
          title="Reservas temporalmente no disponibles"
          description="Este negocio no está aceptando reservas en línea en este momento. Intentá comunicarte directamente por WhatsApp."
        />
      ) : (
        <>
          {/* Servicios */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-slate-900">
              <Scissors className="h-4 w-4" />
              <h2 className="text-lg font-bold">Servicios</h2>
            </div>

            {servicios.length === 0 ? (
              <EmptyState title="Sin servicios publicados" description="El negocio aún no ha agregado servicios." />
            ) : (
              <div className="space-y-3">
                {servicios.map((servicio) => (
                  <Card key={servicio.id} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900">{servicio.nombre}</h3>
                      {servicio.descripcion && (
                        <p className="mt-0.5 text-sm text-slate-600">{servicio.descripcion}</p>
                      )}
                      <div className="mt-2 flex items-center gap-3 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {formatDuracion(servicio.duracion_min)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                      <span className="text-base font-bold text-slate-900">
                        {formatPrecio(servicio.precio, negocio.moneda)}
                      </span>
                      <Link to={`/b/${negocio.slug}/reservar?servicio=${servicio.id}`}>
                        <Button size="sm" variant="outline">
                          Reservar
                        </Button>
                      </Link>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* Equipo */}
          {profesionales.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-slate-900">
                <UserRound className="h-4 w-4" />
                <h2 className="text-lg font-bold">Nuestro equipo</h2>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {profesionales.map((prof) => (
                  <Card key={prof.id} className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-700">
                      {prof.nombre
                        .split(' ')
                        .map((part) => part[0])
                        .slice(0, 2)
                        .join('')}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">{prof.nombre}</p>
                      {prof.bio && <p className="mt-0.5 text-xs text-slate-600">{prof.bio}</p>}
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
