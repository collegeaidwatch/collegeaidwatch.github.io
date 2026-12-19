import type { Round, Status } from './schema.ts';

export interface Deadline { round: Round; date: string; for: 'all' | 'us' | 'international' }
export const roundShort = (r: Round) => (r === 'ED2' ? 'ED II' : r);
export interface Row { slug: string; name: string; terms: string; status: Status; deadlines: Deadline[]; updated: string; international: boolean; reported?: boolean }
export interface Filters { q: string; status: string; round: string; soon: boolean; international: boolean; sort: string }

export function localToday(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function nextDeadline(deadlines: Deadline[], today: string, round = ''): Deadline | null {
  return deadlines
    .filter((d) => d.date >= today && (!round || d.round === round))
    .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
}

export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase();
}

export function applyFilters(rows: Row[], f: Filters, today: string): Row[] {
  const words = normalize(f.q).split(' ').filter(Boolean);
  const kept = rows.filter((r) => {
    if (!words.every((w) => r.terms.includes(w))) return false;
    if (f.status && r.status !== f.status) return false;
    if (f.round && !r.deadlines.some((d) => d.round === f.round)) return false;
    if (f.international && !r.international) return false;
    if (f.soon) {
      const next = nextDeadline(r.deadlines, today, f.round);
      if (!next || daysBetween(today, next.date) > 7) return false;
    }
    return true;
  });
  const byName = (a: Row, b: Row) => a.name.localeCompare(b.name, 'en');
  if (f.sort === 'updated') return kept.sort((a, b) => b.updated.localeCompare(a.updated) || byName(a, b));
  if (f.sort === 'deadline') {
    const key = (r: Row) => nextDeadline(r.deadlines, today, f.round)?.date ?? '9999';
    return kept.sort((a, b) => key(a).localeCompare(key(b)) || byName(a, b));
  }
  return kept.sort(byName);
}
