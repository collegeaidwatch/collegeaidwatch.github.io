import type { Entry } from './data.ts';
export interface Change { slug: string; name: string; date: string; status: string; summary: string; label: string }

const xml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export function rss(title: string, self: string, page: string, items: Change[], site: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>${xml(title)}</title><link>${page}</link><atom:link href="${self}" rel="self" type="application/rss+xml"/>
<description>What colleges have said about late CSS Profiles. Always confirm with the college.</description><language>en</language>
${items.map((i) => `<item><title>${xml(`${i.name}: ${i.label}`)}</title><link>${site}/colleges/${i.slug}/</link><guid isPermaLink="false">${i.slug}-${i.date}-${i.status}</guid><pubDate>${new Date(`${i.date}T12:00:00Z`).toUTCString()}</pubDate><description>${xml(i.summary || i.label)}</description></item>`).join('\n')}
</channel></rss>
`;
}
export const csv = (rows: (string | null)[][]) =>
  rows.map((r) => r.map((v) => `"${(v ?? '').replace(/^([=+\-@\t])/, "'$1").replaceAll('"', '""')}"`).join(',')).join('\r\n') + '\r\n';

export const openRecord = (c: Entry, site: string) => ({
  id: c.slug, name: c.name, state: c.state, page: `${site}/colleges/${c.slug}/`,
  status: c.status, summary: c.summary || null, applies_to_rounds: c.rounds, new_deadline: c.newDeadline,
  international: c.international, international_note: c.internationalNote, deadlines: c.deadlines,
  verification: c.verification?.type ?? null, last_verified: c.verification?.date ?? null,
  sources: c.sources, aid_page: c.aidPage, aid_email: c.aidEmail, aid_phone: c.phone, contact_page: c.contactPage, history: c.history,
});
