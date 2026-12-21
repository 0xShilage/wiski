/**
 * Title pages and the movie grid (2026-12-12):
 * - the background fills the whole window on movies, series, franchises and animes, and stays put
 *   while the page scrolls;
 * - a movie's vaquinha panel (2026-12-18, movies are crowdfunded; the wide single-payment
 *   checkout is gone);
 * - the white "Novo" tag on a movie published less than a week ago.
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
