import { ROUNDS, type Round } from './schema.ts';
export type MyList = Map<string, Round | ''>;

export function readList(text: string, known: (slug: string) => boolean): MyList {
  const list: MyList = new Map();
  for (const part of text.split(',').slice(0, 60)) {
    const [slug = '', round = ''] = part.trim().split('.');
    if (known(slug)) list.set(slug, (ROUNDS as readonly string[]).includes(round) ? (round as Round) : '');
  }
  return list;
}
export const writeList = (list: MyList) => [...list].map(([slug, round]) => (round ? `${slug}.${round}` : slug)).join(',');

const KEY = 'my-colleges';
export const loadText = () => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } };
export function saveText(text: string): boolean {
  try { if (text) localStorage.setItem(KEY, text); else localStorage.removeItem(KEY); return true; } catch { return false; }
}
