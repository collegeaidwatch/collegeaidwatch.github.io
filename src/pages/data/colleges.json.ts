import type { APIRoute } from 'astro';
import { getColleges, outage } from '../../lib/data.ts';
import { openRecord } from '../../lib/feed.ts';
export const GET: APIRoute = async ({ site }) => Response.json({
  version: 1, license: 'CC BY 4.0', credit: `College Aid Watch, ${site!.origin}`,
  note: 'Independent student project. Confirm every policy with the college.',
  built: new Date().toISOString().slice(0, 10), outage: { state: outage.state, reopen_expected: outage.reopenExpected, restored_on: outage.restoredOn, source: outage.officialUrl },
  colleges: (await getColleges()).map((c) => openRecord(c, site!.origin)),
});
