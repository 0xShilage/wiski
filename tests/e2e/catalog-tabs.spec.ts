/**
 * "Catálogo" (2026-12-22): Filmes, Séries, Franquias and Animes under one tab, with four sub-tabs
 * in the header. The pages keep their own design; the sub-tabs never touch the menu, the logo or
 * the page below them.
 */
import { expect, test } from '@playwright/test';

const PAGES = [
  ['Filmes', '/'],
  ['Séries', '/series'],
  ['Franquias', '/franquias'],
  ['Animes', '/animes'],
] as const;

test('one tab, four pages: the sub-tabs move between them and Catálogo stays lit', async ({
  page,
}, info) => {
  const phone = info.project.name.startsWith('mobile');
  await page.goto('/cronograma');
  const menu = page.getByRole('navigation', {
    name: phone ? 'Principal (celular)' : 'Principal',
    exact: true,
  });
  const tabs = page.getByRole('navigation', { name: 'Catálogo' });
  await expect(tabs).toHaveCount(0);
  await menu.getByRole('link', { name: 'Catálogo' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(tabs.getByRole('link')).toHaveText(PAGES.map(([label]) => label));
  for (const [label, path] of [...PAGES.slice(1), PAGES[0]]) {
    await tabs.getByRole('link', { name: label }).click();
    await expect(page).toHaveURL((u) => u.pathname === path);
    await expect(tabs.locator('[aria-current="page"]')).toHaveText(label);
    await expect(menu.locator('[aria-current="page"]')).toHaveText('Catálogo');
  }
  // a title's page: Catálogo stays lit, the sub-tabs give way to "← Filmes"
  await page.goto('/filmes/a-noite-do-esquilo');
  await expect(menu.locator('[aria-current="page"]')).toHaveText('Catálogo');
  await expect(tabs).toHaveCount(0);
});

test('the sub-tabs fit beside the menu and above the page', async ({ page }, info) => {
  const sizes = info.project.name.startsWith('mobile')
    ? [360, 390, 760]
    : [761, 820, 900, 1001, 1280, 1440, 1920];
  for (const width of sizes) {
    await page.setViewportSize({ width, height: 700 });
    for (const [, path] of PAGES) {
      await page.goto(path, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const at = `${path} at ${width}`;
      const m = await page.evaluate(() => {
        const box = (s: string) => {
          const b = [...document.querySelectorAll(s)]
            .map((e) => e.getBoundingClientRect())
            .find((r) => r.width > 0);
          return b ? { x: b.x, y: b.y, right: b.right, bottom: b.bottom } : null;
        };
        return {
          logo: box('.wf-logo')!,
          tabs: box('.wf-cattabs')!,
          nav: box('.wf-nav'),
          below: box('.wf-hero__content, h1.wf-h1')!,
          sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      expect(m.sideways, at).toBe(0);
      expect(m.tabs.bottom, at).toBeLessThan(m.below.y);
      if (m.nav) {
        expect(m.tabs.x, at).toBeGreaterThan(m.logo.right);
        expect(m.tabs.right, at).toBeLessThan(m.nav.x);
      } else {
        expect(m.tabs.y, at).toBeGreaterThan(m.logo.bottom);
      }
    }
  }
});
