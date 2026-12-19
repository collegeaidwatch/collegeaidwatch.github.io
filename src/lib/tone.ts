import type { Status } from './schema.ts';
export const TONE: Record<Status, string> = {
  accepting_late: 'ok', no_penalty: 'ok', extended: 'wait', wait: 'wait', alternative: 'wait',
  unchanged: 'plain', other: 'plain', not_required: 'plain', acknowledged: 'none', no_statement: 'none', unchecked: 'none',
};
export const unresolved = (s: Status) => !['accepting_late', 'no_penalty', 'not_required'].includes(s);
export const NOTICE: Record<Status, 'good' | 'care' | 'act' | 'info'> = {
  accepting_late: 'good', no_penalty: 'good', extended: 'care', wait: 'care', alternative: 'care', other: 'care',
  unchanged: 'act', acknowledged: 'act', no_statement: 'act', unchecked: 'info', not_required: 'info',
};
