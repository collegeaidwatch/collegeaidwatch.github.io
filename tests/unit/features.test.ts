import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { fold, makeCalendar } from '../../src/lib/calendar.ts';
import { allowed, compare, pageLines, relevance } from '../../src/lib/compare.ts';
import { csv, rss } from '../../src/lib/feed.ts';
import { readList, writeList } from '../../src/lib/mylist.ts';
import worker, { readReport, redact } from '../../worker/report.ts';
import { message } from '../../scripts/announce.ts';
import { checkPages, issueBody, precision, type State } from '../../scripts/monitor.ts';

test('a college list survives a link, and junk in a link is ignored', () => {
  const known = (s: string) => ['brown', 'yale'].includes(s);
  assert.equal(writeList(readList('brown.RD,yale', known)), 'brown.RD,yale');
  assert.equal(writeList(readList('<script>,brown.XX,nowhere,,yale.ED2', known)), 'brown,yale.ED2');
});
test('the calendar file follows the rules apps expect', () => {
  const file = makeCalendar([{ id: 'x-rd-all', date: '2026-12-31', title: 'Smith, Jones; College: é'.repeat(6), note: 'a\nb', url: 'https://example.org/' }], new Date('2026-12-18T10:20:30Z'));
  assert.match(file, /DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101\r\n/);
  assert.match(file, /DTSTAMP:20261218T102030Z/);
  assert.match(file, /Smith\\, Jones\\; College/);
  assert.match(file, /DESCRIPTION:a\\nb/);
  assert.ok(file.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
  assert.ok(!file.replaceAll('\r\n', '').includes('\n'));
  assert.equal(fold('é'.repeat(100)).replaceAll('\r\n ', ''), 'é'.repeat(100));
});
test('feeds and spreadsheets escape their contents', () => {
  const item = { slug: 'a', name: 'A & B', date: '2026-12-18', status: 'wait', summary: '<b>', label: 'Wait' };
  assert.match(rss('T', 's', 'p', [item], 'https://example.org'), /A &amp; B: Wait[\s\S]*&lt;b&gt;/);
  assert.equal(csv([['a"b', '=1+1', null]]), `"a""b","'=1+1",""\r\n`);
});
test('the monitor ignores page furniture and keeps real text', () => {
  const page = (body: string) => pageLines(`<nav><p>Menu item</p></nav><script>var a = "deadline"</script><main>${body}</main><footer><p>© 2026 X</p></footer>`);
  const old = page('<p>Apply by <b>January 5</b>.</p><p>Last updated Dec 1</p><p>Moved text</p>');
  assert.deepEqual(old, ['Apply by January 5 .', 'Moved text']);
  assert.deepEqual(compare(old, page('<p>Moved text</p><p>Last updated Dec 9</p><p>Apply by <b>January 5</b>.</p>')), { added: [], removed: [] });
  const change = compare(old, page('<p>Apply by <b>January 25</b>.</p><p>We will accept late CSS Profiles &amp; extend the deadline.</p><p>Moved text</p>'));
  assert.ok(relevance([...change.added, ...change.removed]) > 10);
  assert.equal(relevance(['Our team won the game']), 0);
});
test('robots.txt is followed', () => {
  const r = 'User-agent: *\nDisallow: /private\nDisallow: /*.pdf$\nAllow: /private/aid\n\nUser-agent: BadBot\nUser-agent: OurBot\nDisallow: /';
  assert.ok(allowed(r, '/aid', 'Other'));
  assert.ok(!allowed(r, '/private/x', 'Other'));
  assert.ok(allowed(r, '/private/aid/1', 'Other'));
  assert.ok(!allowed(r, '/a/b.pdf', 'Other'));
  assert.ok(allowed(r, '/a/b.pdf?x', 'Other'));
  assert.ok(!allowed(r, '/aid', 'OurBot'));
  assert.ok(allowed('', '/aid', 'OurBot'));
});
test('the monitor flags a policy change, not an outage of the site or a blocked page', async () => {
  let text = 'Submit the CSS Profile by January 5.', broken = false, open = 0, most = 0;
  const filler = `<p>${'About the aid office. '.repeat(15)}</p>`;
  const server = createServer(async (q, s) => {
    most = Math.max(most, ++open);
    await new Promise((r) => setTimeout(r, 5));
    open--;
    if (q.url === '/robots.txt') return s.end('User-agent: *\nDisallow: /secret');
    s.writeHead(broken ? 503 : 200, { 'content-type': 'text/html' }).end(q.url === '/empty' ? '<p>Loading</p>' : `${filler}<p>${text}</p>`);
  }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;
  const pages = ['/aid', '/secret', '/empty'].map((p) => ({ url: base + p, slug: 'x', name: 'X' }));
  const state: State = {};
  const run = () => checkPages(pages, state, { agent: 'test', gap: 1, sites: 4 });
  const first = await run();
  assert.deepEqual([first.checked, first.first, first.flags.length, first.blocked, first.failed[0]!.why], [1, 1, 0, [`${base}/secret`], 'no readable text']);
  broken = true;
  const down = await run();
  assert.equal(down.flags.length, 0);
  assert.equal(state[`${base}/aid`]!.failures, 1);
  assert.equal(state[`${base}/aid`]!.lines.length, 2, 'the old copy is kept');
  broken = false; text = 'We extended the CSS Profile deadline to January 25.';
  const changed = await run();
  assert.equal(changed.flags.length, 1);
  assert.match(issueBody(changed.flags[0]!), /New text\*\*\n\n    We extended[\s\S]*Removed text\*\*\n\n    Submit the CSS/);
  assert.equal((await run()).flags.length, 0, 'a change is flagged once');
  assert.equal(most, 1, 'never two requests to one site together');
  server.close();
});
test('precision counts only alerts someone judged', () => {
  const issue = (...l: string[]) => ({ labels: l.map((name) => ({ name })) });
  assert.deepEqual(precision([issue('alert', 'relevant'), issue('alert', 'relevant'), issue('alert', 'not-relevant'), issue('alert')]), { good: 2, bad: 1, rate: 2 / 3 });
  assert.equal(precision([]).rate, null);
});
test('a Discord post says when a report is unconfirmed and cannot ping', () => {
  const m = message('x', { name: 'X', status: 'extended', summary: '@everyone', verification: { type: 'student' } });
  assert.match(m.content, /X: Deadline extended\*\* \(student-reported\)/);
  assert.deepEqual(m.allowed_mentions, { parse: [] });
});

const report = (over: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ college: 'brown', date: '2026-12-17', text: 'We will accept late CSS Profiles.', link: '', ...over })) f.set(k, v);
  return f;
};
test('reports lose contact details and numbers but keep dates', () => {
  assert.equal(redact('Write to jo.x@mail.example.edu or (555) 010-0199, ID 20481234, SSN 000-12-3456, by 2027-01-15 or January 15, 2027.'),
    'Write to [email removed] or ([number removed], ID [number removed], SSN [number removed], by 2027-01-15 or January 15, 2027.');
  assert.equal(readReport(report({ college: 'a b' })), 'college');
  assert.equal(readReport(report({ date: '2026-10-01' })), 'date');
  assert.equal(readReport(report({ text: 'ok' })), 'text');
  assert.equal(readReport(report({ link: 'javascript:alert(1)' })), 'link');
  assert.equal(typeof readReport(report(), '2026-12-18'), 'object');
});
test('a report is filed only from our site, after the robot check', async () => {
  const env = { SITE: 'https://site.example', REPO: 'o/private', GITHUB_TOKEN: 't', TURNSTILE_SECRET: 's' };
  const real = globalThis.fetch;
  const calls: string[] = [];
  let human = false, filed = '';
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push(String(url));
    if (String(url).includes('turnstile')) return Response.json({ success: human });
    filed = String(init.body);
    return Response.json({}, { status: 201 });
  }) as typeof fetch;
  const send = async (origin: string, over = {}) => (await worker.fetch(new Request('https://w.example/', { method: 'POST', headers: { Origin: origin }, body: report(over) }), env)).status;
  try {
    assert.equal(await send('https://other.example'), 403);
    assert.equal(await send(env.SITE, { website: 'spam' }), 200);
    assert.deepEqual(calls, []);
    assert.equal(await send(env.SITE), 403);
    assert.equal(filed, '');
    human = true;
    assert.equal(await send(env.SITE, { text: 'Hello @someone, late forms are fine.' }), 200);
    assert.match(JSON.parse(filed).body, /\n    Hello @someone/);
    assert.equal(calls.at(-1), 'https://api.github.com/repos/o/private/issues');
  } finally { globalThis.fetch = real; }
});
