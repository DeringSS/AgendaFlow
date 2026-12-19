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
