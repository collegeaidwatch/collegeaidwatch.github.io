export {};
interface Stats {
  since: string | null; visits: number; views: number;
  days: { day: string; visits: number; views: number }[];
  countries: { code: string; visits: number }[]; events: { name: string; n: number }[];
}
const $ = (id: string) => document.getElementById(id)!;
const box = $('numbers');
const { url, dates } = box.dataset as { url: string; dates: string };
const words = JSON.parse(box.dataset.words!) as Record<string, string>;
const num = (n: number) => n.toLocaleString(dates);
const date = (iso: string, style: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(dates, { timeZone: 'UTC', ...style });
const make = (tag: string, text = '') => Object.assign(document.createElement(tag), { textContent: text });
function line(name: string, n: number) {
  const row = make('div');
  row.append(make('dt', name), make('dd', num(n)));
  return row;
}
const names = new Intl.DisplayNames([dates], { type: 'region' });
const country = (code: string) => (code === 'XX' ? words.unknown! : names.of(code) ?? code);

try {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(String(r.status));
  const s = (await r.json()) as Stats;
  if (!s.since) $('state').textContent = words.none!;
  else {
    $('visits').textContent = num(s.visits);
    $('views').textContent = num(s.views);
    $('country-count').textContent = num(s.countries.filter((c) => c.code !== 'XX').length);
    $('countries').replaceChildren(...s.countries.map((c) => line(country(c.code), c.visits)));
    $('days').replaceChildren(...s.days.slice(-14).reverse().map((d) => {
      const row = make('tr');
      row.append(make('td', date(d.day, { month: 'short', day: 'numeric' })), make('td', num(d.visits)), make('td', num(d.views)));
      return row;
    }));
    $('events').replaceChildren(...s.events.map((e) => line(words[e.name] ?? e.name, e.n)));
    $('actions').hidden = !s.events.length;
    $('state').textContent = words.since!.replace('{date}', date(s.since, { month: 'long', day: 'numeric', year: 'numeric' }));
    box.hidden = false;
  }
} catch {
  $('state').textContent = words.error!;
}
