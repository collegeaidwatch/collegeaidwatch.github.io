const NOISE = /^(last (updated|modified|reviewed)\b.*|©.*|copyright\b.*|.*\ball rights reserved\b.*|.*\b(uses?|accept|manage) cookies\b.*|skip to .*|share( this)?( page)?|print( this)?( page)?|back to top|read more|learn more|(mon|tues|wednes|thurs|fri|satur|sun)day,? [a-z]+ \d{1,2}(, \d{4})?)$/i;
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', ndash: '-', mdash: '-', hellip: '...' };
const decode = (s: string) => s
  .replace(/&#(x?)([0-9a-f]+);/gi, (whole, x, n) => { const c = parseInt(n, x ? 16 : 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : whole; })
  .replace(/&(\w+);/g, (whole, n) => NAMED[n.toLowerCase()] ?? whole);

export function pageLines(html: string): string[] {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|template|svg|nav|header|footer|aside|iframe)\b[\s\S]*?<\/\1\s*>/gi, '\n')
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|tr|td|th|table|section|article|main|br|dt|dd|blockquote)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  const lines = decode(text).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l.length > 3 && !NOISE.test(l));
  return [...new Set(lines)];
}

export function compare(before: string[], after: string[]) {
  const old = new Set(before), now = new Set(after);
  return { added: after.filter((l) => !old.has(l)), removed: before.filter((l) => !now.has(l)) };
}

const WORDS: [RegExp, number][] = [
  [/\bcss profiles?\b|\bcss\/financial aid profile\b/i, 5], [/\boutage\b|\bsecurity (incident|breach)\b|\bunauthorized\b/i, 5],
  [/\bcollege board\b/i, 4], [/\bidoc\b/i, 4], [/\bdeadlines?\b/i, 3], [/\bextend(ed|ing)?\b|\bextension\b/i, 3],
  [/\blate\b|\bpenal(ty|ized?)\b|\bflexib/i, 2], [/\binternational\b/i, 1], [/\bfinancial aid\b|\bfafsa\b/i, 1],
  [/\b(jan|feb|mar|nov|dec)[a-z]*\.? \d{1,2}\b/i, 1],
];
export const relevance = (lines: string[]) => WORDS.reduce((sum, [word, points]) => sum + (lines.some((l) => word.test(l)) ? points : 0), 0);
export const WORTH_REVIEW = 3;

export function allowed(robots: string, path: string, agent: string): boolean {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let open = false;
  for (const raw of robots.split(/\r?\n/)) {
    const [, key, value] = raw.replace(/#.*/, '').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/) ?? [];
    if (!key) continue;
    if (/^user-agent$/i.test(key)) {
      if (!open) groups.push({ agents: [], rules: [] });
      groups.at(-1)!.agents.push(value!.toLowerCase());
      open = true;
    } else if (/^(dis)?allow$/i.test(key)) {
      open = false;
      if (value) groups.at(-1)?.rules.push({ allow: /^allow$/i.test(key), path: value });
    }
  }
  const named = groups.filter((g) => g.agents.includes(agent.toLowerCase()));
  const rules = (named.length ? named : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules);
  const fits = (rule: string) => new RegExp(`^${rule.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.*').replace(/\$(?!$)/g, '\\$')}`).test(path);
  const best = rules.filter((r) => fits(r.path)).sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))[0];
  return best?.allow ?? true;
}
