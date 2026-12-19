import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { getColleges } from '../../lib/data.ts';
import { SITE_NAME } from '../../config.ts';

export async function getStaticPaths() {
  return [
    { params: { slug: 'default' }, props: { title: 'Will your college accept a late CSS Profile?' } },
    ...(await getColleges()).map((c) => ({ params: { slug: c.slug }, props: { title: c.name } })),
  ];
}
const escape = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
function lines(text: string, max: number) {
  return text.split(' ').reduce<string[]>((out, w) => {
    const last = out.at(-1);
    if (last !== undefined && `${last} ${w}`.length <= max) out[out.length - 1] = `${last} ${w}`;
    else out.push(w);
    return out;
  }, []);
}
export const GET: APIRoute = async ({ props, params }) => {
  const title = lines(props.title as string, 26);
  const sub = params.slug === 'default' ? 'Policies, official sources and dates for each college' : 'What it has said about late CSS Profiles, with the official source';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" font-family="Segoe UI, Noto Sans, DejaVu Sans, sans-serif">
    <rect width="1200" height="630" fill="#fff"/><rect width="1200" height="96" fill="#1b2126"/>
    <text x="72" y="61" font-size="34" font-weight="700" fill="#fff">${SITE_NAME}</text>
    ${title.map((l, i) => `<text x="72" y="${230 + i * 84}" font-size="70" font-weight="700" fill="#1b2126">${escape(l)}</text>`).join('')}
    <text x="72" y="${240 + title.length * 84}" font-size="33" fill="#515b63">${escape(sub)}</text>
    <text x="72" y="580" font-size="26" fill="#515b63">Independent student-run project. Not affiliated with College Board or any college.</text></svg>`;
  const png = await sharp(Buffer.from(svg)).png({ palette: true, colours: 32 }).toBuffer();
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
