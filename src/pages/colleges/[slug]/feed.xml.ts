import type { APIRoute } from 'astro';
import { SITE_NAME } from '../../../config.ts';
import { translator } from '../../../i18n/index.ts';
import { getColleges, getUpdates, type Entry } from '../../../lib/data.ts';
import { rss } from '../../../lib/feed.ts';

export const getStaticPaths = async () => (await getColleges()).map((c) => ({ params: { slug: c.slug }, props: { c } }));
export const GET: APIRoute = ({ props, site }) => {
  const c = props.c as Entry;
  const t = translator('en');
  const page = `${site!.origin}/colleges/${c.slug}/`;
  return new Response(rss(`${c.name} | ${SITE_NAME}`, `${page}feed.xml`, page, getUpdates([c]).map((u) => ({ ...u, label: `${u.reported ? `${t('colleges.student')}: ` : ''}${t(`status.${u.status}`)}` })), site!.origin));
};
