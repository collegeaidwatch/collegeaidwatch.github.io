import type { APIRoute } from 'astro';
import { SITE_NAME } from '../config.ts';
import { translator } from '../i18n/index.ts';
import { getColleges, getUpdates, isNews } from '../lib/data.ts';
import { rss } from '../lib/feed.ts';

export const GET: APIRoute = async ({ site }) => {
  const t = translator('en');
  const base = site!.origin;
  const items = getUpdates(await getColleges()).filter((u) => isNews(u.status)).slice(0, 100).map((u) => ({ ...u, label: `${u.reported ? `${t('colleges.student')}: ` : ''}${t(`status.${u.status}`)}` }));
  return new Response(rss(SITE_NAME, `${base}/updates.xml`, `${base}/updates/`, items, base));
};
