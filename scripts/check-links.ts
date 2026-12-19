import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
setDefaultAutoSelectFamilyAttemptTimeout(4000);
const pages = readdirSync('dist', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.html'));
const outside = new Map<string, string>();
const broken: string[] = [];
let unchecked = 0;
const FAKE_404 = 'consumer.ftc.gov';
const SOCIAL = /^https:\/\/(www\.)?(instagram|facebook|x)\.com\//;
const skip = (url: string, why: unknown) => { unchecked++; console.log(`could not check ${url} (${why})`); };
for (const page of pages) {
  for (const [, raw] of readFileSync(`dist/${page}`, 'utf8').matchAll(/<a[^>]*?\shref="([^"]+)"/g)) {
    const href = raw!.replaceAll('&amp;', '&');
    if (href.startsWith('/')) {
      const path = href.split(/[?#]/)[0]!;
      if (!existsSync(`dist${path.endsWith('/') ? `${path}index.html` : path}`)) broken.push(`${page}: ${href}`);
    } else if (href.startsWith('https://') && !SOCIAL.test(href)) outside.set(href, page);
  }
}
console.log(`${pages.length} pages, ${outside.size} outside links`);
if (!process.argv.includes('--internal')) {
  async function check(urls: string[], last: boolean) {
    const queues = [...Map.groupBy(urls, (u) => new URL(u).host).values()];
    const again: string[] = [];
    await Promise.all(Array.from({ length: last ? 1 : 4 }, async () => {
      for (let q = queues.pop(); q; q = queues.pop()) for (const url of q) {
        try {
          const r = await fetch(url, { headers: { 'User-Agent': 'aid-link-check/1.0' }, signal: AbortSignal.timeout(12_000) });
          await r.body?.cancel();
          if ((r.status === 404 || r.status === 410) && new URL(url).host !== FAKE_404) broken.push(`${outside.get(url)}: ${url} (${r.status})`);
          else if (!r.ok) skip(url, r.status);
        } catch (e) {
          if (last) skip(url, (e as any).cause?.code ?? (e as Error).name);
          else again.push(url);
        }
      }
    }));
    return again;
  }
  const again = await check([...outside.keys()], false);
  if (again.length) await check(again, true);
}
if (broken.length) { console.error(`Broken links:\n${broken.join('\n')}`); process.exit(1); }
console.log(unchecked ? `No broken links found, but ${unchecked} could not be checked` : 'No broken links');
