import { readFileSync, writeFileSync } from 'node:fs';
import { parse, stringify } from 'yaml';
import { outageSchema } from '../src/lib/schema.ts';

const file = 'src/data/outage.yaml';
const e = process.env;
const old = parse(readFileSync(file, 'utf8'));
const state = e.STATE || old.state;
const result = outageSchema.safeParse({
  ...old, state,
  reopenExpected: e.REOPEN_EXPECTED === 'none' ? null : e.REOPEN_EXPECTED?.trim() || old.reopenExpected,
  restoredOn: state === 'offline' ? null : e.RESTORED_ON?.trim() || old.restoredOn,
  updated: new Date().toISOString().slice(0, 10),
});
if (!result.success) {
  console.error(`Nothing was changed.\n${result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n')}`);
  process.exit(1);
}
const head = '# The banner on every page. Change it with the "Update banner" form on GitHub.\n# state: offline, restored or archived\n';
writeFileSync(file, head + stringify(result.data, { defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN' }));
console.log(`Banner saved: ${state}`);
