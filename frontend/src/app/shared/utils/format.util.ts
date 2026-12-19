export function formatPrecio(monto: number, moneda = 'CRC'): string {
  try {
    return new Intl.NumberFormat('es-CR', {
      style: 'currency',
      currency: moneda.trim() || 'CRC',
      maximumFractionDigits: 0,
    }).format(monto);
  } catch {
    return `₡${Math.round(monto).toLocaleString('es-CR')}`;
  }
}

export function formatDuracion(minutos: number): string {
  if (minutos < 60) return `${minutos} min`;
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function formatHoraLocal(iso: string, zonaHoraria = 'America/Costa_Rica'): string {
  return new Intl.DateTimeFormat('es-CR', {
    timeZone: zonaHoraria,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(iso));
}

export function hoyEnZona(zonaHoraria = 'America/Costa_Rica'): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zonaHoraria,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

export function getApiErrorMessage(err: unknown, fallback = 'Ocurrió un error inesperado.'): string {
  if (err && typeof err === 'object' && 'error' in err) {
    const body = (err as { error?: { message?: string | string[] } }).error;
    if (Array.isArray(body?.message)) return body.message[0] ?? fallback;
    if (typeof body?.message === 'string') return body.message;
  }
  return fallback;
}
