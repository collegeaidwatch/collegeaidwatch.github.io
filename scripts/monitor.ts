import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import { parse } from 'yaml';
import { WORTH_REVIEW, allowed, compare, pageLines, relevance } from '../src/lib/compare.ts';

setDefaultAutoSelectFamilyAttemptTimeout(4000);
const AGENT = 'CollegeAidWatchMonitor';
export interface Page { url: string; slug: string; name: string }
export interface Snapshot { lines: string[]; seen: string; failures: number }
export type State = Record<string, Snapshot>;
export interface Flag extends Page { score: number; added: string[]; removed: string[] }
export interface Result { checked: number; first: number; flags: Flag[]; minor: Flag[]; failed: { url: string; why: string }[]; blocked: string[] }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function listPages(folder = 'src/data/colleges'): Page[] {
  const pages = new Map<string, Page>();
  const official = parse(readFileSync('src/data/outage.yaml', 'utf8')).officialUrl as string;
  pages.set(official, { url: official, slug: 'college-board', name: 'College Board' });
  for (const file of readdirSync(folder)) {
    const c = parse(readFileSync(`${folder}/${file}`, 'utf8'));
    for (const url of [...(c.sources ?? []).map((s: { url: string }) => s.url), c.aidPage]) {
      if (!pages.has(url)) pages.set(url, { url, slug: file.replace('.yaml', ''), name: c.name });
    }
  }
  return [...pages.values()];
}

export async function checkPages(pages: Page[], state: State, opts = { agent: `${AGENT}/1.0 (+https://collegeaidwatch.github.io/guides/about/)`, gap: 3000, sites: 8 }): Promise<Result> {
  const result: Result = { checked: 0, first: 0, flags: [], minor: [], failed: [], blocked: [] };
  const today = new Date().toISOString().slice(0, 10);
  const get = (url: string) => fetch(url, { headers: { 'User-Agent': opts.agent }, signal: AbortSignal.timeout(20_000) });
  const queues = [...Map.groupBy(pages, (p) => new URL(p.url).origin)];

  async function site(origin: string, list: Page[]) {
    const fail = (p: Page, why: string) => {
      result.failed.push({ url: p.url, why });
      if (state[p.url]) state[p.url]!.failures++;
    };
    let robots = '';
    try {
      const r = await get(`${origin}/robots.txt`);
      if (r.ok) robots = (await r.text()).slice(0, 500_000);
      else if (r.status >= 500) return list.forEach((p) => fail(p, `robots.txt ${r.status}`));
    } catch { return list.forEach((p) => fail(p, 'no answer')); }
    for (const p of list) {
      const { pathname, search } = new URL(p.url);
      if (!allowed(robots, pathname + search, AGENT)) { result.blocked.push(p.url); continue; }
      await wait(opts.gap);
      try {
        const r = await get(p.url);
        if (!r.ok) { await r.body?.cancel(); fail(p, String(r.status)); if (r.status === 429) return; continue; }
        if (!/html/.test(r.headers.get('content-type') ?? '')) { await r.body?.cancel(); fail(p, 'not a web page'); continue; }
        const lines = pageLines((await r.text()).slice(0, 3_000_000));
        if (lines.join('').length < 200) { fail(p, 'no readable text'); continue; }
        result.checked++;
        const old = state[p.url];
        state[p.url] = { lines, seen: today, failures: 0 };
        if (!old) { result.first++; continue; }
        const { added, removed } = compare(old.lines, lines);
        if (!added.length && !removed.length) continue;
        const flag = { ...p, added, removed, score: relevance([...added, ...removed]) };
        (flag.score >= WORTH_REVIEW ? result.flags : result.minor).push(flag);
      } catch (e) { fail(p, (e as Error).name === 'TimeoutError' ? 'timed out' : 'no answer'); }
    }
  }
  await Promise.all(Array.from({ length: opts.sites }, async () => {
    for (let q = queues.pop(); q; q = queues.pop()) await site(...q);
  }));
  result.flags.sort((a, b) => b.score - a.score);
  return result;
}

const block = (lines: string[]) => lines.slice(0, 15).map((l) => `    ${l.slice(0, 300)}`).join('\n') + (lines.length > 15 ? `\n    (${lines.length - 15} more lines)` : '');
export const issueBody = (f: Flag) => [
  `Page: ${f.url}`, `College code: \`${f.slug}\`  |  Score: ${f.score}`,
  ...(f.added.length ? ['**New text**', block(f.added)] : []), ...(f.removed.length ? ['**Removed text**', block(f.removed)] : []),
  'Open the page and read it yourself. If the policy changed, run **Update college**. Then add the label `relevant` or `not-relevant` and close this issue.',
].join('\n\n');

export function precision(closed: { labels: { name: string }[] }[]) {
  const has = (l: string) => closed.filter((i) => i.labels.some((x) => x.name === l)).length;
  const good = has('relevant'), bad = has('not-relevant');
  return { good, bad, rate: good + bad ? good / (good + bad) : null };
}

if (import.meta.main) {
  const folder = 'monitor-state', file = `${folder}/pages.json`;
  mkdirSync(folder, { recursive: true });
  const state: State = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const pages = listPages();
  for (const url of Object.keys(state)) if (!pages.some((p) => p.url === url)) delete state[url];
  const before = structuredClone(state);
  const r = await checkPages(pages, state);
  const gh = (...args: string[]) => execFileSync('gh', args, { encoding: 'utf8' });
  let judged = '';
  if (process.env.GH_TOKEN) {
    for (const label of ['alert', 'relevant', 'not-relevant']) gh('label', 'create', label, '--force');
    for (const [n, f] of r.flags.entries()) {
      if (n >= 25) { state[f.url] = before[f.url]!; continue; }
      gh('issue', 'create', '--title', `[${f.score}] ${f.name}: page changed`, '--label', 'alert', '--body', issueBody(f));
    }
    const p = precision(JSON.parse(gh('issue', 'list', '--label', 'alert', '--state', 'closed', '--limit', '1000', '--json', 'labels')));
    judged = `| Alerts you judged | ${p.good + p.bad} |\n| Precision | ${p.rate === null ? 'no judged alerts yet' : `${Math.round(p.rate * 100)}% (${p.good} relevant, ${p.bad} not)`} |\n`;
  }
  writeFileSync(file, JSON.stringify(state));
  const report = `## Monitoring health\n\n| | |\n|---|---|\n| Run | ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC |\n| Pages checked | ${r.checked} of ${pages.length} |\n| Seen for the first time | ${r.first} |\n| Alerts | ${r.flags.length} |\n| Small changes ignored | ${r.minor.length} |\n| Not loaded | ${r.failed.length} |\n| Not allowed by robots.txt | ${r.blocked.length} |\n${judged}\n${
    r.failed.length ? `### Not loaded\nThese pages were not checked. Look at them yourself.\n\n${r.failed.map((f) => `- ${f.url} (${f.why}${(state[f.url]?.failures ?? 0) > 1 ? `, ${state[f.url]!.failures} runs in a row` : ''})`).join('\n')}\n` : ''}${
    r.blocked.length ? `### Not allowed by robots.txt\n${r.blocked.map((u) => `- ${u}`).join('\n')}\n` : ''}${
    r.minor.length ? `### Small changes ignored\n${r.minor.map((f) => `- ${f.url} (score ${f.score})`).join('\n')}\n` : ''}`;
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
}
