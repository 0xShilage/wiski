/**
 * Phase 6 end to end: the progress block, the available-movies grid and the Twitch block on the
 * home page, the Links page from the dev seed,
 * a viewer's suggestion reaching the moderation (and the decision coming back), the streamer's
 * link editor, and the phone "Mais" menu.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { seedUser, signIn, withDb } from './support/seed';
import { openGrid } from './support/pages';

test.describe.configure({ mode: 'serial' });
const DIR = join(process.cwd(), 'test-results', 'fixtures');

test('home: the big sentence, and "Ver detalhes" with the totals per kind', async ({ page }) => {
  await page.goto('/');
  const block = page.getByRole('region', { name: /Já vimos \d+ títulos? juntos?\./ });
  await block.scrollIntoViewIfNeeded();
  await expect(block).toBeVisible();
  const watched = block.getByRole('article', { name: 'Títulos assistidos' });
  await expect(watched).toBeHidden();
  await block.getByText('Ver detalhes').click();
  await expect(watched).toBeVisible();
  // the sentence and the tile say the same number
  const total = await watched.locator('.wf-progress-block__value').innerText();
  await expect(block.getByRole('heading', { level: 2 })).toContainText(`Já vimos ${total} `);
  for (const label of ['Títulos assistidos', 'Tempo assistido', 'Na fila']) {
    const tile = block.getByRole('article', { name: label });
    await expect(tile).toBeVisible();
    await expect(
      tile.getByRole('list', { name: `${label} por tipo` }).getByRole('listitem'),
    ).toHaveCount(4); // Filmes, Séries, Franquias, Animes (2026-11-09)
  }
  // the dev seed has watched titles and paid movies waiting
  await expect(
    block.getByRole('article', { name: 'Títulos assistidos' }).locator('.wf-progress-block__value'),
  ).not.toHaveText('0');
  await expect(block.getByRole('article', { name: 'Tempo assistido' })).toContainText(
    /\d (?:h|min)/,
  );
  await block.getByText('Esconder detalhes').click();
  await expect(watched).toBeHidden();
});

test('home: "Falta pouco" lists the vaquinhas with money, every kind, the closest first', async ({
  page,
}) => {
  const expected = await withDb(async (c) => {
    const r = await c.query<{ title: string }>(
      `SELECT i.title FROM "Campaign" k JOIN "CatalogItem" i ON i.id = k."itemId"
       WHERE k.status = 'OPEN' AND i.status = 'ACTIVE' AND k."raisedCents" > 0
         AND k."raisedCents" < k."goalCents"
       ORDER BY k."goalCents" - k."raisedCents", k."raisedCents"::float / k."goalCents" DESC, i.title
       LIMIT 5`,
    );
    return r.rows.map((x) => x.title);
  });
  expect(expected.length).toBeGreaterThan(1);
  await page.goto('/');
  const block = page.getByRole('region', { name: 'Falta pouco' });
  await expect(block).toContainText('Quando a sala enche, o título entra na Fila.');
  await expect(block.locator('.wf-almost__title, .wf-almost__line b')).toHaveText(expected);
  await expect(block.getByRole('link').first()).toHaveAttribute(
    'href',
    /^\/(?:filmes|series|franquias|animes)\/[\w-]+#contribuir$/,
  );
  // long titles never push the page sideways (a phone would zoom out)
  expect(await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth])).toEqual([
    page.viewportSize()!.width,
    page.viewportSize()!.width,
  ]);
});

test('home: "Filmes disponíveis" lists every sponsorable movie in the carousel\'s place', async ({
  page,
}) => {
  const expected = await withDb(async (c) => {
    const r = await c.query<{ n: string }>(
      `SELECT count(*) AS n FROM "CatalogItem" WHERE kind = 'MOVIE' AND status = 'ACTIVE'
         AND ("reservedUntil" IS NULL OR "reservedUntil" <= now())`, // a Pix in progress = "Reservado"
    );
    return Number(r.rows[0]!.n);
  });
  await page.goto('/');
  await openGrid(page);
  const grid = page.getByRole('region', { name: 'Filmes disponíveis' });
  await grid.scrollIntoViewIfNeeded();
  await expect(grid).toBeVisible();
  const cards = grid.getByRole('listitem');
  expect(await cards.count()).toBeGreaterThanOrEqual(expected); // + any "Reservado"
  await expect(
    grid.getByText(new RegExp(`^${expected} filmes? esperando patrocínio$`)),
  ).toBeVisible();
  const first = cards.first().getByRole('link');
  await expect(first).toHaveAttribute('href', /^\/filmes\/[\w-]+$/);
  await expect(first).toContainText(/R\$\s?\d/);
  // instead of the carousel (2026-12-21), above the next live and the big sentence
  const order = await page.evaluate(() =>
    ['.wf-movie-grid', '.wf-progress-block'].map(
      (s) => document.querySelector(s)?.getBoundingClientRect().top ?? -1,
    ),
  );
  expect(order[0]).toBeLessThan(order[1]!);
  await expect(page.locator('.wf-hero')).toBeHidden();
  // 2026-11-03: the grid ends with 23 px of room before the next section
  expect(
    await page.locator('.wf-movie-grid').evaluate((el) => getComputedStyle(el).paddingBottom),
  ).toBe('23px');
});

test('home: the Twitch block shows only while a live is "Ao vivo", and loads Twitch only on click', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Ao vivo agora' })).toHaveCount(0);

  const id = await withDb(async (c) => {
    const r = await c.query<{ id: string }>(
      `INSERT INTO "StreamSession" (id, "startsAt", "capacityMinutes", status, "startedAt", "updatedAt")
       SELECT gen_random_uuid(), now(), 120, 'LIVE', now(), now()
       WHERE NOT EXISTS (SELECT 1 FROM "StreamSession" WHERE status = 'LIVE')
       RETURNING id`,
    );
    return r.rows[0]?.id ?? null;
  });
  const twitch: string[] = [];
  await page.route('https://player.twitch.tv/**', (route) => {
    twitch.push(route.request().url());
    return route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>player</title>',
    });
  });
  try {
    await page.goto('/');
    const block = page.getByRole('region', { name: 'Ao vivo agora' });
    await block.scrollIntoViewIfNeeded();
    await expect(block).toBeVisible();
    await expect(block.locator('iframe')).toHaveCount(0);
    expect(twitch).toHaveLength(0);
    await expect(block.getByRole('link', { name: 'Abrir na Twitch' })).toHaveAttribute(
      'href',
      'https://www.twitch.tv/iarawiski',
    );
    // below the big sentence
    const [progress, live] = await page.evaluate(() =>
      ['.wf-progress-block', '.wf-twitch'].map(
        (s) => document.querySelector(s)?.getBoundingClientRect().top ?? -1,
      ),
    );
    expect(progress).toBeLessThan(live!);

    await block.getByRole('button', { name: /Assistir aqui/ }).click();
    const frame = block.locator('iframe');
    await expect(frame).toHaveAttribute(
      'src',
      /^https:\/\/player\.twitch\.tv\/\?channel=iarawiski&parent=localhost&muted=true&autoplay=true$/,
    );
    await expect.poll(() => twitch.length).toBeGreaterThan(0);
  } finally {
    if (id) await withDb((c) => c.query(`DELETE FROM "StreamSession" WHERE id = $1`, [id]));
  }
});

test('links: the seeded buttons in order, platform names as text, no new tab', async ({ page }) => {
  await page.goto('/links');
  await expect(page.getByRole('heading', { level: 1, name: 'Links' })).toBeVisible();
  await expect(page.getByText('Onde encontrar a Iara fora daqui.')).toBeVisible();
  // Iara's photo at the top (2026-11-03), loaded from the static brand files
  const photo = page.getByRole('img', { name: 'Foto da Iara' });
  await expect(photo).toHaveAttribute('src', '/brand/links-iara-256.webp');
  expect(await photo.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(256);
  const links = page.locator('.wf-links__btn');
  await expect(links).toHaveCount(4);
  // every seeded link is a known platform → its glyph, decorative (hidden from screen readers)
  for (let i = 0; i < 4; i++) {
    const icon = links.nth(i).locator('.wf-links__icon svg');
    await expect(icon).toHaveAttribute('aria-hidden', 'true');
    await expect(icon.locator('path')).toHaveCount(1);
  }
  await expect(links.first()).toHaveAccessibleName(/^Twitch/);
  await expect(links.first()).toHaveAttribute('href', 'https://twitch.tv/wiski');
  await expect(links.first()).toContainText('Lives de terça a sábado');
  // the platform name shows only when the button says something else
  await expect(links.first().locator('.wf-links__where')).toHaveCount(0);
  await expect(links.nth(3).locator('.wf-links__where')).toHaveText('Discord');
  await expect(links.first()).not.toHaveAttribute('target', /.+/);
  expect(await links.first().getAttribute('rel')).toContain('noreferrer');
});

test('suggestions: signed out → sign-in link back here', async ({ page }) => {
  await page.goto('/sugestoes');
  await expect(page.getByRole('heading', { level: 1, name: 'Sugestões' })).toBeVisible();
  const signInLink = page.getByRole('link', { name: 'Entrar com Google' });
  await expect(signInLink).toHaveAttribute('href', /returnTo=%2Fsugestoes/);
});

test('suggestions: a viewer suggests, a moderator accepts, the viewer sees it', async ({
  browser,
}, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'one run is enough (data is shared)');
  const viewer = await seedUser();
  const vctx = await browser.newContext();
  await signIn(vctx, viewer.token);
  const page = await vctx.newPage();
  await page.goto('/sugestoes');
  await page.getByRole('radio', { name: 'Série' }).check();
  const title = `Série e2e ${Date.now().toString(36)}`;
  await page.getByLabel('Nome').fill(title);
  await page.getByLabel('Ano (opcional)').fill('2017');
  await page.getByLabel('Por que esse? (opcional)').fill('Vale a maratona.');
  await page.getByRole('button', { name: 'Enviar sugestão' }).click();
  await expect(page.getByRole('status')).toContainText('Sugestão enviada');
  const mine = page.getByRole('region', { name: 'Suas sugestões' });
  await expect(mine.getByRole('listitem').filter({ hasText: title })).toContainText('Esperando');

  // the same title again
  await page.getByLabel('Nome').fill(title.toUpperCase());
  await page.getByRole('button', { name: 'Enviar sugestão' }).click();
  await expect(page.locator('.wf-toast--err')).toContainText('Você já sugeriu este título');

  const mod = await seedUser({ role: 'MODERATOR', passkeyVerified: true });
  const mctx = await browser.newContext();
  await signIn(mctx, mod.token);
  const admin = await mctx.newPage();
  await admin.goto('/admin/sugestoes');
  const card = admin.locator('.wf-ops-card').filter({ hasText: title });
  await expect(card).toContainText(`@${viewer.username}`);
  await expect(card).toContainText('Vale a maratona.');
  await card.getByRole('button', { name: 'Aceitar' }).click();
  await expect(admin.getByRole('status')).toContainText('Sugestão aceita');
  await expect(admin.locator('.wf-ops-card').filter({ hasText: title })).toHaveCount(0);

  await page.reload();
  await expect(
    page
      .getByRole('region', { name: 'Suas sugestões' })
      .getByRole('listitem')
      .filter({ hasText: title }),
  ).toContainText('Aceita');
  await vctx.close();
  await mctx.close();
});

test('links editor: the streamer adds, moves and hides a link', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'the dashboard is a desktop tool');
  const st = await seedUser({ role: 'STREAMER', passkeyVerified: true });
  const ctx = await browser.newContext();
  await signIn(ctx, st.token);
  const page = await ctx.newPage();
  await page.goto('/admin/links');
  const form = page
    .locator('form')
    .filter({ has: page.getByRole('heading', { name: 'Novo link' }) });
  await form.getByLabel('Nome do botão').fill('Letterboxd');
  await form.getByLabel('Endereço (https://)').fill('https://letterboxd.com/wiski');
  await form.getByRole('button', { name: 'Adicionar' }).click();
  await expect(page.getByRole('status')).toContainText('Link adicionado');
  const list = page.getByRole('list', { name: 'Links, na ordem da página' });
  await expect(list.getByRole('listitem').last()).toContainText('Letterboxd');
  await page.getByRole('button', { name: 'Subir Letterboxd' }).click();
  await expect(page.getByRole('status')).toContainText('Ordem salva');
  await expect(list.getByRole('listitem').nth(3)).toContainText('Letterboxd');
  await list
    .getByRole('listitem')
    .filter({ hasText: 'Letterboxd' })
    .getByRole('button', { name: 'Ocultar' })
    .click();
  await expect(list.getByRole('listitem').filter({ hasText: 'Letterboxd' })).toContainText(
    'Oculto',
  );

  const pub = await ctx.newPage();
  await pub.goto('/links');
  await expect(pub.locator('.wf-links__btn')).toHaveCount(4);
  await expect(pub.getByText('Letterboxd')).toHaveCount(0);

  // put the seed back as it was for the other runs
  await withDb((c) => c.query(`DELETE FROM "SocialLink" WHERE label = 'Letterboxd'`));
  await ctx.close();
});

test('phone: the bar has four tabs + "Mais", which opens Jogos, Oscar, Assistidos, Avaliações, Sugestões, Roleta, Bingo and Links', async ({
  page,
}, info) => {
  test.skip(!info.project.name.startsWith('mobile'), 'touch only');
  await page.goto('/');
  const bar = page.getByRole('navigation', { name: 'Principal (celular)' });
  await expect(bar.getByRole('link')).toHaveText(['Catálogo', 'Fila', 'Cronograma', 'Perfil']);
  const more = bar.getByRole('button', { name: /^Mais/ });
  await more.click();
  const menu = page.getByRole('list', { name: 'Mais páginas' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('link')).toHaveText([
    'Jogos',
    'Oscar',
    'Assistidos',
    'Avaliações',
    'Sugestões',
    'Roleta',
    'Bingo',
    'Emblemas',
    'Apoiadores',
    'Aniversários',
    'Links',
  ]);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await more.click();
  await menu.getByRole('link', { name: 'Links' }).click();
  await expect(page).toHaveURL(/\/links$/);
  await expect(menu).toBeHidden();
  await expect(bar.getByRole('button', { name: /você está em Links/ })).toBeVisible();
});

test('desktop: "Mais" opens a full-height drawer from the right that fades in, with the other pages and the footer pages', async ({
  page,
}, info) => {
  test.skip(info.project.name.startsWith('mobile'), 'desktop header only');
  await page.goto('/');
  const more = page.getByRole('navigation', { name: 'Principal' }).getByRole('button', {
    name: /^Mais/,
  });
  const drawer = page.locator('.wf-drawer');
  const main = page.getByRole('list', { name: 'Mais páginas' });
  await expect(main).toBeHidden();
  await more.click();
  await expect(main).toBeVisible();
  await expect(main.getByRole('link')).toHaveText([
    'Jogos',
    'Assistidos',
    'Avaliações',
    'Sugestões',
    'Roleta',
    'Bingo',
    'Emblemas',
    'Apoiadores',
    'Aniversários',
    'Links',
  ]);
  await expect(page.getByRole('list', { name: 'Informações' }).getByRole('link')).toHaveText([
    'Ranking',
    'Termos e privacidade',
    'Reembolso',
    'Media kit',
    'Contato',
  ]);
  // fades in to fully opaque, against the right edge, as tall as the window
  await expect.poll(() => drawer.evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
  const vp = page.viewportSize()!;
  const b = (await drawer.boundingBox())!;
  expect(Math.round(b.x + b.width)).toBe(vp.width);
  expect(Math.round(b.y)).toBe(0);
  expect(Math.round(b.height)).toBe(vp.height);
  expect(b.width).toBeLessThan(vp.width / 2);
  // the ✕ sits where the button is
  const btn = (await more.boundingBox())!;
  const x = (await page.getByRole('button', { name: 'Fechar menu' }).boundingBox())!;
  expect(Math.abs(x.x + x.width / 2 - (btn.x + btn.width / 2))).toBeLessThan(48);
  expect(Math.abs(x.y + x.height / 2 - (btn.y + btn.height / 2))).toBeLessThan(24);
  await page.screenshot({ path: 'test-results/drawer/mais-1280.png' });

  await page.keyboard.press('Escape');
  await expect(main).toBeHidden();
  await more.click();
  await page.getByRole('button', { name: 'Fechar menu' }).click();
  await expect(main).toBeHidden();
  await more.click();
  await page.mouse.click(40, vp.height / 2); // the veil closes it
  await expect(main).toBeHidden();

  await more.click();
  await main.getByRole('link', { name: 'Jogos' }).click();
  await expect(page).toHaveURL(/\/jogos$/);
  await expect(main).toBeHidden();
  await expect(more).toHaveAccessibleName(/você está em Jogos/);
  await more.click();
  await expect(main.getByRole('link', { name: 'Jogos' })).toHaveAttribute('aria-current', 'page');
});

test('assistidos: watched titles with posters, filter by kind, cards open the title page', async ({
  page,
}) => {
  await page.goto('/assistidos');
  await expect(page.getByRole('heading', { level: 1, name: 'Assistidos' })).toBeVisible();
  const filter = page.getByRole('navigation', { name: 'Filtrar por tipo' });
  await expect(filter.getByRole('link', { name: 'Todos' })).toHaveAttribute('aria-current', 'page');
  const cards = page.locator('.wf-seen__card');
  await expect(cards.first()).toBeVisible();
  await expect(cards.first()).toContainText('Assistido em');
  await expect(cards.first().locator('img')).toHaveAttribute('src', /^\/media\//);
  await filter.getByRole('link', { name: 'Franquias' }).click();
  await expect(page).toHaveURL(/tipo=franquias/);
  await expect(filter.getByRole('link', { name: 'Franquias' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await filter.getByRole('link', { name: 'Filmes' }).click();
  const first = page.locator('.wf-seen__card').first();
  const href = await first.getAttribute('href');
  expect(href).toMatch(/^\/filmes\//);
  await first.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});

test('assistidos: search by name, accents and case ignored, kind filter kept', async ({ page }) => {
  await page.goto('/assistidos');
  // the search field must not widen the page: on a phone the layout once grew to 444 px, which
  // scrollWidth can't see (the layout viewport grows with it)
  expect(await page.evaluate(() => window.innerWidth)).toBe(page.viewportSize()!.width);
  const cards = page.locator('.wf-seen__card');
  const title = (await cards.first().locator('.wf-seen__title').textContent())!.trim();
  // the longest word of the first title, upper case and without accents
  const word = title
    .split(/\s+/)
    .sort((a, b) => b.length - a.length)[0]!
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toUpperCase();
  const search = page.getByRole('search');
  await search.getByLabel('Buscar nos assistidos').fill(word);
  await search.getByRole('button', { name: 'Buscar' }).click();
  await expect(page).toHaveURL(new RegExp(`[?&]q=${encodeURIComponent(word)}`));
  await expect(page.locator('.wf-seen__count')).toContainText(`para “${word}”`);
  await expect(cards.filter({ hasText: title }).first()).toBeVisible();
  // the kind filter keeps the search
  const filter = page.getByRole('navigation', { name: 'Filtrar por tipo' });
  await expect(filter.getByRole('link', { name: 'Filmes' })).toHaveAttribute(
    'href',
    new RegExp(`tipo=filmes&q=${encodeURIComponent(word)}`),
  );
  // nothing found → a message and a way back
  await search.getByLabel('Buscar nos assistidos').fill('zzqx nada');
  await search.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.locator('.wf-seen__count')).toHaveText(
    'Nenhum título assistido encontrado para “zzqx nada”.',
  );
  await expect(cards).toHaveCount(0);
  await search.getByRole('link', { name: 'Limpar' }).click();
  await expect(page).toHaveURL(/\/assistidos$/);
  await expect(cards.first()).toBeVisible();
});

test('assistidos: "Vistos fora da live" on the same wall after the live ones, and their own filter', async ({
  page,
}, info) => {
  // a copy of a watched movie, marked as watched by Iara off stream (archived, so it doesn't
  // count towards the live catalog limit; long ago, so it's no one's newest)
  const title = `Visto fora ${info.project.name}`;
  const slug = `visto-fora-${info.project.name}-${Date.now().toString(36)}`;
  await withDb((c) =>
    c.query(
      `INSERT INTO "CatalogItem"
       SELECT (jsonb_populate_record(NULL::"CatalogItem", to_jsonb(i) || jsonb_build_object(
         'id', gen_random_uuid(), 'slug', $1::text, 'title', $2::text, 'offStream', true,
         'status', 'ARCHIVED', 'archivedAt', now(), 'watchedAt', '2020-01-01T12:00:00Z',
         'slot', NULL, 'wikidataId', NULL))).*
       FROM "CatalogItem" i WHERE i.status = 'WATCHED' AND i.kind = 'MOVIE' LIMIT 1`,
      [slug, title],
    ),
  );
  try {
    await page.goto('/assistidos');
    // one wall: the live ones first, then the off-stream ones (tagged), ours among them
    const wall = page.getByRole('list', { name: 'Parede de pôsteres dos títulos assistidos' });
    const tags = await wall
      .locator('.wf-seen__card')
      .evaluateAll((cards) => cards.map((c) => !!c.querySelector('.wf-seen__off')));
    expect(tags.length).toBeGreaterThan(1);
    expect(tags[0]).toBe(false);
    expect(tags.indexOf(true)).toBeGreaterThan(0);
    expect(tags.slice(tags.indexOf(true)).every(Boolean)).toBe(true); // no live one after
    await expect(wall.locator('.wf-seen__card', { hasText: title })).toHaveCount(1);

    // the Filmes tab has only what was watched on stream (2026-11-22)
    await page.goto('/assistidos?tipo=filmes');
    await expect(page.locator('.wf-seen__card').first()).toBeVisible();
    await expect(page.locator('.wf-seen__card', { hasText: title })).toHaveCount(0);
    await expect(page.locator('.wf-seen__off')).toHaveCount(0);

    const filter = page.getByRole('navigation', { name: 'Filtrar por tipo' });
    await filter.getByRole('link', { name: 'Vistos fora da live' }).click();
    await expect(page).toHaveURL(/tipo=fora-da-live/);
    await expect(filter.getByRole('link', { name: 'Vistos fora da live' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const cards = page.locator('.wf-seen__card');
    await expect(cards.filter({ hasText: title })).toHaveCount(1);
    await expect(cards.locator('.wf-seen__off')).toHaveCount(await cards.count());
    // six choices fit a phone: they wrap, the page never scrolls sideways
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      page.viewportSize()!.width,
    );
    await page.screenshot({ path: `test-results/assistidos-fora-${info.project.name}.png` });
  } finally {
    await withDb((c) => c.query(`DELETE FROM "CatalogItem" WHERE slug = $1`, [slug]));
  }
});

test('cronograma: posters next to the titles and "Próximas temporadas" from the dashboard', async ({
  page,
}, info) => {
  await page.goto('/cronograma');
  const thumb = page.locator('.wf-cron__thumb img').first();
  await expect(thumb).toHaveAttribute('src', /^\/media\//);
  const panel = page.getByRole('complementary', { name: 'Próximas temporadas' });
  await expect(panel).toBeVisible();
  // the seed: a catalog series (poster + link) and one that is only a name
  await expect(panel.locator('a.wf-rel__row').first()).toHaveAttribute('href', /^\/series\//);
  await expect(panel).toContainText('Temporada 4');
  await expect(panel).toContainText('Bosque Sombrio');
  await expect(
    panel.locator('div.wf-rel__row').filter({ hasText: 'Bosque Sombrio' }),
  ).toContainText('Temporada 2');
  // only the year is known, with its own poster
  const mare = panel.locator('div.wf-rel__row').filter({ hasText: 'Maré Alta' });
  await expect(mare).toContainText(`Previsão: ${new Date().getUTCFullYear() + 1}`);
  await expect(mare.locator('.wf-rel__thumb img')).toHaveAttribute('src', /^\/media\//);

  // wide screens (2026-12-21): its title level with the first date, its card with the first live's
  if (info.project.name === 'desktop-1280') {
    // measured in one go: the page may still be easing in
    const [title, date, card, live] = await page.evaluate(() =>
      [
        '.wf-cron__aside-title',
        '.wf-cron__date',
        '.wf-cron__aside-card',
        '.wf-cron__day > :is(.wf-cron__session, .wf-cron__off)',
      ].map((sel) => document.querySelector(sel)!.getBoundingClientRect().top),
    );
    expect(Math.abs(title! - date!)).toBeLessThan(1);
    expect(Math.abs(card! - live!)).toBeLessThan(1);
  }
  await page.locator('.wf-cron__layout').scrollIntoViewIfNeeded();
  await page.locator('.wf-cron__layout').screenshot({
    path: `test-results/cronograma-colunas-${info.project.name}.png`,
  });
});

test('estreias: a moderator adds a release and it shows on the Cronograma', async ({
  browser,
}, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'the dashboard is a desktop tool');
  const mod = await seedUser({ role: 'MODERATOR', passkeyVerified: true });
  const ctx = await browser.newContext();
  await signIn(ctx, mod.token);
  const page = await ctx.newPage();
  await page.goto('/admin/estreias');
  const form = page
    .locator('form')
    .filter({ has: page.getByRole('heading', { name: 'Nova estreia' }) });
  const name = `Série E2E ${Date.now().toString(36)}`;
  await form.getByLabel('Nome da série').fill(name);
  await form.getByLabel('Temporada').fill('Temporada 9');
  const soon = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  await form.getByLabel('Data de estreia').fill(soon);
  await form.getByLabel('Observação (opcional)').fill('Netflix');
  await form.getByRole('button', { name: 'Adicionar' }).click();
  await expect(page.getByRole('status')).toContainText('Estreia adicionada');
  await expect(page.locator('.wf-ops-card').filter({ hasText: name })).toContainText('Netflix');

  const pub = await ctx.newPage();
  await pub.goto('/cronograma');
  const panel = pub.getByRole('complementary', { name: 'Próximas temporadas' });
  await expect(panel).toContainText(name);
  await expect(panel).toContainText('Temporada 9');

  await withDb((c) => c.query(`DELETE FROM "SeasonRelease" WHERE title = $1`, [name]));
  await ctx.close();
});

test('estreias: only the year and an own poster; the Cronograma shows "Previsão" and the poster', async ({
  browser,
}, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'the dashboard is a desktop tool');
  mkdirSync(DIR, { recursive: true });
  const poster = join(DIR, 'release-poster.jpg');
  const raw = Buffer.alloc(700 * 1050 * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 17 + (i >> 8)) & 0xff;
  await sharp(raw, { raw: { width: 700, height: 1050, channels: 3 } })
    .jpeg({ quality: 80 })
    .toFile(poster);

  const mod = await seedUser({ role: 'MODERATOR', passkeyVerified: true });
  const ctx = await browser.newContext();
  await signIn(ctx, mod.token);
  const page = await ctx.newPage();
  await page.goto('/admin/estreias');
  const form = page
    .locator('form')
    .filter({ has: page.getByRole('heading', { name: 'Nova estreia' }) });
  const name = `Ano E2E ${Date.now().toString(36)}`;
  const year = String(new Date().getFullYear() + 2);
  await form.getByLabel('Nome da série').fill(name);
  await form.getByLabel('Temporada').fill('Temporada 2');
  await form.getByLabel('Só sei o ano').check();
  await expect(form.getByLabel('Data de estreia')).toHaveCount(0);
  await form.getByLabel('Ano previsto').fill(year);
  await form.locator('input[type=file]').setInputFiles(poster);
  await expect(form.locator('.wf-drop--poster img')).toBeVisible({ timeout: 30_000 });
  await form.getByRole('button', { name: 'Adicionar' }).click();
  await expect(page.getByRole('status')).toContainText('Estreia adicionada');
  const card = page.locator('.wf-ops-card').filter({ hasText: name });
  await expect(card).toContainText(`Previsão: ${year}`);
  await expect(card).toContainText('Pôster próprio');

  const pub = await ctx.newPage();
  await pub.goto('/cronograma');
  const row = pub
    .getByRole('complementary', { name: 'Próximas temporadas' })
    .locator('.wf-rel__row')
    .filter({ hasText: name });
  await expect(row).toContainText(`Previsão: ${year}`);
  await expect(row.locator('.wf-rel__thumb img')).toHaveAttribute('src', /^\/media\//);

  await withDb((c) => c.query(`DELETE FROM "SeasonRelease" WHERE title = $1`, [name]));
  await ctx.close();
});
