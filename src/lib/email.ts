export interface EmailInput { college: string; firstName: string; round: string; applicant: string; deadline: string }
const ROUND_NAMES: Record<string, string> = { ED: 'Early Decision', ED2: 'Early Decision II', EA: 'Early Action', REA: 'Restrictive Early Action', RD: 'Regular Decision' };

export function writeEmail(i: EmailInput): { subject: string; body: string } {
  const words = [ROUND_NAMES[i.round], i.applicant === 'international' ? 'international' : '', 'applicant'].filter(Boolean).join(' ');
  const who = `I am ${/^[aei]/i.test(words) ? 'an' : 'a'} ${words} for fall 2027 and I plan to apply for financial aid.`;
  const deadline = i.deadline
    ? ` My financial aid deadline is ${new Date(`${i.deadline}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' })}.`
    : '';
  const questions = [
    'Will you accept a CSS Profile submitted after your deadline because of the outage? If so, is there a new deadline?',
    'Is there anything I should send you in the meantime, such as another form or documents?',
  ];
  if (i.applicant === 'international') questions.push('Does the same policy apply to international applicants?');
  return {
    subject: 'Question about late CSS Profile submission during the outage',
    body: [
      `Dear ${i.college || '[college name]'} Financial Aid Office,`,
      `${who}${deadline} I have not been able to submit the CSS Profile because College Board has taken it offline.`,
      `Could you please tell me:\n${questions.map((q, n) => `${n + 1}. ${q}`).join('\n')}`,
      'Thank you for your help.',
      `Sincerely,\n${i.firstName.trim() || '[your name]'}`,
    ].join('\n\n'),
  };
}
