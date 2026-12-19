import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const pages = ['/', '/colleges/', '/colleges/birchwood/', '/colleges/elm/', '/email/', '/guides/what-to-do-now/', '/guides/avoid-scams/', '/guides/about/', '/guides/terms/',
  '/my/', '/my/#birchwood,elm', '/updates/', '/data/', '/guides/get-ready/', '/guides/international/', '/guides/counselors/', '/report/', '/stats/'];
test.beforeEach(async ({ context }) => {
  await context.route('https://challenges.cloudflare.com/**', (r) => r.abort());
  await context.route('https://counter.example.org/**', (r) => r.fulfill({ status: 204 }));
});
for (const path of [...pages, ...['fr', 'ar', 'es'].flatMap((l) => pages.map((p) => `/${l}${p}`))]) {
  test(`${path} is accessible and fits a phone`, async ({ page }) => {
    await page.goto(path);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
    for (const width of [320, 375, 1200]) {
      await page.setViewportSize({ width, height: 740 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `sideways scroll at ${width}px`).toBeLessThanOrEqual(0);
    }
  });
}
test('home to a college policy in two taps', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.stats dt')).toHaveText(['Colleges checked so far', 'Accepting late forms or no penalty', 'Deadline extended', 'No policy found']);
  await page.getByLabel('College name').fill('ubnl');
  await page.getByRole('button', { name: 'Search' }).tap();
  await expect(page.getByRole('row').filter({ hasText: 'Birchwood' }).getByText('Deadline extended')).toBeVisible();
  await expect(page.locator('#count')).toHaveText('1 of 7 colleges');
  await page.getByRole('link', { name: /Birchwood/ }).tap();
  await expect(page.getByText('Verified against the official page on December 17, 2026')).toBeVisible();
});
test('a college page gives one answer, steps and contacts', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/colleges/birchwood/');
  await expect(page.locator('.answer')).toHaveText('Birchwood moved its deadline to January 22 for Early Decision II applicants.');
  await expect(page.locator('.steps li').first()).toHaveText('Submit the CSS Profile by January 22, 2027.');
  await expect(page.getByRole('link', { name: '555-555-0142' })).toHaveAttribute('href', 'tel:+1-555-555-0142');
  await page.getByRole('button', { name: 'Copy address' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('aid@birch.example.edu');
  await page.goto('/colleges/dunmore/');
  await expect(page.getByText('Ask the college what to do')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Write an email to this college' })).toHaveCount(0);
});
test('filters work by keyboard, survive the back button, and clear', async ({ page }) => {
  await page.goto('/colleges/');
  await page.getByText('Filter and sort').focus();
  await page.keyboard.press('Enter');
  await page.getByLabel('Policy').selectOption('wait');
  await expect(page.locator('#rows tr:visible')).toHaveCount(1);
  await expect(page.locator('#rows tr:visible')).toContainText('Student-reported');
  await page.getByRole('link', { name: /Fairview/ }).click();
  await page.goBack();
  await expect(page.locator('#rows tr:visible')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.locator('#rows tr:visible')).toHaveCount(7);
});
test('the email page keeps everything on the device', async ({ page, context }) => {
  await page.goto('/email/?college=birchwood');
  const sent: string[] = [];
  page.on('request', (r) => sent.push(r.url()));
  await page.getByLabel('First name').fill('Zebediah');
  await page.getByLabel('Application round').selectOption('ED2');
  await page.getByLabel('Your aid deadline').fill('2027-01-05');
  await expect(page.getByLabel('Message')).toHaveValue(/Early Decision II applicant[\s\S]*January 5, 2027[\s\S]*Zebediah/);
  expect(decodeURIComponent((await page.getByRole('link', { name: 'Open in email app' }).getAttribute('href'))!)).toContain('mailto:aid@birch.example.edu');
  expect(sent).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  expect(page.url()).not.toContain('Zebediah');
});
test('my colleges: add, choose a round, share, export, and stay on the device', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/colleges/birchwood/');
  await page.getByRole('button', { name: 'Add to my list' }).click();
  await page.getByRole('link', { name: 'See my list' }).click();
  await expect(page.locator('#list > li')).toHaveCount(1);
  const sent: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('blob:')) sent.push(r.postData() ?? r.url()); });
  await page.getByLabel('Add a college').fill('ashford');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByLabel('Add a college').fill('example');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.locator('#said')).toContainText('colleges match');
  await expect(page.locator('#list > li')).toHaveCount(2);
  await page.getByLabel(/Application round for Example Ashford/).selectOption('RD');
  await expect(page.locator('[data-slug=ashford] .dates li')).toHaveCount(1);
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download calendar file' }).click()]);
  expect(file.suggestedFilename()).toBe('aid-deadlines.ics');
  const text = readFileSync(await file.path(), 'utf8');
  expect(text).toContain('SUMMARY:Example Ashford College: Regular Decision aid deadline');
  expect(text).not.toContain('Ashford College: Early');
  await page.getByRole('button', { name: 'Copy link to this list' }).click();
  expect(new URL(await page.evaluate(() => navigator.clipboard.readText())).hash).toBe('#birchwood,ashford.RD');
  expect(sent).toEqual(['{"event":"calendar-downloaded"}']);
  expect(await context.cookies()).toEqual([]);
  await page.reload();
  await expect(page.locator('#list > li')).toHaveCount(2);
  await page.goto('/my/#elm');
  await page.reload();
  await expect(page.locator('#list > li')).toHaveCount(1);
  expect(await page.evaluate(() => localStorage.getItem('my-colleges'))).toBe('birchwood,ashford.RD');
});
test('the checklist follows the answers and saves nothing', async ({ page }) => {
  await page.goto('/guides/get-ready/');
  await expect(page.locator('#checklist section:visible')).toHaveCount(1);
  await page.getByLabel('Does a parent own a business or a farm?').check();
  await expect(page.getByRole('heading', { name: 'Business or farm' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});
test('the report form keeps the text if sending fails, then confirms', async ({ page }) => {
  let body = '', status = 'down';
  await page.route('https://report.example.org/', (r) => { body = r.request().postData() ?? ''; return r.fulfill({ json: { result: status }, headers: { 'Access-Control-Allow-Origin': '*' } }); });
  await page.goto('/report/?college=birchwood');
  await page.getByLabel('Date you received it').fill('2026-12-17');
  await page.getByLabel('What the college said').fill('They will accept a late CSS Profile.');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('#said')).toContainText('could not be sent');
  await expect(page.getByLabel('What the college said')).toHaveValue(/accept a late/);
  status = 'ok';
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Thank you. Your report was sent')).toBeVisible();
  expect(body).toContain('birchwood');
});
test('the counter hears only the page and whether the visit is new', async ({ page, context }) => {
  const heard: string[] = [];
  page.on('request', (r) => { if (r.url().startsWith('https://counter.example.org')) heard.push(r.postData() ?? ''); });
  await page.goto('/colleges/?q=birchwood');
  await page.getByRole('link', { name: /Birchwood/ }).click();
  await expect.poll(() => heard.length).toBe(2);
  await page.reload();
  await expect.poll(() => heard.length).toBe(3);
  expect(heard.map((h) => JSON.parse(h))).toEqual([{ path: '/colleges/', visit: true }, { path: '/colleges/birchwood/', visit: false }, { path: '/colleges/birchwood/', visit: false }]);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});
test('visitor numbers load, and say so when they cannot', async ({ page }) => {
  const stats = { since: '2026-12-20', visits: 1234, views: 3000, days: [{ day: '2026-12-20', visits: 1234, views: 3000 }], countries: [{ code: 'FR', visits: 1200 }, { code: 'XX', visits: 34 }], pages: [], events: [{ name: 'email-copied', n: 7 }] };
  await page.route('https://counter.example.org/stats', (r) => r.fulfill({ json: stats, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await page.goto('/stats/');
  await expect(page.locator('#visits')).toHaveText('1,234');
  await expect(page.locator('#country-count')).toHaveText('1');
  await expect(page.locator('#countries')).toContainText('France');
  await page.route('https://counter.example.org/stats', (r) => r.abort());
  await page.reload();
  await expect(page.locator('#state')).toContainText('could not be loaded');
  await expect(page.locator('#numbers')).toBeHidden();
});
test('data files and feeds are valid', async ({ request, page }) => {
  expect((await (await request.get('/data/colleges.json')).json()).colleges).toHaveLength(7);
  await page.goto('/');
  for (const path of ['/updates.xml', '/colleges/birchwood/feed.xml']) {
    const xml = await (await request.get(path)).text();
    expect(await page.evaluate((x) => new DOMParser().parseFromString(x, 'text/xml').querySelector('parsererror')?.textContent, xml)).toBeUndefined();
  }
});
test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the list and college pages can still be read', async ({ page }) => {
    await page.goto('/colleges/');
    await expect(page.locator('#rows tr')).toHaveCount(7);
    await expect(page.locator('#rows').getByText('Accepting late forms')).toBeVisible();
    await expect(page.locator('#filters')).toBeHidden();
    await page.getByRole('link', { name: /Ashford/ }).click();
    await expect(page.getByRole('link', { name: /^Official page/ })).toBeVisible();
  });
});
test('pages stay small enough for slow phones', async ({ page }) => {
  for (const path of pages) {
    let bytes = 0;
    page.removeAllListeners('response');
    page.on('response', async (r) => { bytes += (await r.body().catch(() => Buffer.alloc(0))).length; });
    await page.goto(path, { waitUntil: 'networkidle' });
    expect(bytes, path).toBeLessThan(150_000);
  }
});
test('the language menu keeps the page and needs no script', async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto('/colleges/birchwood/');
  await page.locator('.lang summary').click();
  await page.locator('.lang').getByRole('link', { name: 'العربية' }).click();
  await expect(page).toHaveURL(/\/ar\/colleges\/birchwood\/$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
});
for (const [locale, shown] of [['es-MX', 'es'], ['fr-CA', 'fr'], ['ar-EG', 'ar'], ['en-US', ''], ['de-DE', '']]) {
  test(`a ${locale} browser is offered ${shown || 'nothing'} and is never moved`, async ({ browser }) => {
    const page = await (await browser.newContext({ locale })).newPage();
    await page.goto('/colleges/');
    await expect(page).toHaveURL(/:4340\/colleges\/$/);
    await expect(page.locator('.offer p:visible')).toHaveCount(shown ? 1 : 0);
    if (!shown) return;
    await page.locator('.offer p:visible a').click();
    await expect(page).toHaveURL(new RegExp(`/${shown}/colleges/$`));
    await expect(page.locator('.offer p:visible')).toHaveCount(0);
  });
}
test('translated pages never leave their language by accident', async ({ page }) => {
  for (const l of ['fr', 'ar', 'es']) for (const p of pages.filter((x) => !x.includes('#'))) {
    await page.goto(`/${l}${p}`);
    const stray = await page.evaluate((code) => [...document.querySelectorAll<HTMLAnchorElement>('a[href^="/"]:not(.lang a)')].map((a) => a.getAttribute('href')!)
      .filter((h) => !h.startsWith(`/${code}/`) && !/\.(xml|json|csv|ics)$/.test(h)), l);
    expect(stray.filter((h) => !(p === '/guides/terms/' && h === '/guides/terms/')), `/${l}${p}`).toEqual([]);
  }
});
