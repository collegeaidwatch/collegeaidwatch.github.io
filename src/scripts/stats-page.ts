export {};
interface Stats {
  since: string | null; visits: number; views: number;
}
const $ = (id: string) => document.getElementById(id)!;
const box = $('numbers');
const { url, dates } = box.dataset as { url: string; dates: string };
const words = JSON.parse(box.dataset.words!) as Record<string, string>;
const num = (n: number) => n.toLocaleString(dates);
const date = (iso: string, style: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(dates, { timeZone: 'UTC', ...style });

try {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(String(r.status));
  const s = (await r.json()) as Stats;
  if (!s.since) $('state').textContent = words.none!;
  else {
    $('visits').textContent = num(s.visits);
    $('views').textContent = num(s.views);
    $('state').textContent = words.since!.replace('{date}', date(s.since, { month: 'long', day: 'numeric', year: 'numeric' }));
    box.hidden = false;
  }
} catch {
  $('state').textContent = words.error!;
}
