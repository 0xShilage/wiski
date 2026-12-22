/**
 * Title pages and the movie grid (2026-12-12):
 * - the background fills the whole window on movies, series, franchises and animes, and stays put
 *   while the page scrolls;
 * - a movie's vaquinha panel (2026-12-18, movies are crowdfunded), in the wide place on the right
 *   the single payment had (2026-12-21);
 * - the white "Novo" tag on a movie published less than a month ago, in both home formats.
 */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { withDb } from './support/seed';
import { openGrid } from './support/pages';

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

test('vaquinha panel (2026-12-18): progress, quick amounts and the Pix form, beside the synopsis', async ({
  page,
}, info) => {
  await page.goto(MOVIE, { waitUntil: 'networkidle' });
  const panel = page.locator('#contribuir');
  await expect(panel.getByRole('heading', { name: 'Vaquinha do filme' })).toBeVisible();
  await expect(panel.locator('progress.wf-progress')).toBeVisible();
  await expect(panel).toContainText('a primeira contribuição abre a vaquinha');
  // the quick amounts that fit the goal (R$ 5, 10, 20 of R$ 50 for a R$ 20 movie)
  await expect(panel.locator('.wf-chip-btn').first()).toBeVisible();
  await expect(panel.locator('button[type="submit"]')).toBeEnabled();
  const w = info.project.name === 'mobile-360' ? 360 : 1280;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
  if (w === 1280) {
    const p = await rect(page, '#contribuir');
    const syn = await rect(page, '.wf-detail__synopsis');
    expect(p.x).toBeGreaterThan(syn.x + syn.width);
  }
  await panel.screenshot({ path: `${SHOTS}/vaquinha-${info.project.name}.png` });
});

test('the open payment panel fills the right side: 28 px from the edge, short and wide', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'the sizes are set here');
  const series = await titleOf('SERIES', '/series');
  for (const url of [MOVIE, series!]) {
    for (const [width, height] of [
      [2576, 935],
      [1920, 945],
      [1280, 800],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.goto(url, { waitUntil: 'networkidle' });
      const at = `${url} at ${width}`;
      const p = await rect(page, '#contribuir');
      const poster = await rect(page, '.wf-detail__poster');
      const syn = await rect(page, '.wf-detail__synopsis');
      const pay = await rect(page, '#contribuir button[type="submit"]');
      expect(Math.abs(p.x + p.width - (width - 28)), at).toBeLessThanOrEqual(1);
      expect(p.width / width, at).toBeGreaterThan(0.41);
      expect(Math.abs(p.y - poster.y), at).toBeLessThanOrEqual(1);
      expect(p.x, at).toBeGreaterThan(syn.x + syn.width);
      // on the wide screens "Gerar Pix" shows without scrolling
      if (width >= 1920) expect(pay.y + pay.height, at).toBeLessThan(height);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), at).toBe(width);
    }
    // between a phone and a computer: a full row of its own under the synopsis
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto(url, { waitUntil: 'networkidle' });
    const p = await rect(page, '#contribuir');
    const syn = await rect(page, '.wf-detail__synopsis');
    const poster = await rect(page, '.wf-detail__poster');
    expect(p.y).toBeGreaterThan(syn.y + syn.height);
    expect(Math.abs(p.x - poster.x)).toBeLessThanOrEqual(1);
  }
});

test('"Novo": a white tag on movies published less than a month ago, none after', async ({
  page,
}, info) => {
  const old = await withDb(async (c) => {
    const { rows } = await c.query<{ id: string; slug: string; title: string; publishedAt: Date }>(
      `SELECT id, slug, title, "publishedAt" FROM "CatalogItem"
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
      `UPDATE "CatalogItem" SET "publishedAt" = now() - interval '31 days' WHERE id = $1`,
      [old.id],
    );
    await c.query(
      `UPDATE "CatalogItem" SET "publishedAt" = now() - interval '20 days'
        WHERE slug = 'a-noite-do-esquilo'`,
    );
  });
  try {
    await page.goto('/');
    // the carousel's cards wear it too (2026-12-21)
    const rail = (title: string) =>
      page.locator('.wf-rail--strip button.wf-card').filter({ hasText: title });
    await expect(rail('A Noite do Esquilo').locator('.wf-novo').first()).toHaveText('Novo');
    await expect(rail(old.title)).toHaveCount(1);
    await expect(rail(old.title).locator('.wf-novo')).toHaveCount(0);
    await openGrid(page);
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
