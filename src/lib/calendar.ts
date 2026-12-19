export interface CalendarEvent { id: string; date: string; title: string; note: string; url: string }

const escape = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
export function fold(line: string): string {
  const out: string[] = [];
  let part = '', size = 0;
  for (const char of line) {
    const bytes = new TextEncoder().encode(char).length;
    if (size + bytes > (out.length ? 74 : 75)) { out.push(part); part = ''; size = 0; }
    part += char; size += bytes;
  }
  return [...out, part].join('\r\n ');
}
const nextDay = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const compact = (iso: string) => iso.replaceAll('-', '');

export function makeCalendar(events: CalendarEvent[], now = new Date()): string {
  const stamp = `${now.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//College Aid Watch//Deadlines//EN', 'CALSCALE:GREGORIAN',
    ...events.flatMap((e) => [
      'BEGIN:VEVENT', `UID:${e.id}@collegeaidwatch`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(e.date)}`, `DTEND;VALUE=DATE:${compact(nextDay(e.date))}`,
      `SUMMARY:${escape(e.title)}`, `DESCRIPTION:${escape(e.note)}`, `URL:${e.url}`, 'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escape(e.title)}`, 'TRIGGER:-P3D', 'END:VALARM', 'END:VEVENT',
    ]),
    'END:VCALENDAR', '',
  ].map(fold).join('\r\n');
}
