import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import en from '../src/i18n/en.json' with { type: 'json' };

export function message(slug: string, c: { name: string; status: string; summary: string; verification: { type: string } | null }, site = 'https://collegeaidwatch.github.io') {
  const label = en[`status.${c.status}` as keyof typeof en];
  return {
    content: `**${c.name}: ${label}**${c.verification?.type === 'student' ? ' (student-reported)' : ''}\n${c.summary ? `${c.summary}\n` : ''}${site}/colleges/${slug}/`,
    allowed_mentions: { parse: [] },
  };
}
if (import.meta.main) {
  const { DISCORD_WEBHOOK: hook, COLLEGE = '' } = process.env;
  if (!hook) console.log('No Discord webhook set, nothing posted.');
  else {
    const slug = COLLEGE.trim();
    if (!/^[a-z0-9-]+$/.test(slug)) throw new Error('Bad college code');
    const c = parse(readFileSync(`src/data/colleges/${slug}.yaml`, 'utf8'));
    if (['unchecked', 'no_statement', 'not_required'].includes(c.status)) console.log('Not a policy, nothing posted.');
    else {
      const r = await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(message(slug, c)) });
      if (!r.ok) { console.error(`Discord said ${r.status}`); process.exit(1); }
      console.log('Posted to Discord.');
    }
  }
}
