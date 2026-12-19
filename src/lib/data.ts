import { getCollection } from 'astro:content';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { outageSchema, type College, type Status } from './schema.ts';
import { normalize, type Row } from './tracker.ts';

export const outage = outageSchema.parse(parse(readFileSync('src/data/outage.yaml', 'utf8')));
export type Entry = College & { slug: string };

export async function getColleges(): Promise<Entry[]> {
  const all = (await getCollection('colleges')).map((c) => ({ ...c.data, slug: c.id }));
  return all.sort((a, b) => a.name.localeCompare(b.name, 'en'));
}
export const toRow = (c: Entry): Row => ({
  slug: c.slug, name: c.name, status: c.status, deadlines: c.deadlines,
  terms: normalize([c.name, ...c.aliases, c.slug].join(' ')),
  updated: c.verification?.date ?? '', reported: c.verification?.type === 'student', international: c.international !== 'not_stated' || !!c.internationalNote,
});
export function getStats(all: Entry[]) {
  const count = (...s: Status[]) => all.filter((c) => c.verification?.type !== 'student' && s.includes(c.status)).length;
  const dates = all.map((c) => c.verification?.date ?? '').sort();
  return {
    listed: all.length, checked: all.filter((c) => c.verification && c.verification.type !== 'student').length,
    flexible: count('accepting_late', 'no_penalty'), extended: count('extended'),
    none: count('no_statement', 'acknowledged'), notRequired: count('not_required'), updated: dates.at(-1) ?? '',
  };
}
export const getUpdates = (all: Entry[]) => all
  .flatMap((c) => c.history.map((h, i) => ({ ...h, slug: c.slug, name: c.name, reported: c.verification?.type === 'student' && i === c.history.length - 1 })))
  .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name, 'en'));
export const isNews = (s: Status) => !['not_required', 'no_statement', 'unchecked'].includes(s);
