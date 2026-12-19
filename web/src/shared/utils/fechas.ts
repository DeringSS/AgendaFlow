import { es } from 'date-fns/locale';
import { formatInTimeZone } from 'date-fns-tz';

export const ZONA_DEFAULT = 'America/Costa_Rica';

export function formatHoraLocal(iso: string, zonaHoraria = ZONA_DEFAULT): string {
  return formatInTimeZone(new Date(iso), zonaHoraria, 'h:mm a', { locale: es });
}

export function formatFechaLocal(iso: string, zonaHoraria = ZONA_DEFAULT): string {
  return formatInTimeZone(new Date(iso), zonaHoraria, "EEEE d 'de' MMMM", { locale: es });
}

export function formatFechaCorta(iso: string, zonaHoraria = ZONA_DEFAULT): string {
  return formatInTimeZone(new Date(iso), zonaHoraria, 'dd/MM/yyyy', { locale: es });
}

export function hoyEnZona(zonaHoraria = ZONA_DEFAULT): string {
  return formatInTimeZone(new Date(), zonaHoraria, 'yyyy-MM-dd');
}
