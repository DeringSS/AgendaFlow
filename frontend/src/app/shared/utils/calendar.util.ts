export interface CalendarEventOptions {
  title: string;
  startIso: string;
  endIso: string;
  location?: string | null;
  details?: string;
}

function toUtcStamp(iso: string): string {
  return new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

export function buildGoogleCalendarUrl(opts: CalendarEventOptions): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: opts.title,
    dates: `${toUtcStamp(opts.startIso)}/${toUtcStamp(opts.endIso)}`,
  });
  if (opts.location) params.set('location', opts.location);
  if (opts.details) params.set('details', opts.details);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function downloadIcsFile(opts: CalendarEventOptions & { filename: string }): void {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AgendaFlow//Reservas//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${Date.now()}@agendaflow.app`,
    `DTSTAMP:${toUtcStamp(new Date().toISOString())}`,
    `DTSTART:${toUtcStamp(opts.startIso)}`,
    `DTEND:${toUtcStamp(opts.endIso)}`,
    `SUMMARY:${escapeIcs(opts.title)}`,
  ];

  if (opts.location) lines.push(`LOCATION:${escapeIcs(opts.location)}`);
  if (opts.details) lines.push(`DESCRIPTION:${escapeIcs(opts.details)}`);

  lines.push('END:VEVENT', 'END:VCALENDAR');

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = opts.filename.endsWith('.ics') ? opts.filename : `${opts.filename}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildWhatsappUrl(whatsapp: string, message: string): string {
  const digits = whatsapp.replace(/[^0-9]/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
