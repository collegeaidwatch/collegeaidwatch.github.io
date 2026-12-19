import { link, type Locale } from './index.ts';
import en from './pages/en.json';
import ar from './pages/ar.json';
import es from './pages/es.json';
import fr from './pages/fr.json';

const ALL: Record<Locale, typeof en> = { en, fr, ar, es };
export function pageText(locale: Locale) {
  const fill = (s: string, vars: Record<string, string | number> = {}) =>
    s.replace(/\{(\w+)\}/g, (whole, v) => String(({ base: link(locale, ''), ...vars } as Record<string, string | number>)[v as string] ?? whole));
  return { ...ALL[locale], fill };
}
