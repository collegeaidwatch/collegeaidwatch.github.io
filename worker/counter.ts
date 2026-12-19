export interface Env {
  SITE: string;
  DB: { prepare(sql: string): Statement; batch(list: Statement[]): Promise<unknown> };
  LIMIT?: { limit(o: { key: string }): Promise<{ success: boolean }> };
}
interface Statement { bind(...v: string[]): Statement; all<T>(): Promise<{ results: T[] }> }

const EVENTS = ['email-copied', 'email-opened', 'calendar-downloaded'];
const ADD = 'INSERT INTO counts (kind, name, n) VALUES (?, ?, 1) ON CONFLICT (kind, name) DO UPDATE SET n = n + 1';

export function totals(message: unknown, country: unknown, day: string): [kind: string, name: string][] {
  const m = (message ?? {}) as { path?: unknown; visit?: unknown; event?: unknown };
  if (typeof m.event === 'string') return EVENTS.includes(m.event) ? [['event', m.event]] : [];
  if (typeof m.path !== 'string' || !/^\/([a-z0-9-]{1,60}\/){0,3}$/.test(m.path)) return [];
  const list: [string, string][] = [['views', day], ['page', m.path]];
  if (m.visit === true) list.push(['visits', day], ['country', typeof country === 'string' && /^[A-Z]{2}$/.test(country) ? country : 'XX']);
  return list;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const headers = { 'Access-Control-Allow-Origin': env.SITE, Vary: 'Origin' };
    const { pathname } = new URL(request.url);
    try {
      if (request.method === 'GET' && pathname === '/stats') {
        const { results } = await env.DB.prepare('SELECT kind, name, n FROM counts ORDER BY n DESC, name').all<{ kind: string; name: string; n: number }>();
        const pick = (kind: string) => results.filter((r) => r.kind === kind).map(({ name, n }) => ({ name, n }));
        const sum = (kind: string) => pick(kind).reduce((t, r) => t + r.n, 0);
        const visits = new Map(pick('visits').map((r) => [r.name, r.n]));
        const days = pick('views').map((r) => ({ day: r.name, visits: visits.get(r.name) ?? 0, views: r.n })).sort((a, b) => a.day.localeCompare(b.day));
        return Response.json({
          since: days[0]?.day ?? null, visits: sum('visits'), views: sum('views'), days,
          countries: pick('country').map((r) => ({ code: r.name, visits: r.n })),
          pages: pick('page').slice(0, 50).map((r) => ({ path: r.name, views: r.n })),
          events: pick('event').map((r) => ({ name: r.name, n: r.n })),
        }, { headers: { ...headers, 'Cache-Control': 'public, max-age=300' } });
      }
      if (request.method !== 'POST' || pathname !== '/hit' || request.headers.get('Origin') !== env.SITE) return new Response(null, { status: 404, headers });
      const done = new Response(null, { status: 204, headers });
      if (env.LIMIT && !(await env.LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? '' })).success) return done;
      const text = (await request.text()).slice(0, 300);
      let message: unknown;
      try { message = JSON.parse(text); } catch { return done; }
      const country = (request as Request & { cf?: { country?: string } }).cf?.country;
      const list = totals(message, country, new Date().toISOString().slice(0, 10));
      if (list.length) await env.DB.batch(list.map((t) => env.DB.prepare(ADD).bind(...t)));
      return done;
    } catch {
      return new Response(null, { status: 503, headers });
    }
  },
};
