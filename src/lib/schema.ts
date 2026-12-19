import { z } from 'astro/zod';

export const STATUSES = [
  'accepting_late', 'no_penalty', 'extended', 'wait', 'alternative',
  'unchanged', 'other', 'acknowledged', 'no_statement', 'not_required', 'unchecked',
] as const;
export type Status = (typeof STATUSES)[number];

export const ROUNDS = ['ED', 'ED2', 'EA', 'REA', 'RD'] as const;
export type Round = (typeof ROUNDS)[number];

const isoDate = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD, in quotes')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
  }, 'This date does not exist');
const httpsUrl = z.string().regex(/^https:\/\/\S+$/, 'Use a full https:// link');

export const collegeSchema = z.object({
  name: z.string().min(2),
  aliases: z.array(z.string()).default([]),
  state: z.string().length(2),
  aidPage: httpsUrl,
  aidEmail: z.string().regex(/^\S+@\S+\.\S+$/).nullable().default(null),
  phone: z.string().regex(/^\d{3}-\d{3}-\d{4}$/, 'Use 555-555-5555').nullable().default(null),
  contactPage: httpsUrl.nullable().default(null),
  social: z.array(z.object({ name: z.enum(['Instagram', 'Facebook', 'X', 'YouTube', 'LinkedIn', 'TikTok']), url: httpsUrl })).default([]),
  contactChecked: isoDate.nullable().default(null),
  officeClosed: z.string().nullable().default(null),
  status: z.enum(STATUSES),
  summary: z.string().max(320).default(''),
  sources: z.array(z.object({ title: z.string().min(1), url: httpsUrl })).default([]),
  verification: z.object({
    type: z.enum(['official', 'email', 'student']),
    date: isoDate,
  }).nullable().default(null),
  rounds: z.array(z.enum(ROUNDS)).default([]),
  newDeadline: isoDate.nullable().default(null),
  international: z.enum(['included', 'excluded', 'not_stated']).default('not_stated'),
  internationalNote: z.string().nullable().default(null),
  deadlines: z.array(z.object({
    round: z.enum(ROUNDS),
    date: isoDate,
    for: z.enum(['all', 'us', 'international']).default('all'),
  })).default([]),
  history: z.array(z.object({ date: isoDate, status: z.enum(STATUSES), summary: z.string().default('') })).default([]),
}).superRefine((c, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: 'custom', message });
  if (c.status === 'unchecked') {
    if (c.summary || c.verification) fail('An unchecked college cannot carry a summary or a verification.');
    return;
  }
  if (!c.verification) fail('Say how and when this status was checked (verification).');
  if (c.status === 'no_statement') return;
  if (!c.summary) fail('A policy status needs a summary.');
  if (c.verification?.type === 'official' && c.sources.length === 0) fail('An official status needs at least one source link.');
});
export type College = z.infer<typeof collegeSchema>;

export const outageSchema = z.object({
  state: z.enum(['offline', 'restored', 'archived']),
  announced: isoDate,
  reopenExpected: isoDate.nullable(),
  restoredOn: isoDate.nullable(),
  updated: isoDate,
  officialUrl: httpsUrl,
}).refine((o) => o.state === 'offline' || o.restoredOn, 'Add restoredOn when the form is back.');
export type Outage = z.infer<typeof outageSchema>;
