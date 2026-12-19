let inside = false;
try { inside = new URL(document.referrer).origin === location.origin; } catch {}
const offer = document.querySelector<HTMLElement>(`[data-offer="${navigator.language.slice(0, 2).toLowerCase()}"]`);
if (offer && !inside) offer.hidden = false;

const menu = document.querySelector<HTMLDetailsElement>('.lang');
menu?.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => { a.hash = location.hash; }));
document.addEventListener('click', (e) => { if (menu?.open && !menu.contains(e.target as Node)) menu.open = false; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu?.open) { menu.open = false; menu.querySelector('summary')!.focus(); } });
