/**
 * The home page's two formats (2026-12-21): one switch, always in the same place; the posters fly
 * between the carousel and the grid without loading anything; the browser remembers the choice.
 * Screenshots go to test-results/home-formats.
 */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const SHOTS = 'test-results/home-formats';
mkdirSync(SHOTS, { recursive: true });

const grade = (page: Page) => page.getByRole('button', { name: 'Ver em grade' });
const carrossel = (page: Page) => page.getByRole('button', { name: 'Ver em carrossel' });
const settled = (page: Page) =>
  expect(page.locator('.wf-home-formats.is-switching')).toHaveCount(0);

function watch(page: Page) {
  const seen: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to|Hydration|did not match/i.test(m.text()))
      seen.push(m.text());
  });
  page.on('pageerror', (e) => seen.push(String(e)));
  return seen;
}

/** Freezes every running animation `ms` into the switch and takes a picture. */
async function frame(page: Page, ms: number, path: string) {
  await page.evaluate((t) => {
    for (const a of document.querySelector('.wf-home-formats')!.getAnimations({ subtree: true })) {
      a.pause();
      a.currentTime = t;
    }
  }, ms);
  await page.screenshot({ path });
}
const resume = (page: Page) =>
  page.evaluate(() => {
    for (const a of document.querySelector('.wf-home-formats')!.getAnimations({ subtree: true }))
      a.play();
  });

test('the switch swaps carousel and grid in place, loads nothing, and stays put', async ({
  page,
}, info) => {
  const seen = watch(page);
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('.wf-hero')).toBeVisible();
  await expect(page.locator('.wf-movie-grid')).toBeHidden();
  await expect(carrossel(page)).toHaveAttribute('aria-pressed', 'true');
  const at = (await grade(page).boundingBox())!;
  expect(at.height).toBeGreaterThanOrEqual(43.5);
  await page.waitForTimeout(1_000); // the other format gets ready while the page is idle
  await page.waitForLoadState('networkidle');

  const loaded: string[] = [];
  page.on('request', (r) => loaded.push(r.url()));
  await grade(page).click();
  await expect(page.locator('.wf-fly__poster').first()).toBeAttached();
  for (const ms of [120, 280, 440, 640]) {
    await frame(page, ms, `${SHOTS}/${info.project.name}-grade-${ms}.png`);
  }
  // no sideways scroll while posters come in from the edges
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await resume(page);
  await settled(page);
  expect(loaded).toEqual([]);
  await expect(page.locator('.wf-movie-grid')).toBeVisible();
  await expect(page.locator('.wf-hero')).toBeHidden();
  await expect(page.locator('.wf-fly__poster')).toHaveCount(0);
  await expect(grade(page)).toHaveAttribute('aria-pressed', 'true');
  expect(await grade(page).boundingBox()).toEqual(at);
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-grade.png` });

  // the grid's first posters are really there, not just their frames
  expect(
    await page
      .locator('.wf-scard__poster img')
      .evaluateAll((els) =>
        (els as HTMLImageElement[]).slice(0, 4).every((i) => i.complete && i.naturalWidth > 0),
      ),
  ).toBe(true);

  await carrossel(page).click();
  await frame(page, 280, `${SHOTS}/${info.project.name}-carrossel-280.png`);
  await resume(page);
  await settled(page);
  await expect(page.locator('.wf-hero')).toBeVisible();
  await expect(page.locator('.wf-movie-grid')).toBeHidden();
  expect(await grade(page).boundingBox()).toEqual(at);
  expect(seen).toEqual([]);
});

test('the choice is kept: the server opens the page on it, and Back too', async ({ page }) => {
  const seen = watch(page);
  await page.goto('/', { waitUntil: 'networkidle' });
  await grade(page).click();
  await settled(page);
  // leaving and coming back inside the site
  await page.locator('.wf-movie-grid .wf-scard').first().click();
  await expect(page).toHaveURL(/\/filmes\//);
  await page.goBack();
  await expect(page.locator('.wf-movie-grid')).toBeVisible();
  // a new visit: already in the server's HTML, so nothing flips
  const html = await (await page.context().request.get('/')).text();
  expect(html).toMatch(/data-view="grade"/);
  await page.reload();
  await expect(page.locator('.wf-movie-grid')).toBeVisible();
  await expect(page.locator('.wf-hero')).toBeHidden();
  await carrossel(page).click();
  await settled(page);
  await page.reload();
  await expect(page.locator('.wf-hero')).toBeVisible();
  expect(seen).toEqual([]);
});

test('changing your mind mid-flight, and the carousel keeps its movie', async ({ page }) => {
  const seen = watch(page);
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Próximo filme' }).click();
  await page.getByRole('button', { name: 'Próximo filme' }).click();
  await grade(page).click();
  await page.waitForTimeout(200);
  await carrossel(page).click();
  await page.waitForTimeout(200);
  await grade(page).click();
  await page.waitForTimeout(100);
  await carrossel(page).click();
  await settled(page);
  await expect(page.locator('.wf-hero')).toBeVisible();
  await expect(page.locator('.wf-movie-grid')).toBeHidden();
  await expect(page.locator('.wf-fly__poster')).toHaveCount(0);
  await expect(page.locator('.wf-hero__count')).toContainText('03 /');
  expect(seen).toEqual([]);
});

test('keyboard and reduced motion: the format changes at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/', { waitUntil: 'networkidle' });
  await grade(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.wf-movie-grid')).toBeVisible();
  expect(await page.locator('.wf-home-formats.is-switching').count()).toBe(0);
  await expect(grade(page)).toBeFocused();
});

test('the switch never covers the hero text or the menu', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'desktop widths');
  await page.goto('/', { waitUntil: 'networkidle' });
  for (const [w, h] of [
    [1920, 947],
    [1366, 625],
    [1280, 593],
    [1001, 700],
    [900, 700],
    [780, 700],
    [3440, 1305],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(150);
    const s = (await page.locator('.wf-viewswitch').boundingBox())!;
    const text = (await page.locator('.wf-hero__content').boundingBox())!;
    const nav = (await page.locator('.wf-nav').boundingBox())!;
    const card = (await page.locator('.wf-card[aria-current="true"]').first().boundingBox())!;
    expect(s.x, `${w}: text`).toBeGreaterThan(text.x + text.width);
    expect(s.y, `${w}: menu`).toBeGreaterThanOrEqual(nav.y + nav.height);
    expect(s.y + s.height, `${w}: rail`).toBeLessThan(card.y);
    expect(s.x + s.width).toBeLessThanOrEqual(w);
  }
});
