/**
 * Premium feel (2026-11-14): a movie's page is fetched when the pointer rests on its card, so the
 * click lands at once and the poster morphs into the title page (a view transition); images still
 * on their way show a soft placeholder and fade in. Screenshots go to test-results/premium.
 */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openGrid } from './support/pages';
import { seedUser, signIn } from './support/seed';

const SHOTS = 'test-results/premium';
mkdirSync(SHOTS, { recursive: true });

function cspWatch(page: Page) {
  const violations: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text());
  });
  return violations;
}

test('resting on a movie fetches its page; the click morphs the poster into it', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'hover is a mouse thing');
  const violations = cspWatch(page);
  await page.addInitScript(() => {
    const w = window as unknown as { __vt: number };
    w.__vt = 0;
    const start = document.startViewTransition?.bind(document);
    if (start) {
      document.startViewTransition = ((arg: Parameters<typeof start>[0]) => {
        w.__vt += 1;
        return start(arg);
      }) as typeof document.startViewTransition;
    }
  });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await openGrid(page);
  const card = page.locator('.wf-movie-grid .wf-scard').first();
  const href = (await card.getAttribute('href'))!;
  const fetched = page.waitForRequest(
    (r) => new URL(r.url()).pathname === href && r.headers()['rsc'] === '1',
    { timeout: 5_000 },
  );
  await card.hover();
  await fetched; // before any click
  await page.waitForTimeout(300);
  const t0 = Date.now();
  await card.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.locator('.wf-detail__poster img')).toBeVisible();
  const took = Date.now() - t0;
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { __vt: number }).__vt)).toBeGreaterThan(
    0,
  );
  // a prefetched page lands without a round trip
  expect(took).toBeLessThan(1_500);
  await expect(page.locator('.wf-route-loader')).toHaveCount(0);
  expect(violations).toEqual([]);
});

test('a slow image shows its soft placeholder, then fades in', async ({ page }, info) => {
  const violations = cspWatch(page);
  await page.goto('/');
  const href = (await page.locator('.wf-movie-grid .wf-scard').first().getAttribute('href'))!;
  // hold the images back a moment
  await page.route('**/media/**', async (route) => {
    await new Promise((r) => setTimeout(r, 4_000));
    await route.continue();
  });
  // not "load": that waits for the very images being held back (2026-12-21)
  await page.goto(href, { waitUntil: 'domcontentloaded' });
  const pending = page.locator('picture[data-lq] img.is-pending');
  // read in the same instant it is seen pending (2026-12-21): two reads could straddle its arrival
  const lq = await page
    .waitForFunction(
      () => {
        const img = document.querySelector<HTMLElement>('picture[data-lq] img.is-pending');
        return img?.style.getPropertyValue('--lq');
      },
      undefined,
      { timeout: 5_000 },
    )
    .then((h) => h.jsonValue());
  expect(lq).toMatch(/^url\("data:image\/webp;base64,/);
  await page.screenshot({ path: `${SHOTS}/carregando-imagens-${info.project.name}.png` });
  await expect(pending).toHaveCount(0, { timeout: 15_000 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}/imagens-chegaram-${info.project.name}.png` });
  expect(violations).toEqual([]);
});

/**
 * 2026-12-23: a poster still on its way made its <picture> a positioned box with no height, and the
 * image, placed in the card, collapsed to 0 for good (the carousel, and the dashboard reached from
 * "Painel"). The image must fill its card while it loads and after.
 */
async function holdImages(page: Page) {
  let hold = false;
  const held: (() => void)[] = [];
  await page.route('**/media/**', async (route) => {
    if (hold) await new Promise<void>((r) => held.push(r));
    await route.continue().catch(() => {});
  });
  return {
    hold: () => void (hold = true),
    letGo: () => {
      hold = false;
      held.splice(0).forEach((r) => r());
    },
  };
}
/** On screen: how many posters there are, how many are still on their way, and the ones that don't
 *  fill their card ("image height of card height"). */
const posters = (page: Page, card: string) =>
  page.locator(card).evaluateAll((cards) => {
    const out = { seen: 0, pending: 0, collapsed: [] as string[] };
    for (const c of cards) {
      const box = c.getBoundingClientRect();
      const img = c.querySelector('picture.wf-pic img');
      if (!img || !box.width || box.bottom < 0 || box.top > innerHeight) continue;
      if (box.right < 0 || box.left > innerWidth) continue;
      const h = Math.round(img.getBoundingClientRect().height);
      out.seen += 1;
      if (img.matches('.is-pending, .is-arriving')) out.pending += 1;
      if (h < box.height - 4) out.collapsed.push(`${h} of ${Math.round(box.height)}`);
    }
    return out;
  });

test('carousel: a poster fills its card while it loads and after', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile-360', 'phones have no poster strip');
  const card = '.wf-card';
  const images = await holdImages(page);
  images.hold();
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect.poll(async () => (await posters(page, card)).pending).toBeGreaterThan(0);
  expect((await posters(page, card)).collapsed).toEqual([]);
  images.letGo();
  await expect.poll(async () => (await posters(page, card)).pending).toBe(0);
  const done = await posters(page, card);
  expect(done.seen).toBeGreaterThan(0);
  expect(done.collapsed).toEqual([]);
});

test('dashboard: a poster fills its slot, arriving from "Painel" without a page load', async ({
  page,
  context,
}) => {
  const staff = await seedUser({ role: 'MODERATOR', passkeyVerified: true });
  await signIn(context, staff.token);
  const images = await holdImages(page);
  await page.goto('/perfil');
  await page.waitForLoadState('networkidle');
  images.hold();
  await page.getByRole('link', { name: 'Painel', exact: true }).click();
  await expect.poll(async () => (await posters(page, '.wf-slot')).seen).toBeGreaterThan(0);
  await page.waitForTimeout(300);
  expect((await posters(page, '.wf-slot')).collapsed).toEqual([]);
  images.letGo();
  await expect.poll(async () => (await posters(page, '.wf-slot')).pending).toBe(0);
  expect((await posters(page, '.wf-slot')).collapsed).toEqual([]);
});
