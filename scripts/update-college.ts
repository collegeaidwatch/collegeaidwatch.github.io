import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parse, stringify } from 'yaml';
import { collegeSchema, type College } from '../src/lib/schema.ts';

export interface Change {
  slug: string; status: string; summary?: string; sourceUrl?: string; sourceTitle?: string; checkedBy: string; date: string;
  newDeadline?: string; rounds?: string; international?: string; internationalNote?: string; deadlines?: string;
  name?: string; state?: string; aidPage?: string; aidEmail?: string;
}
const list = (s = '') => s.split(/[,;]/).map((x) => x.trim()).filter(Boolean);

export function readDeadlines(text: string) {
  return list(text).map((item) => {
    const [round, date, who = 'all'] = item.split(/\s+/);
    return { round: round?.toUpperCase(), date, for: who };
  });
}

export function applyChange(old: Partial<College>, c: Change): College {
  const isPolicy = c.status !== 'unchecked' && c.status !== 'no_statement';
  const sources = c.sourceUrl ? [{ title: c.sourceTitle || `${c.name || old.name} statement`, url: c.sourceUrl }] : [];
  const next = {
    ...old,
    ...(c.name && { name: c.name }), ...(c.state && { state: c.state.toUpperCase() }),
    ...(c.aidPage && { aidPage: c.aidPage }), ...(c.aidEmail && { aidEmail: c.aidEmail }),
    status: c.status,
    summary: isPolicy ? (c.summary ?? '').trim() : '',
    sources: isPolicy ? sources : [],
    verification: c.status === 'unchecked' ? null : { type: c.checkedBy, date: c.date },
    rounds: isPolicy ? list(c.rounds).map((r) => r.toUpperCase()) : [],
    newDeadline: (isPolicy && c.newDeadline) || null,
    international: (isPolicy && c.international) || 'not_stated',
    internationalNote: c.internationalNote || null,
    deadlines: c.deadlines ? readDeadlines(c.deadlines) : old.deadlines,
    history: c.status === 'unchecked' ? old.history
      : [...(old.history ?? []), { date: c.date, status: c.status, summary: isPolicy ? (c.summary ?? '').trim() : '' }],
  };
  const result = collegeSchema.safeParse(next);
  if (!result.success) throw new Error(result.error.issues.map((i) => `${i.path.join('.') || 'entry'}: ${i.message}`).join('\n'));
  return result.data;
}

export function saveChange(c: Change, folder = 'src/data/colleges') {
  if (!/^[a-z0-9-]+$/.test(c.slug)) throw new Error('College code: use lowercase letters, numbers and hyphens, as in the page address.');
  const file = `${folder}/${c.slug}.yaml`;
  if (!existsSync(file) && !(c.name && c.state && c.aidPage)) throw new Error(`"${c.slug}" is not listed. Check the code, or fill in name, state and aid page to add a new college.`);
  const old = existsSync(file) ? parse(readFileSync(file, 'utf8')) : {};
  const next = applyChange(old, c);
  writeFileSync(file, stringify(next, { defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN', lineWidth: 0 }));
  return next;
}

if (import.meta.main) {
  const e = process.env;
  try {
    const saved = saveChange({
      slug: (e.COLLEGE ?? '').trim(), status: e.STATUS ?? '', summary: e.SUMMARY, sourceUrl: e.SOURCE_URL?.trim(), checkedBy: e.CHECKED_BY || 'official',
      date: e.DATE?.trim() || new Date().toISOString().slice(0, 10), newDeadline: e.NEW_DEADLINE?.trim(), rounds: e.ROUNDS, international: e.INTERNATIONAL,
      internationalNote: e.INTERNATIONAL_NOTE, deadlines: e.DEADLINES, name: e.NAME, state: e.STATE, aidPage: e.AID_PAGE?.trim(),
    });
    console.log(`Saved ${saved.name}: ${saved.status}`);
  } catch (error) {
    console.error(`Nothing was changed.\n${(error as Error).message}`);
    process.exit(1);
  }
}
