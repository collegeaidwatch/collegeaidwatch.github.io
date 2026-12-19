import { loadText, readList, saveText, writeList } from '../lib/mylist.ts';
const button = document.querySelector<HTMLButtonElement>('#save')!;
const slug = button.dataset.slug!;
const read = () => readList(loadText(), () => true);
const show = () => {
  const saved = read().has(slug);
  button.textContent = saved ? button.dataset.remove! : button.dataset.add!;
  document.querySelector<HTMLElement>('#see')!.hidden = !saved;
};
button.addEventListener('click', () => {
  const list = read();
  if (!list.delete(slug)) list.set(slug, '');
  saveText(writeList(list));
  show();
});
addEventListener('pageshow', show);
show();

for (const copy of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
  const label = copy.textContent!;
  copy.addEventListener('click', async () => {
    let result = copy.dataset.done!;
    try { await navigator.clipboard.writeText(copy.dataset.copy!); } catch { result = copy.dataset.failed!; }
    copy.textContent = result;
    document.querySelector('#said')!.textContent = result;
    setTimeout(() => { copy.textContent = label; }, 2500);
  });
}
