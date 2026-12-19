import { applyFilters, daysBetween, localToday, nextDeadline, roundShort, type Row } from '../lib/tracker.ts';

const form = document.querySelector<HTMLFormElement>('#filters')!;
const body = document.querySelector<HTMLElement>('#rows')!;
const words = JSON.parse(body.dataset.words!);
const today = localToday();
const items = new Map<string, HTMLElement>();
const rows: Row[] = [...body.querySelectorAll<HTMLElement>('tr')].map((tr) => {
  const row: Row = JSON.parse(tr.dataset.row!);
  items.set(row.slug, tr);
  return row;
});

function make(tag: string, text: string, className = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}

function showDeadline(row: Row, round: string) {
  const cell = items.get(row.slug)!.querySelector('.deadline')!;
  const next = nextDeadline(row.deadlines, today, round);
  cell.replaceChildren();
  if (!next) return;
  const days = daysBetween(today, next.date);
  const date = new Date(`${next.date}T00:00:00Z`).toLocaleDateString(words.dates, { timeZone: 'UTC', day: 'numeric', month: 'short' });
  const when = make('span', '', 'when');
  when.append(make('bdi', roundShort(next.round)), ' ', make('bdi', date));
  const note = words.reopen && next.date < words.reopen ? words.before
    : days === 0 ? words.today : days === 1 ? words.tomorrow : words.days.replace('{n}', String(days));
  cell.append(when, ' ', make('span', note, 'left'));
  if (next.for !== 'all') cell.append(' ', make('span', words[next.for], 'left'));
}

function update(save = true) {
  const data = new FormData(form);
  const get = (k: string) => String(data.get(k) ?? '');
  const shown = applyFilters(rows, { q: get('q'), status: get('status'), round: get('round'), soon: !!get('soon'), international: !!get('intl'), sort: get('sort') }, today);
  const visible = new Set(shown.map((r) => r.slug));
  items.forEach((tr, slug) => { tr.hidden = !visible.has(slug); });
  shown.forEach((r) => { showDeadline(r, get('round')); body.append(items.get(r.slug)!); });
  document.querySelector('#count')!.textContent = words.count.replace('{n}', String(shown.length)).replace('{total}', String(rows.length));
  document.querySelector<HTMLElement>('#empty')!.hidden = shown.length > 0;
  const query = new URLSearchParams([...data].filter(([, v]) => v) as [string, string][]).toString();
  document.querySelector<HTMLElement>('#clear')!.hidden = !query;
  if (save) history.replaceState(null, '', query ? `?${query}` : location.pathname);
}

for (const [key, value] of new URLSearchParams(location.search)) {
  const field = form.elements.namedItem(key);
  if (field instanceof HTMLInputElement && field.type === 'checkbox') field.checked = true;
  else if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) field.value = value;
  if (key !== 'q' && value) form.querySelector('details')!.open = true;
}
form.addEventListener('input', () => update());
form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('reset', () => setTimeout(update));
update(false);
