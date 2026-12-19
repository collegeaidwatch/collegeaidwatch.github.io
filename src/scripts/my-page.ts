import { makeCalendar } from '../lib/calendar.ts';
import { loadText, readList, saveText, writeList, type MyList } from '../lib/mylist.ts';
import type { Round } from '../lib/schema.ts';
import { TONE, unresolved } from '../lib/tone.ts';
import { daysBetween, localToday, normalize, roundShort, type Row } from '../lib/tracker.ts';
import { count } from './count.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const { rows, words } = JSON.parse($('data').textContent!) as { rows: Row[]; words: Record<string, any> };
const bySlug = new Map(rows.map((r) => [r.slug, r]));
const known = (s: string) => bySlug.has(s);
const today = localToday();
const saved = readList(loadText(), known);
let shared: MyList | null = null;
const current = () => shared ?? saved;
const fill = (text: string, v: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k) => String(v[k]));

function make<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  Object.assign(el, props);
  el.append(...kids);
  return el;
}
const say = (text: string) => { $('said').textContent = text; };
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(words.dates, { timeZone: 'UTC', day: 'numeric', month: 'short' });
const upcoming = (row: Row, round: Round | '') => row.deadlines
  .filter((d) => d.date >= today && (!round || d.round === round)).sort((a, b) => a.date.localeCompare(b.date));

function item(row: Row, round: Round | '') {
  const dates = upcoming(row, round);
  const rounds = [...new Set(row.deadlines.map((d) => d.round))];
  const li = make('li', {}, make('a', { className: 'college', href: `${words.base}colleges/${row.slug}/` }, make('bdi', { textContent: row.name })),
    make('p', { className: 'state' }, make('span', { className: `tag ${row.reported ? 'wait' : TONE[row.status]}`, textContent: words.status[row.status] }), ...(row.reported ? [' ', make('span', { className: 'soft small', textContent: words.reported })] : [])));
  const list = make('ul', { className: 'dates' }, ...dates.map((d) => {
    const n = daysBetween(today, d.date);
    const left = words.reopen && d.date < words.reopen && row.status !== 'not_required' ? words.before : n === 0 ? words.today : n === 1 ? words.tomorrow : fill(words.days, { n });
    return make('li', {}, make('bdi', { textContent: roundShort(d.round) }), ' ', make('bdi', { textContent: day(d.date) }), ' ',
      make('span', { className: 'soft', textContent: d.for === 'all' ? left : `${left} · ${words[d.for]}` }));
  }));
  li.append(dates.length ? list : make('p', { className: 'soft small', textContent: row.deadlines.length ? words.noneLeft : words.noneKnown }));
  const actions = make('p', { className: 'row-actions no-print' });
  if (rounds.length > 1) {
    const select = make('select', { ariaLabel: fill(words.roundFor, { name: row.name }) }, new Option(words.allRounds, ''), ...rounds.map((r) => new Option(words.round[r], r)));
    select.value = round;
    select.addEventListener('change', () => { current().set(row.slug, select.value as Round | ''); keep(); li.parentElement!.querySelector<HTMLSelectElement>(`[data-slug="${row.slug}"] select`)?.focus(); });
    actions.append(select);
  }
  if (unresolved(row.status) || row.reported) actions.append(make('a', { href: `${words.base}email/?college=${row.slug}`, textContent: words.ask, ariaLabel: fill(words.askName, { name: row.name }) }));
  const remove = make('button', { type: 'button', className: 'quiet', textContent: words.remove, ariaLabel: fill(words.removeName, { name: row.name }) });
  remove.addEventListener('click', () => { current().delete(row.slug); keep(); say(fill(words.removed, { name: row.name })); $('add').focus(); });
  actions.append(remove);
  li.append(actions);
  li.dataset.slug = row.slug;
  return li;
}

function show() {
  const list = [...current()].map(([slug, round]) => ({ row: bySlug.get(slug)!, round }))
    .sort((a, b) => (upcoming(a.row, a.round)[0]?.date ?? '9').localeCompare(upcoming(b.row, b.round)[0]?.date ?? '9') || a.row.name.localeCompare(b.row.name, 'en'));
  $('list').replaceChildren(...list.map(({ row, round }) => item(row, round)));
  $('empty').hidden = list.length > 0;
  $('actions').hidden = list.length === 0;
  $<HTMLButtonElement>('calendar').disabled = !list.some(({ row, round }) => upcoming(row, round).length);
  $('shared').hidden = !shared;
}
function keep() {
  if (!shared && !saveText(writeList(saved))) say(words.notSaved);
  show();
}
function readLink() {
  const list = readList(decodeURIComponent(location.hash.slice(1)), known);
  shared = list.size ? list : null;
  show();
}

$('picker').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $<HTMLInputElement>('add');
  const typed = normalize(input.value);
  if (!typed) return;
  const matches = rows.filter((r) => typed.split(' ').every((w) => r.terms.includes(w)));
  const pick = rows.find((r) => normalize(r.name) === typed) ?? matches.find((r) => ` ${r.terms} `.includes(` ${typed} `) && matches.length === 1) ?? (matches.length === 1 ? matches[0] : undefined);
  if (!pick) return say(matches.length ? fill(words.several, { n: matches.length }) : words.noMatch);
  if (current().has(pick.slug)) say(fill(words.already, { name: pick.name }));
  else { current().set(pick.slug, ''); say(fill(words.added, { name: pick.name })); keep(); }
  input.value = '';
});
$('take').addEventListener('click', () => {
  for (const [slug, round] of shared ?? []) if (!saved.has(slug) || round) saved.set(slug, round);
  shared = null;
  history.replaceState(null, '', location.pathname);
  keep();
  say(words.taken);
});
$('calendar').addEventListener('click', () => {
  const events = [...current()].flatMap(([slug, round]) => {
    const row = bySlug.get(slug)!;
    return upcoming(row, round).map((d) => ({
      id: `${slug}-${d.round}-${d.for}`.toLowerCase(), date: d.date, url: `${location.origin}${words.base}colleges/${slug}/`,
      title: `${row.name}: ${words.round[d.round]} ${words.eventTitle}${d.for === 'all' ? '' : ` (${words[d.for]})`}`, note: words.eventNote,
    }));
  });
  const link = make('a', { href: URL.createObjectURL(new Blob([makeCalendar(events)], { type: 'text/calendar' })), download: 'aid-deadlines.ics' });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  say(words.downloaded);
  count('calendar-downloaded');
});
$('share').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}#${writeList(current())}`;
  try { await navigator.clipboard.writeText(url); say(words.copied); } catch { prompt(words.copyThis, url); }
});
$('printed').textContent = fill(words.printed, { date: new Date(`${today}T00:00:00Z`).toLocaleDateString(words.dates, { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }) });
$('print').addEventListener('click', () => print());
addEventListener('hashchange', readLink);
readLink();
