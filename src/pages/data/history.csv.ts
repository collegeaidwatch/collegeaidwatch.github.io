import type { APIRoute } from 'astro';
import { getColleges, getUpdates } from '../../lib/data.ts';
import { csv } from '../../lib/feed.ts';
export const GET: APIRoute = async () =>
  new Response(csv([['date', 'id', 'name', 'status', 'summary'], ...getUpdates(await getColleges()).map((u) => [u.date, u.slug, u.name, u.status, u.summary])]));
