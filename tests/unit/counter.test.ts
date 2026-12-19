import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import worker, { type Env } from '../../worker/counter.ts';

const SITE = 'https://site.example';
function setup(over: Partial<Env> = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync('worker/counter.sql', 'utf8'));
  const prepare = (sql: string, values: string[] = []): any => ({
    bind: (...v: string[]) => prepare(sql, v), all: async () => ({ results: db.prepare(sql).all(...values) }), run: () => db.prepare(sql).run(...values),
  });
  const env: Env = { SITE, DB: { prepare, batch: async (list) => (list as any[]).map((s) => s.run()) }, ...over };
  const hit = async (body: unknown, country: string | undefined = 'FR', headers: Record<string, string> = {}) => {
    const r = new Request('https://w.example/hit', { method: 'POST', headers: { Origin: SITE, 'User-Agent': 'Mozilla/5.0', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
    Object.defineProperty(r, 'cf', { value: { country } });
    return (await worker.fetch(r, env)).status;
  };
  const stats = async (): Promise<any> => (await worker.fetch(new Request('https://w.example/stats'), env)).json();
  return { env, hit, stats, rows: () => db.prepare('SELECT * FROM counts').all() as { kind: string; name: string; n: number }[] };
}

test('visits, page views and countries are counted', async () => {
  const c = setup();
  await c.hit({ path: '/', visit: true }); await c.hit({ path: '/', visit: true }, 'US'); await c.hit({ path: '/colleges/brown/', visit: false });
  const s = await c.stats();
  assert.deepEqual([s.visits, s.views, s.countries], [2, 3, [{ code: 'FR', visits: 1 }, { code: 'US', visits: 1 }]]);
  assert.deepEqual(s.pages[0], { path: '/', views: 2 });
});
test('nothing about the visitor is stored', async () => {
  const c = setup();
  await c.hit({ path: '/', visit: true, name: 'Zebediah' }, 'FR', { 'CF-Connecting-IP': '203.0.113.9', 'User-Agent': 'Mozilla/5.0 SecretAgent' });
  const saved = JSON.stringify(c.rows());
  for (const secret of ['203.0.113.9', 'SecretAgent', 'Zebediah']) assert.ok(!saved.includes(secret));
  assert.deepEqual(c.rows().map((r) => r.kind).sort(), ['country', 'page', 'views', 'visits']);
});
test('other sites, junk and floods add nothing', async () => {
  const c = setup();
  const ok = { path: '/', visit: true };
  assert.equal(await c.hit(ok, 'FR', { Origin: 'https://other.example' }), 404);
  for (const junk of ['junk', 'null', { path: '/<script>/' }, { path: 'https://evil.example' }, { event: 'x' }, {}]) assert.equal(await c.hit(junk), 204);
  assert.deepEqual(c.rows(), []);
  const full = setup({ LIMIT: { limit: async () => ({ success: false }) } });
  assert.equal(await full.hit(ok), 204);
  assert.deepEqual(full.rows(), []);
});
test('unknown countries and button counts stay separate', async () => {
  const c = setup();
  for (const country of ['T1', 'fr', '']) await c.hit({ path: '/', visit: true }, country);
  await c.hit({ event: 'email-copied' });
  const s = await c.stats();
  assert.deepEqual([s.countries, s.views, s.events], [[{ code: 'XX', visits: 3 }], 3, [{ name: 'email-copied', n: 1 }]]);
});
test('database trouble never crashes the counter', async () => {
  const c = setup();
  c.env.DB.batch = async () => { throw new Error('over the limit'); };
  assert.equal(await c.hit({ path: '/', visit: true }), 503);
});
