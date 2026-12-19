import { count } from './count.ts';
import { writeEmail } from '../lib/email.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = $<HTMLFormElement>('email-form');
const college = $<HTMLSelectElement>('college');
const subject = $<HTMLInputElement>('subject');
const message = $<HTMLTextAreaElement>('message');
const open = $<HTMLAnchorElement>('open');
const copy = $<HTMLButtonElement>('copy');

function refreshLink() {
  const to = college.selectedOptions[0]?.dataset.email ?? '';
  open.href = `mailto:${to}?subject=${encodeURIComponent(subject.value)}&body=${encodeURIComponent(message.value.replace(/\n/g, '\r\n'))}`;
}
function write() {
  const data = new FormData(form);
  const option = college.selectedOptions[0];
  const get = (k: string) => String(data.get(k) ?? '');
  const mail = writeEmail({ college: college.value ? option.text : '', firstName: get('firstName'), round: get('round'), applicant: get('applicant'), deadline: get('deadline') });
  subject.value = mail.subject;
  message.value = mail.body;
  const { email, page } = option?.dataset ?? {};
  $('address').hidden = !email;
  $('find').hidden = !!email || !page;
  if (email) Object.assign($('address').querySelector('a')!, { href: `mailto:${email}`, textContent: email });
  if (page) $('find').querySelector('a')!.href = page;
  refreshLink();
}

const wanted = new URLSearchParams(location.search).get('college');
if (wanted && [...college.options].some((o) => o.value === wanted)) college.value = wanted;
form.addEventListener('input', write);
form.addEventListener('submit', (e) => e.preventDefault());
message.addEventListener('input', refreshLink);
copy.addEventListener('click', async () => {
  let ok = true;
  try { await navigator.clipboard.writeText(`${subject.value}\n\n${message.value}`); } catch { ok = false; }
  $('said').textContent = ok ? copy.dataset.done! : copy.dataset.failed!;
  if (ok) count('email-copied'); else message.select();
});
open.addEventListener('click', () => count('email-opened'));
write();
