export interface Env { SITE: string; REPO: string; GITHUB_TOKEN: string; TURNSTILE_SECRET: string }
export interface Report { college: string; date: string; text: string; link: string }

export const redact = (s: string) => s
  .replace(/[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}/gi, '[email removed]')
  .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[number removed]')
  .replace(/\+?\d[\d\s().-]{8,}\d/g, (m) => (m.replace(/\D/g, '').length >= 9 && !/\d{4}-\d{2}-\d{2}/.test(m) ? '[number removed]' : m))
  .replace(/\b\d{6,}\b/g, '[number removed]');

export function readReport(f: FormData, today = new Date().toISOString().slice(0, 10)): Report | string {
  const get = (k: string, max: number) => { const v = f.get(k); return typeof v === 'string' ? v.trim().slice(0, max) : ''; };
  const r = { college: get('college', 80), date: get('date', 10), text: redact(get('text', 3000)), link: get('link', 300) };
  if (!/^[a-z0-9-]{2,}$/.test(r.college)) return 'college';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date) || Number.isNaN(Date.parse(r.date)) || r.date < '2026-11-26' || r.date > new Date(Date.parse(today) + 86_400_000).toISOString().slice(0, 10)) return 'date';
  if (r.text.length < 20) return 'text';
  if (r.link && !/^https:\/\/[^\s<>]+$/.test(r.link)) return 'link';
  return r;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const headers = { 'Access-Control-Allow-Origin': env.SITE, Vary: 'Origin' };
    const reply = (status: number, result: string) => Response.json({ result }, { status, headers });
    if (request.method !== 'POST' || request.headers.get('Origin') !== env.SITE) return reply(403, 'no');
    if (Number(request.headers.get('Content-Length') ?? 0) > 20_000) return reply(413, 'text');
    const form = await request.formData().catch(() => null);
    if (!form) return reply(400, 'form');
    if (form.get('website')) return reply(200, 'ok');
    const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: String(form.get('cf-turnstile-response') ?? '') }),
    }).then((r) => r.json() as Promise<{ success: boolean }>).catch(() => ({ success: false }));
    if (!check.success) return reply(403, 'robot');
    const r = readReport(form);
    if (typeof r === 'string') return reply(400, r);
    const quoted = r.text.split(/\r?\n/).map((l) => `    ${l}`).join('\n');
    const saved = await fetch(`https://api.github.com/repos/${env.REPO}/issues`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'college-aid-watch-report' },
      body: JSON.stringify({
        title: `Report: ${r.college} (${r.date})`, labels: ['report'],
        body: `College code: \`${r.college}\`\n\nReply received: ${r.date}\n\n${r.link ? `Link given, check it before opening:\n\n    ${r.link}\n\n` : ''}${quoted}\n\nUnconfirmed. If you publish it, use *student* for "checked_by" and write your own summary.`,
      }),
    }).catch(() => null);
    return saved?.ok ? reply(200, 'ok') : reply(502, 'down');
  },
};
