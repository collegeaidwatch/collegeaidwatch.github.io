import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';
import { collegeSchema, outageSchema } from '../../src/lib/schema.ts';
import { writeEmail } from '../../src/lib/email.ts';
import { applyFilters, daysBetween, localToday, nextDeadline, normalize, type Row } from '../../src/lib/tracker.ts';
import { readDeadlines, saveChange, type Change } from '../../scripts/update-college.ts';

const base = { name: 'Test College', state: 'NY', aidPage: 'https://aid.example.edu/' };
const good = { ...base, status: 'extended', summary: 'New date.', sources: [{ title: 'Notice', url: 'https://aid.example.edu/n' }], verification: { type: 'official', date: '2026-12-18' } };
const ok = (c: object) => collegeSchema.safeParse(c).success;

test('a policy needs a summary, a check and a source', () => {
  assert.ok(ok(good));
  assert.ok(!ok({ ...good, sources: [] }));
  assert.ok(!ok({ ...good, verification: null }));
  assert.ok(!ok({ ...good, summary: '' }));
  assert.ok(ok({ ...good, sources: [], verification: { type: 'email', date: '2026-12-18' } }), 'emails have no link');
});
test('an unchecked college cannot make a claim', () => {
  assert.ok(ok({ ...base, status: 'unchecked' }));
  assert.ok(!ok({ ...base, status: 'unchecked', summary: 'Accepts late forms' }));
});
test('bad dates and insecure links are refused', () => {
  assert.ok(!ok({ ...good, newDeadline: '2027-02-30' }));
  assert.ok(!ok({ ...good, aidPage: 'http://aid.example.edu/' }));
  assert.ok(!outageSchema.safeParse({ state: 'restored', announced: '2026-11-27', reopenExpected: null, restoredOn: null, updated: '2026-12-18', officialUrl: 'https://example.org/' }).success);
});
test('day counts ignore clock changes and time zones', () => {
  assert.equal(daysBetween('2027-03-13', '2027-03-15'), 2);
  assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(localToday(new Date(2027, 0, 5, 23, 59)), '2027-01-05');
});
const row = (slug: string, over: Partial<Row> = {}): Row => ({ slug, name: slug, terms: slug, status: 'unchecked', deadlines: [], updated: '', international: false, ...over });
const all = { q: '', status: '', round: '', soon: false, international: false, sort: '' };
const day = (date: string, round: 'ED2' | 'RD' = 'RD') => ({ round, date, for: 'all' as const });

test('the 7-day filter includes day 7 and today, not day 8 or yesterday', () => {
  const rows = [row('today', { deadlines: [day('2027-01-01')] }), row('seven', { deadlines: [day('2027-01-08')] }), row('eight', { deadlines: [day('2027-01-09')] }), row('past', { deadlines: [day('2026-12-31')] })];
  assert.deepEqual(applyFilters(rows, { ...all, soon: true }, '2027-01-01').map((r) => r.slug), ['seven', 'today']);
});
test('search ignores accents, case and punctuation', () => {
  assert.equal(normalize("  Saint  José's "), 'saint joses');
  assert.equal(applyFilters([row('x', { terms: normalize("Saint José's College") })], { ...all, q: 'st. jose'.replace('st.', 'saint') }, '2027-01-01').length, 1);
});
test('deadline sort puts colleges without a date last, and follows the chosen round', () => {
  const rows = [row('none'), row('late', { deadlines: [day('2027-02-01'), day('2027-01-20', 'ED2')] }), row('early', { deadlines: [day('2027-01-10'), day('2027-01-25', 'ED2')] })];
  assert.deepEqual(applyFilters(rows, { ...all, sort: 'deadline' }, '2027-01-01').map((r) => r.slug), ['early', 'late', 'none']);
  assert.deepEqual(applyFilters(rows, { ...all, sort: 'deadline', round: 'ED2' }, '2027-01-01').map((r) => r.slug), ['late', 'early']);
  assert.equal(nextDeadline([day('2026-12-01')], '2027-01-01'), null);
});
test('the email uses the right grammar and only what was given', () => {
  const blank = writeEmail({ college: '', firstName: '', round: '', applicant: '', deadline: '' }).body;
  assert.match(blank, /I am an applicant for fall 2027/);
  assert.match(writeEmail({ college: 'X', firstName: 'Sam', round: 'RD', applicant: 'us', deadline: '2027-02-01' }).body, /I am a Regular Decision applicant[\s\S]*February 1, 2027[\s\S]*Sam$/);
  assert.match(writeEmail({ college: 'X', firstName: '', round: '', applicant: 'international', deadline: '' }).body, /an international applicant[\s\S]*3\. Does/);
});
test('the update form saves a valid file, keeps history, and refuses bad input without writing', () => {
  const folder = mkdtempSync(join(tmpdir(), 'colleges-'));
  const add: Change = { slug: 'test', status: 'no_statement', checkedBy: 'official', date: '2026-12-18', ...base, deadlines: 'ed2 2027-01-05, RD 2027-02-01 international' };
  saveChange(add, folder);
  saveChange({ slug: 'test', status: 'extended', summary: 'It\'s "later": $(echo no)', sourceUrl: 'https://aid.example.edu/n', checkedBy: 'official', date: '2026-12-19', newDeadline: '2027-01-22', rounds: 'ed2' }, folder);
  const before = readFileSync(join(folder, 'test.yaml'), 'utf8');
  const saved = collegeSchema.parse(parse(before));
  assert.equal(saved.history.length, 2);
  assert.equal(saved.summary, 'It\'s "later": $(echo no)');
  assert.deepEqual(saved.deadlines, readDeadlines('ED2 2027-01-05, RD 2027-02-01 international'), 'empty deadlines keep the old ones');
  assert.throws(() => saveChange({ slug: 'test', status: 'extended', summary: 'No source', checkedBy: 'official', date: '2026-12-19' }, folder), /source link/);
  assert.equal(readFileSync(join(folder, 'test.yaml'), 'utf8'), before);
  assert.throws(() => saveChange({ ...add, slug: '../evil' }, folder), /College code/);
  assert.throws(() => saveChange({ slug: 'typo', status: 'no_statement', checkedBy: 'official', date: '2026-12-19' }, folder), /not listed/);
});
test('every published language has every text', () => {
  const source = readFileSync('src/i18n/index.ts', 'utf8');
  const en = Object.keys(JSON.parse(readFileSync('src/i18n/en.json', 'utf8')));
  for (const [, code] of source.matchAll(/^\s+(\w+): \{ name:.*reviewed: true/gm)) {
    const text = JSON.parse(readFileSync(`src/i18n/${code}.json`, 'utf8'));
    assert.deepEqual(en.filter((k) => !text[k]), [], `${code} is missing texts`);
  }
});
test('every language has the same text, placeholders and guides as English', () => {
  const load = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
  const shape = (v: unknown): unknown => typeof v === 'string' ? [...v.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join()
    : Array.isArray(v) ? v.map(shape) : Object.fromEntries(Object.entries(v as object).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, shape(x)]));
  for (const code of ['fr', 'ar', 'es']) {
    for (const dir of ['src/i18n', 'src/i18n/pages']) assert.deepEqual(shape(load(`${dir}/${code}.json`)), shape(load(`${dir}/en.json`)), `${dir}/${code}`);
    assert.deepEqual(readdirSync(`src/guides/${code}`).sort(), readdirSync('src/guides/en').sort());
  }
});
