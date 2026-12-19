import { COUNTER_URL } from '../config.ts';

function send(message: object) {
  if (!COUNTER_URL) return;
  try { navigator.sendBeacon(`${COUNTER_URL}/hit`, JSON.stringify(message)); } catch { }
}
export const count = (event: 'email-copied' | 'email-opened' | 'calendar-downloaded') => send({ event });

export function countPage() {
  let inside = false;
  try { inside = new URL(document.referrer).origin === location.origin; } catch { }
  send({ path: location.pathname, visit: !inside });
}
