import en from './en.json';
import ar from './ar.json';
import es from './es.json';
import fr from './fr.json';

export type Key = keyof typeof en;
export const LOCALES = {
  en: { name: 'English', dir: 'ltr', dates: 'en-US', reviewed: true, text: en },
  fr: { name: 'Français', dir: 'ltr', dates: 'fr-FR', reviewed: true, text: fr },
  ar: { name: 'العربية', dir: 'rtl', dates: 'ar-u-ca-gregory-nu-latn', reviewed: true, text: ar },
  es: { name: 'Español', dir: 'ltr', dates: 'es-US', reviewed: true, text: es },
} as const;
export type Locale = keyof typeof LOCALES;

const showDrafts = !!process.env.PREVIEW_LOCALES;
export const active = (Object.keys(LOCALES) as Locale[]).filter((l) => LOCALES[l].reviewed || showDrafts);
export const localePaths = () => active.map((l) => ({ params: { locale: l === 'en' ? undefined : l } }));
export const toLocale = (p?: string): Locale => (p && p in LOCALES ? (p as Locale) : 'en');
export const link = (l: Locale, path: string) => (l === 'en' ? path : `/${l}${path}`);

export function translator(l: Locale) {
  const own = LOCALES[l].text as Partial<Record<Key, string>>;
  return (key: Key, vars: Record<string, string | number> = {}) =>
    (own[key] ?? en[key]).replace(/\{(\w+)\}/g, (whole, v) => String(vars[v] ?? whole));
}
export const formatDate = (l: Locale, iso: string, style: 'long' | 'short' = 'long') =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(LOCALES[l].dates, {
    timeZone: 'UTC', day: 'numeric', month: style === 'long' ? 'long' : 'short', ...(style === 'long' ? { year: 'numeric' as const } : {}),
  });
