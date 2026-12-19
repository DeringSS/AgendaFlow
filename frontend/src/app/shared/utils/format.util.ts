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

export function formatFechaCorta(iso: string, zonaHoraria = 'America/Costa_Rica'): string {
  return new Intl.DateTimeFormat('es-CR', {
    timeZone: zonaHoraria,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(iso));
}

export function formatFechaHoraLocal(iso: string, zonaHoraria = 'America/Costa_Rica'): string {
  return new Intl.DateTimeFormat('es-CR', {
    timeZone: zonaHoraria,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(iso));
}

export function formatFechaLargaLocal(iso: string, zonaHoraria = 'America/Costa_Rica'): string {
  return new Intl.DateTimeFormat('es-CR', {
    timeZone: zonaHoraria,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(iso));
}

export function formatFechaDiaCalendario(yyyyMmDd: string): {
  diaSemana: string;
  diaNum: string;
  mes: string;
} {
  // Usar mediodía UTC para evitar que UTC-6 corra la fecha al día anterior.
  const date = new Date(`${yyyyMmDd}T12:00:00Z`);
  return {
    diaSemana: new Intl.DateTimeFormat('es-CR', { timeZone: 'UTC', weekday: 'short' })
      .format(date)
      .replace('.', ''),
    diaNum: new Intl.DateTimeFormat('es-CR', { timeZone: 'UTC', day: 'numeric' }).format(date),
    mes: new Intl.DateTimeFormat('es-CR', { timeZone: 'UTC', month: 'short' })
      .format(date)
      .replace('.', ''),
  };
}

export function sumarDiasYyyyMmDd(yyyyMmDd: string, dias: number): string {
  const date = new Date(`${yyyyMmDd}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + dias);
  return date.toISOString().slice(0, 10);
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

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

export function normalizarWhatsappCR(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[\s\-()]/g, '').trim();
  if (!cleaned) return null;
  if (/^[0-9]{8}$/.test(cleaned)) {
    return `+506${cleaned}`;
  }
  return cleaned;
}

export function getApiErrorMessage(err: unknown, fallback = 'Ocurrió un error inesperado.'): string {
  if (err && typeof err === 'object' && 'error' in err) {
    const body = (err as { error?: { message?: string | string[] } }).error;
    if (Array.isArray(body?.message)) return body.message[0] ?? fallback;
    if (typeof body?.message === 'string') return body.message;
  }
  return fallback;
}
