import type { Key } from '../i18n/index.ts';
import type { College, Outage, Status } from './schema.ts';
export interface Step { key: Key; vars?: { date?: string; rounds?: College['rounds'] } }

export function splitAnswer(summary: string): [string, string] {
  const at = summary.search(/(?<=(?:[^.\s]{3}|\d)\.)\s+(?=[A-Z])/);
  return at < 0 ? [summary, ''] : [summary.slice(0, at), summary.slice(at).trim()];
}
export const extensionPassed = (c: Pick<College, 'status' | 'newDeadline'>, today: string) =>
  c.status === 'extended' && !!c.newDeadline && c.newDeadline < today;

const FINE: Status[] = ['accepting_late', 'no_penalty'];
export function deadlineAtRisk(c: Pick<College, 'status' | 'deadlines'>, outage: Outage, today: string): boolean {
  return outage.state === 'offline' && !!outage.reopenExpected && ![...FINE, 'not_required'].includes(c.status)
    && c.deadlines.some((d) => d.date >= today && d.date < outage.reopenExpected!);
}
export function nextSteps(c: Pick<College, 'status' | 'deadlines' | 'newDeadline' | 'rounds'> & Partial<Pick<College, 'verification'>>, outage: Outage, today: string): Step[] {
  if (c.status === 'not_required') return [{ key: 'step.otherForms' }, { key: 'step.ifAsked' }, { key: 'step.intlForms' }];
  if (c.status === 'unchecked') return [{ key: 'step.doesItAsk' }, { key: 'step.askIfNeeded' }, { key: 'step.rest' }];
  const offline = outage.state === 'offline';
  const submit: Step = !offline ? { key: 'step.back' } : outage.reopenExpected ? { key: 'step.reopen', vars: { date: outage.reopenExpected } } : { key: 'step.reopenSoon' };
  const scope: Step[] = c.rounds.length ? [{ key: 'step.rounds', vars: { rounds: c.rounds } }] : [];
  const rest: Step = { key: 'step.rest' };
  if (FINE.includes(c.status)) return c.verification?.type === 'student' ? [{ key: 'step.confirm' }, submit, rest, ...scope] : [submit, rest, { key: 'step.proof' }, ...scope];
  if (c.status === 'wait') return [submit, rest, { key: 'step.askLate' }, ...scope];
  if (c.status === 'alternative') return [{ key: 'step.alternative' }, submit, ...scope];
  if (c.status === 'extended' && !extensionPassed(c, today)) {
    if (!c.newDeadline) return [{ key: 'step.newDate' }, submit, rest, ...scope];
    const tooEarly = offline && outage.reopenExpected && c.newDeadline < outage.reopenExpected;
    return [tooEarly ? { key: 'step.askDate', vars: { date: c.newDeadline } } : { key: 'step.by', vars: { date: c.newDeadline } }, rest, ...scope];
  }
  return [{ key: 'step.ask' }, rest, submit];
}
