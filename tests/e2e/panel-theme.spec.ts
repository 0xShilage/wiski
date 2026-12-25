/**
 * The panel's light theme (2026-12-25, docs/phase-6 §94): the switch, what stays after a reload,
 * the site untouched, the pieces that show the site, and the contrast of every page.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { PAGES } from './support/pages';
import { seedUser, signIn } from './support/seed';

const PAGE_LIGHT = 'rgb(239, 234, 248)';
const PAGE_DARK = 'rgb(27, 18, 37)';
const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

async function streamer(browser: Browser, phone: boolean) {
  const u = await seedUser({ role: 'STREAMER', passkeyVerified: true });
  const ctx = await browser.newContext({
    viewport: phone ? { width: 360, height: 780 } : { width: 1280, height: 900 },
    reducedMotion: 'reduce',
  });
  await signIn(ctx, u.token);
  return { ctx, page: await ctx.newPage() };
}
/** the switch: in the top bar, or in "Mais" on a phone */
async function flip(page: Page, phone: boolean) {
  if (phone) await page.getByRole('button', { name: /Mais/ }).last().click();
  await page.getByRole('switch', { name: 'Tema claro' }).click();
}

test('the switch: light stays after a reload, in this browser and in the panel only', async ({
  browser,
}, info) => {
  const phone = info.project.name === 'mobile-360';
  const { ctx, page } = await streamer(browser, phone);
  await page.goto('/admin/hoje');
  expect(await background(page)).toBe(PAGE_DARK);

  await flip(page, phone);
  await expect(page.getByRole('switch', { name: 'Tema claro' })).toBeChecked();
  await expect.poll(() => background(page)).toBe(PAGE_LIGHT);

  // the server already draws it light: nothing dark first
  const html = await (await ctx.request.get('/admin/pedidos')).text();
  expect(html).toContain('data-tema="claro"');
  expect(html).toMatch(/<meta name="theme-color" content="#fbf9fe"/);
  await page.goto('/admin/pedidos');
  expect(await background(page)).toBe(PAGE_LIGHT);

  // the site, by its address and from the panel's own link, and back
  await page.goto('/');
  expect(await background(page)).toBe(PAGE_DARK);
  await expect(page.locator('main')).not.toHaveAttribute('data-tema', /.*/);

  // someone else, on their own browser
  const other = await streamer(browser, phone);
  await other.page.goto('/admin/hoje');
  expect(await background(other.page)).toBe(PAGE_DARK);
  await other.ctx.close();

  await page.goto('/admin/hoje');
  await flip(page, phone);
  await expect.poll(() => background(page)).toBe(PAGE_DARK);
  await page.reload();
  expect(await background(page)).toBe(PAGE_DARK);
  await ctx.close();
});

test('what shows the site keeps the site’s look inside the light panel', async ({
  browser,
}, info) => {
  const { ctx, page } = await streamer(browser, info.project.name === 'mobile-360');
  await page.goto('/admin/hoje');
  await flip(page, info.project.name === 'mobile-360');
  await expect.poll(() => background(page)).toBe(PAGE_LIGHT);
  await page.goto('/admin/links');
  await expect(page.locator('.wf-phone__screen')).toHaveCSS('background-color', PAGE_DARK);

  await page.goto('/admin/aparencia');
  const see = page.getByRole('group', { name: 'Ver um tema nesta aba' });
  await see.getByRole('button', { name: /Natal/ }).click();
  await expect.poll(() => background(page)).not.toBe(PAGE_LIGHT);
  await see.getByRole('button', { name: /Natal/ }).click();
  await expect.poll(() => background(page)).toBe(PAGE_LIGHT);
  await ctx.close();
});

test('light: words read on every page of the panel', async ({ browser }, info) => {
  test.setTimeout(300_000);
  const phone = info.project.name === 'mobile-360';
  const { ctx, page } = await streamer(browser, phone);
  await page.goto('/admin/hoje');
  await flip(page, phone);
  const paths = [...new Set(PAGES.map((p) => p.path).filter((p) => typeof p === 'string'))].filter(
    (p) => p.startsWith('/admin/'),
  );
  expect(paths.length).toBeGreaterThan(35);
  for (const path of paths) {
    await page.goto(path);
    await expect(page.locator('main')).toHaveAttribute('data-tema', 'claro');
    const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
    const weak = violations.flatMap((v) => v.nodes.map((n) => n.target.join(' ')));
    expect(weak, path).toEqual([]);
  }
  await ctx.close();
});
