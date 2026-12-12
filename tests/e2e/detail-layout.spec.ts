/**
 * Title pages and the movie grid (2026-12-12):
 * - the background fills the whole window on movies, series, franchises and animes, and stays put
 *   while the page scrolls;
 * - the open Pix checkout: on a large screen a wide, short panel (tiers across the top, three
 *   columns below) with all of it visible at once; two columns at 1440 px; one on a phone;
 * - the white "Novo" tag on a movie published less than a week ago.
 */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { withDb } from './support/seed';

const SHOTS = 'test-results/detail-layout';
mkdirSync(SHOTS, { recursive: true });
const MOVIE = '/filmes/a-noite-do-esquilo';

async function rect(page: Page, sel: string) {
  const b = await page.locator(sel).first().boundingBox();
  expect(b, sel).not.toBeNull();
  return b!;
}

/** one published title of a kind, from the seed (it has no animes: those pages use the same
 *  ItemDetail, and the anime is checked whenever one exists) */
async function titleOf(kind: 'SERIES' | 'FRANCHISE' | 'ANIME', path: string) {
  const slug = await withDb(async (c) => {
    const { rows } = await c.query<{ slug: string }>(
      `SELECT slug FROM "CatalogItem" WHERE kind = $1 AND status <> 'DRAFT' AND status <> 'ARCHIVED'
        ORDER BY slot NULLS LAST LIMIT 1`,
      [kind],
    );
    return rows[0]?.slug;
  });
  return slug ? `${path}/${slug}` : null;
}

test('the background fills the window on every kind of title page, also after scrolling', async ({
  page,
}, info) => {
  const urls = [
    MOVIE,
    await titleOf('SERIES', '/series'),
    await titleOf('FRANCHISE', '/franquias'),
    await titleOf('ANIME', '/animes'),
  ].filter((u): u is string => !!u);
  expect(urls.length).toBeGreaterThanOrEqual(3);
  const vp = page.viewportSize()!;
  for (const url of urls) {
    await page.goto(url);
    const art = page.locator('.wf-detail__art');
    await expect(art).toHaveCSS('position', 'fixed');
    await expect(page.locator('.wf-detail__shade')).toHaveCSS('position', 'fixed');
    for (const dy of [0, 900]) {
      await page.evaluate((y) => window.scrollTo(0, y), dy);
      await page.waitForTimeout(150);
      const b = (await art.boundingBox())!;
      expect(Math.round(b.y), url).toBe(0);
      expect(Math.round(b.height), url).toBe(vp.height);
      expect(b.width, url).toBeGreaterThanOrEqual(vp.width - 20);
    }
  }
  await page.goto(urls[1]!);
  await page.screenshot({ path: `${SHOTS}/series-${info.project.name}.png` });
});

test('sponsor panel: wide and short on a large screen, all of it in view without scrolling', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'large screens; the phone has its own test');
  const [w, h] = [2560, 935];
  await page.setViewportSize({ width: w, height: h });
  await page.goto(MOVIE, { waitUntil: 'networkidle' });
  const panel = await rect(page, '#patrocinar');
  // the right 42 % of the window, out to 28 px from its edge
  expect(panel.x).toBeGreaterThan(w * 0.55);
  expect(panel.x + panel.width).toBeLessThanOrEqual(w - 20);
  expect(panel.width).toBeGreaterThan(w * 0.38);
  // short: the whole panel, the Pix button included, fits in the window
  expect(panel.y + panel.height).toBeLessThanOrEqual(h);
  const pix = await rect(page, '#patrocinar button[type="submit"]');
  expect(pix.y + pix.height).toBeLessThanOrEqual(h);
  // the three tiers side by side, then three columns side by side
  const tiers = page.locator('#patrocinar .wf-tier');
  const t0 = (await tiers.nth(0).boundingBox())!;
  const t1 = (await tiers.nth(1).boundingBox())!;
  expect(Math.abs(t0.y - t1.y)).toBeLessThan(2);
  const sum = await rect(page, '.wf-co__col--sum');
  const who = await rect(page, '.wf-co__col--who');
  const pay = await rect(page, '.wf-co__col--pay');
  expect(sum.x).toBeLessThan(who.x);
  expect(who.x).toBeLessThan(pay.x);
  expect(Math.abs(sum.y - pay.y)).toBeLessThan(2);
  // the synopsis column keeps a comfortable width
  expect((await rect(page, '.wf-detail__synopsis')).width).toBeGreaterThan(600);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
  await page.screenshot({ path: `${SHOTS}/checkout-${w}x${h}.png` });

  // a laptop: still beside the synopsis, two by two (tiers | total, then who | Pix)
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(200);
  const p2 = await rect(page, '#patrocinar');
  const syn = await rect(page, '.wf-detail__synopsis');
  expect(p2.x).toBeGreaterThan(syn.x + syn.width);
  const t2 = await rect(page, '.wf-co__tiers');
  const s2 = await rect(page, '.wf-co__col--sum');
  const w2 = await rect(page, '.wf-co__col--who');
  const y2 = await rect(page, '.wf-co__col--pay');
  expect(s2.x).toBeGreaterThan(t2.x + t2.width);
  expect(Math.abs(s2.y - t2.y)).toBeLessThan(2);
  expect(Math.round(w2.x)).toBe(Math.round(t2.x));
  expect(y2.x).toBeGreaterThan(w2.x + w2.width);
  expect(Math.abs(y2.y - w2.y)).toBeLessThan(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
  await page.screenshot({ path: `${SHOTS}/checkout-1440x900.png` });
});

