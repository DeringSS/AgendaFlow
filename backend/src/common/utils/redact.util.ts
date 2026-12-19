const SENSITIVE_KEY_PATTERN =
  /authorization|signature|apikey|api_key|secret|token|password|whatsapp|email|card_number|cvv|pan/i;

/**
 * Capa 9: Redacción de datos sensibles antes de escribir en logs de servidor.
 */
export function redactSensitive(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map((item) => redactSensitive(item));
  if (typeof value !== 'object') return value;

  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      clean[key] = '[REDACTED]';
    } else if (typeof val === 'object' && val !== null) {
      clean[key] = redactSensitive(val);
    } else {
      clean[key] = val;
    }
  }
  return clean;
}
