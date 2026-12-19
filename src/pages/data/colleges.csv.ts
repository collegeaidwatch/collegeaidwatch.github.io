import type { APIRoute } from 'astro';
import { getColleges } from '../../lib/data.ts';
import { csv, openRecord } from '../../lib/feed.ts';
export const GET: APIRoute = async ({ site }) => {
  const rows = (await getColleges()).map((c) => openRecord(c, site!.origin)).map((r) => [
    r.id, r.name, r.state, r.status, r.summary, r.applies_to_rounds.join(' '), r.new_deadline, r.international,
    r.deadlines.map((d) => `${d.round} ${d.date} ${d.for}`).join('; '), r.verification, r.last_verified, r.sources.map((s) => s.url).join(' '), r.aid_page, r.aid_email, r.aid_phone, r.contact_page, r.page,
  ]);
  return new Response(csv([['id', 'name', 'state', 'status', 'summary', 'applies_to_rounds', 'new_deadline', 'international', 'deadlines', 'verification', 'last_verified', 'sources', 'aid_page', 'aid_email', 'aid_phone', 'contact_page', 'page'], ...rows]));
};
