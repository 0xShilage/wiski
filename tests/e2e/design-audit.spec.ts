/**
 * Fixes from the 2026-12-12 design audit (impeccable, make-interfaces-feel-better, Vercel's web
 * interface guidelines, Emil Kowalski's fix-layout-shift, revenue-centric-design):
 * - the hero's arrows stay put from slide to slide, so clicking "next" again hits the arrow;
 * - "Gerar Pix" stays enabled and says what is missing (focus on the first missing field);
 * - touch targets of at least 44 px on a phone;
 * - the hover lift only with a real pointer.
 */
import { expect, test, type Page } from '@playwright/test';

const MOVIE = '/filmes/a-noite-do-esquilo';

async function arrowY(page: Page) {
  // page coordinates: a click may scroll the page a little
  return page
    .getByRole('button', { name: 'Próximo filme' })
    .evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY));
}

test('hero: the arrows do not move between slides', async ({ page }) => {
  await page.goto('/');
  const next = page.getByRole('button', { name: 'Próximo filme' });
  await expect(next).toBeVisible();
  const ys: number[] = [];
  const counts: string[] = [];
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(450);
    ys.push(await arrowY(page));
    counts.push((await page.locator('.wf-hero__count').textContent()) ?? '');
    await next.click();
  }
  // the clicks really changed the slide, and the arrow stayed under the pointer
  expect(new Set(counts).size).toBeGreaterThan(4);
  expect(Math.max(...ys) - Math.min(...ys), ys.join(',')).toBeLessThanOrEqual(2);
});

test('sponsor: "Gerar Pix" says what is missing instead of staying grey', async ({ page }) => {
  await page.goto(MOVIE);
  const pix = page.locator('#patrocinar button[type="submit"]');
  await expect(pix).toBeEnabled();
  await pix.click();
  // a guest: the e-mail first, and the terms
  const email = page.locator('#patrocinar input[name="email"]');
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#patrocinar')).toContainText('Informe o e-mail que recebe o link');
  await expect(page.locator('#patrocinar')).toContainText('marque que leu e aceita os termos');
  await expect(email).toHaveAttribute('spellcheck', 'false');

  await email.fill('pessoa@example.com');
  await expect(page.locator('#patrocinar')).not.toContainText('Informe o e-mail que recebe o link');
  await pix.click();
  const legal = page.locator('#patrocinar input[name="legal"]');
  await expect(legal).toBeFocused();
  await legal.check();
  await expect(page.locator('#patrocinar')).not.toContainText('marque que leu e aceita os termos');
  await expect(legal).not.toHaveAttribute('aria-invalid', 'true');
});

test('touch: 44 px targets on a phone, no hover lift after a tap', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-360', 'the phone layout');
  const atLeast44 = async (sel: string) => {
    const boxes = await page
      .locator(sel)
      .evaluateAll((els) =>
        els.filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().height),
      );
    expect(boxes.length, sel).toBeGreaterThan(0);
    for (const h of boxes) expect(h, sel).toBeGreaterThanOrEqual(43.5);
  };
  await page.goto('/');
  await atLeast44('.wf-hero__controls .wf-iconbtn');
  await atLeast44('.wf-filters__select');
  // the small "Ver mais" link: its invisible hit area reaches 44 px
  const more = await page.locator('.wf-hero__more').evaluate((el) => {
    const r = el.getBoundingClientRect();
    const a = getComputedStyle(el, '::after');
    return r.height - parseFloat(a.top) - parseFloat(a.bottom);
  });
  expect(more).toBeGreaterThanOrEqual(43.5);
  // a tapped neon button does not stay lifted
  const cta = page.locator('.wf-hero__ctas .wf-btn--neon').first();
  await cta.hover();
  await expect(cta).toHaveCSS('transform', 'none');

  await page.goto(MOVIE);
  await atLeast44('#patrocinar .wf-co__row .wf-btn');
  await page.goto('/assistidos');
  await atLeast44('.wf-seen__filter a');
});

test('desktop: the neon button still lifts under a mouse', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'mouse only');
  await page.goto('/');
  const cta = page.locator('.wf-hero__ctas .wf-btn--neon').first();
  await cta.hover();
  await expect(cta).not.toHaveCSS('transform', 'none');
});
