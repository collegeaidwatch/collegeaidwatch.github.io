import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';
import { deadlineAtRisk, extensionPassed, nextSteps, splitAnswer } from '../../src/lib/answer.ts';
import { collegeSchema, outageSchema, STATUSES } from '../../src/lib/schema.ts';

const today = '2026-12-19';
const outage = outageSchema.parse({ state: 'offline', announced: '2026-11-27', reopenExpected: '2027-01-15', restoredOn: null, updated: today, officialUrl: 'https://example.org/' });
const base = { status: 'no_penalty' as const, rounds: [], newDeadline: null, deadlines: [{ round: 'ED2' as const, date: '2027-01-05', for: 'all' as const }] };
const keys = (c: object) => nextSteps({ ...base, ...c }, outage, today).map((s) => s.key);

test('the answer is the first sentence, also for St. Olaf', () => {
  assert.deepEqual(splitAnswer('St. Olaf will not penalize families. Send the rest now.'), ['St. Olaf will not penalize families.', 'Send the rest now.']);
  assert.deepEqual(splitAnswer('You have until December 10. It may change.'), ['You have until December 10.', 'It may change.']);
  assert.deepEqual(splitAnswer('One sentence.'), ['One sentence.', '']);
});
test('a college that excuses late forms never gets a deadline warning or "ask"', () => {
  assert.equal(deadlineAtRisk(base, outage, today), false);
  assert.ok(!keys({}).includes('step.ask'));
  assert.equal(deadlineAtRisk({ ...base, status: 'no_statement' }, outage, today), true);
  assert.equal(deadlineAtRisk({ ...base, status: 'no_statement' }, { ...outage, state: 'restored' }, today), false);
});
test('an extension that ended or ends before reopening is not shown as settled', () => {
  assert.equal(extensionPassed({ status: 'extended', newDeadline: '2026-12-10' }, today), true);
  assert.equal(extensionPassed({ status: 'extended', newDeadline: today }, today), false);
  assert.equal(keys({ status: 'extended', newDeadline: '2026-12-10' })[0], 'step.ask');
  assert.equal(keys({ status: 'extended', newDeadline: '2027-01-05' })[0], 'step.askDate');
  assert.equal(keys({ status: 'extended', newDeadline: '2027-01-22' })[0], 'step.by');
});
test('a college that does not ask for the form never tells students to submit it', () => {
  assert.deepEqual(keys({ status: 'not_required' }), ['step.otherForms', 'step.ifAsked', 'step.intlForms']);
});
test('an unchecked college is not assumed to want the form', () => {
  assert.equal(keys({ status: 'unchecked' })[0], 'step.doesItAsk');
  assert.ok(!keys({ status: 'unchecked' }).includes('step.reopen'));
});
test('every status gives steps, and a limited statement says so', () => {
  for (const status of STATUSES) assert.ok(keys({ status }).length >= 2, status);
  assert.ok(keys({ rounds: ['ED'] }).includes('step.rounds'));
});
test('the real data does not contradict itself', () => {
  for (const file of readdirSync('src/data/colleges')) {
    const c = collegeSchema.parse(parse(readFileSync(`src/data/colleges/${file}`, 'utf8')));
    if (c.newDeadline) {
      assert.equal(c.status, 'extended', `${file}: a new deadline without an extension`);
      const month = new Date(`${c.newDeadline}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric' });
      assert.ok(c.summary.includes(month), `${file}: the summary and the new deadline differ`);
      for (const d of c.deadlines) if (c.rounds.includes(d.round)) assert.equal(d.date, c.newDeadline, `${file}: ${d.round} shows the old date`);
    }
    if (c.status === 'not_required') assert.deepEqual([c.rounds, c.newDeadline], [[], null], file);
    const last = c.history.at(-1);
    if (last) assert.deepEqual([last.status, last.summary], [c.status, c.summary], `${file}: the latest change differs from the policy`);
  }
});

test('a student report always asks the reader to confirm it', () => {
  const steps = nextSteps({ status: 'no_penalty', deadlines: [], newDeadline: null, rounds: [], verification: { type: 'student', date: '2026-12-19' } }, { state: 'offline', announced: '2026-11-27', reopenExpected: '2027-01-15', restoredOn: null, updated: '2026-12-19', officialUrl: 'https://example.org' }, '2026-12-19').map((s) => s.key);
  assert.equal(steps[0], 'step.confirm');
  assert.ok(!steps.includes('step.proof'));
});