test('sponsor panel on a phone: one column, in the same order', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-360', 'the phone layout');
  await page.goto(MOVIE);
  const sum = await rect(page, '.wf-co__col--sum');
  const who = await rect(page, '.wf-co__col--who');
  const pay = await rect(page, '.wf-co__col--pay');
  expect(Math.round(sum.x)).toBe(Math.round(who.x));
  expect(Math.round(who.x)).toBe(Math.round(pay.x));
  expect(sum.y).toBeLessThan(who.y);
  expect(who.y).toBeLessThan(pay.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.locator('#patrocinar').screenshot({ path: `${SHOTS}/checkout-phone.png` });
});

test('"Novo": a white tag on movies published less than a week ago, none after', async ({
  page,
}, info) => {
  const old = await withDb(async (c) => {
    const { rows } = await c.query<{ id: string; slug: string; publishedAt: Date }>(
      `SELECT id, slug, "publishedAt" FROM "CatalogItem"
        WHERE kind = 'MOVIE' AND status = 'ACTIVE' AND slug <> 'a-noite-do-esquilo'
          AND ("reservedUntil" IS NULL OR "reservedUntil" < now())
        ORDER BY slot LIMIT 1`,
    );
    return rows[0]!;
  });
  const fresh = await withDb(async (c) => {
    const { rows } = await c.query<{ publishedAt: Date }>(
      `SELECT "publishedAt" FROM "CatalogItem" WHERE slug = 'a-noite-do-esquilo'`,
    );
    return rows[0]!.publishedAt;
  });
  await withDb(async (c) => {
    await c.query(
      `UPDATE "CatalogItem" SET "publishedAt" = now() - interval '10 days' WHERE id = $1`,
      [old.id],
    );
    await c.query(
      `UPDATE "CatalogItem" SET "publishedAt" = now() - interval '2 days'
        WHERE slug = 'a-noite-do-esquilo'`,
    );
  });
  try {
    await page.goto('/');
    const card = (slug: string) => page.locator(`.wf-movie-grid a[href="/filmes/${slug}"]`);
    const tag = card('a-noite-do-esquilo').locator('.wf-novo');
    await expect(tag).toHaveText('Novo');
    await expect(tag).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(tag).toHaveCSS('font-weight', '700');
    // top-left corner of the poster
    const poster = (await card('a-noite-do-esquilo').locator('.wf-scard__poster').boundingBox())!;
    const t = (await tag.boundingBox())!;
    expect(t.x - poster.x).toBeLessThan(16);
    expect(t.y - poster.y).toBeLessThan(16);
    await expect(card(old.slug).locator('.wf-novo')).toHaveCount(0);
    await card('a-noite-do-esquilo').scrollIntoViewIfNeeded();
    await card('a-noite-do-esquilo').screenshot({ path: `${SHOTS}/novo-${info.project.name}.png` });
  } finally {
    await withDb(async (c) => {
      await c.query(`UPDATE "CatalogItem" SET "publishedAt" = $2 WHERE id = $1`, [
        old.id,
        old.publishedAt,
      ]);
      await c.query(
        `UPDATE "CatalogItem" SET "publishedAt" = $1 WHERE slug = 'a-noite-do-esquilo'`,
        [fresh],
      );
    });
  }
});
