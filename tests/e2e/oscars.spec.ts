/**
 * /oscar (2026-12-12): the countdown hero with Iara's statuette picture, the board of every
 * category (black cards with a gold edge, like her reference), the tab in the header bar, and
 * Admin › Oscar filling a category with its contenders and a winner. 2026-12-13: guesses and
 * the ranking of right guesses.
 */
import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { seedUser, signIn, withDb } from './support/seed';

const SHOTS = 'test-results/oscars';
mkdirSync(SHOTS, { recursive: true });
const clear = () => withDb((c) => c.query(`DELETE FROM "AppSetting" WHERE key = 'oscars'`));

test('the Oscar page: countdown over the statuette, 24 category cards, the tab', async ({
  page,
}, info) => {
  const phone = info.project.name.startsWith('mobile');
  if (!phone) await page.setViewportSize({ width: 1440, height: 900 });
  await clear();
  await page.goto('/oscar');
  await expect(page.getByRole('heading', { level: 1, name: 'Oscar 2027' })).toBeVisible();
  await expect(page.locator('.wf-oscars__when')).toContainText(
    '99ª cerimônia · domingo, 14 de março de 2027, às 20h (horário de Brasília)',
  );
  const timer = page.getByRole('timer');
  await expect(timer).toHaveAttribute('aria-label', /^Começa em \d+ dias/);
  await expect(page.locator('.wf-oscars__next')).toHaveText('Os indicados saem em 21 de janeiro.');
  // the hero picture really loads
  const hero = page.locator('.wf-oscars__hero-img');
  await expect
    .poll(() => hero.evaluate((i) => (i as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);

  // "Categorias" right under the hero (2026-12-21), without the room a page leaves for the header
  const gap = await page.evaluate(
    () =>
      document.querySelector('#oscar-categorias')!.getBoundingClientRect().top -
      document.querySelector('.wf-oscars__hero')!.getBoundingClientRect().bottom,
  );
  expect(Math.round(gap)).toBe(phone ? 24 : 44);

  const cards = page.locator('.wf-oscars__card');
  await expect(cards).toHaveCount(24);
  await expect(cards.first().locator('h3')).toHaveText('Melhor filme');
  await expect(cards.first()).toContainText('Indicados em 21 de janeiro');
  await expect(cards.first().locator('.wf-oscars__statue')).toBeVisible();
  // five cards in a row on a wide screen, two on a phone
  const xs = await cards.evaluateAll((els) =>
    els.slice(0, 6).map((e) => Math.round(e.getBoundingClientRect().top)),
  );
  const perRow = xs.filter((y) => y === xs[0]).length;
  expect(perRow).toBe(phone ? 2 : 5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );

  // the tab: in the header bar on a computer, in "Mais" on a phone
  if (!phone) {
    await expect(
      page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Oscar' }),
    ).toHaveAttribute('aria-current', 'page');
  }
  await page.screenshot({ path: `${SHOTS}/oscar-top-${info.project.name}.png` });
  await page.locator('#oscar-categorias').evaluate((h) => h.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/oscar-board-${info.project.name}.png` });
});

test('Admin › Oscar: contenders and a winner reach the board', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'one run is enough');
  await clear();
  const mod = await seedUser({ role: 'MODERATOR', passkeyVerified: true });
  const ctx = await browser.newContext();
  await signIn(ctx, mod.token);
  const page = await ctx.newPage();
  try {
    await page.goto('/admin/oscar');
    await expect(page.getByRole('heading', { name: 'Cerimônia e categorias' })).toBeVisible();
    // 2026-12-12: "Salvar" sits in the dates row, to the right, and scrolls with the page
    const saveBtn = page.getByRole('button', { name: 'Salvar quadro do Oscar' });
    const date = (await page.getByLabel('Anúncio dos indicados').boundingBox())!;
    const btn = (await saveBtn.boundingBox())!;
    expect(btn.x).toBeGreaterThan(date.x + date.width);
    // it fills the rest of the row, up to the card's right edge
    const form = (await page.locator('form.wf-oscars-admin').boundingBox())!;
    expect(form.x + form.width - (btn.x + btn.width)).toBeLessThan(30);
    expect(Math.abs(btn.y + btn.height - (date.y + date.height))).toBeLessThanOrEqual(2);
    expect(await saveBtn.evaluate((e) => getComputedStyle(e.parentElement!).position)).toBe(
      'static',
    );
    await page.screenshot({ path: `${SHOTS}/admin-oscar-top.png` });
    // the three dates never overlap one another
    const boxes = await Promise.all(
      ['Edição', 'Cerimônia (horário de Brasília)', 'Anúncio dos indicados'].map(
        async (l) => (await page.getByLabel(l).boundingBox())!,
      ),
    );
    expect(boxes[0]!.x + boxes[0]!.width).toBeLessThanOrEqual(boxes[1]!.x);
    expect(boxes[1]!.x + boxes[1]!.width).toBeLessThanOrEqual(boxes[2]!.x);
    await page.locator('.wf-oscars-admin__cat').last().scrollIntoViewIfNeeded();
    await expect(saveBtn).not.toBeInViewport();
    await saveBtn.scrollIntoViewIfNeeded();
    const atriz = page.locator('.wf-oscars-admin__cat').filter({
      has: page.locator('input[value="Melhor atriz"]'),
    });
    await atriz.locator('textarea').fill('Atriz Um — Filme Um\nAtriz Dois — Filme Dois');
    await expect(atriz.getByText('Indicados (2 de 5)')).toBeVisible();
    // 2026-12-13: the winner is picked in "Vencedor" (it writes the "*" into the list)
    await atriz.getByLabel('Vencedor').selectOption({ label: 'Atriz Um — Filme Um' });
    await expect(atriz.locator('textarea')).toHaveValue(
      '* Atriz Um — Filme Um\nAtriz Dois — Filme Dois',
    );
    await atriz.getByLabel('Observação (opcional)').fill('Cinco indicadas');
    const saved = page.waitForResponse((r) => r.url().endsWith('/api/v1/admin/oscars'));
    await page.getByRole('button', { name: 'Salvar quadro do Oscar' }).click();
    const res = await saved;
    expect(res.status(), await res.text()).toBe(200);
    await expect(page.getByRole('status')).toContainText('Quadro do Oscar salvo');

    await page.goto('/oscar');
    const card = page.locator('.wf-oscars__card').filter({
      has: page.getByRole('heading', { name: 'Melhor atriz', exact: true }),
    });
    await expect(card.locator('.wf-oscars__note')).toHaveText('Cinco indicadas');
    await expect(card.locator('.wf-oscars__nominees li')).toHaveCount(2);
    const winner = card.locator('li.is-winner');
    await expect(winner.locator('.wf-oscars__nominee')).toHaveText('Atriz Um');
    await expect(winner.locator('.wf-oscars__work')).toHaveText('Filme Um');
    await expect(winner.locator('.wf-oscars__won')).toHaveText('Vencedor');
    // with contenders on the board, the "saem em" line under the countdown goes away
    await expect(page.locator('.wf-oscars__next')).toHaveCount(0);
    await card.scrollIntoViewIfNeeded();
    await card.screenshot({ path: `${SHOTS}/oscar-card-filled.png` });
  } finally {
    await ctx.close();
    await clear();
  }
});

/** A board with two decided-or-not categories, ids fixed so guesses can be seeded. */
async function seedBoard(winners: { atriz?: string; ator?: string } = {}) {
  const nominee = (id: string, name: string, cat: 'atriz' | 'ator') => ({
    id,
    name,
    work: `Filme ${id.toUpperCase()}`,
    winner: winners[cat] === id,
  });
  const categories = [
    ['filme', 'Melhor filme'],
    ['atriz', 'Melhor atriz'],
    ['ator', 'Melhor ator'],
  ].map(([key, name]) => ({
    key,
    name,
    note: null,
    nominees:
      key === 'atriz'
        ? [nominee('a1', 'Atriz Um', 'atriz'), nominee('a2', 'Atriz Dois', 'atriz')]
        : key === 'ator'
          ? [nominee('b1', 'Ator Um', 'ator'), nominee('b2', 'Ator Dois', 'ator')]
          : [],
  }));
  const value = JSON.stringify({
    edition: 99,
    ceremonyAt: '2027-03-14T23:00:00.000Z',
    nominationsOn: '2027-01-21',
    categories,
  });
  await withDb((c) =>
    c.query(
      `INSERT INTO "AppSetting"(key, value, "updatedAt") VALUES ('oscars', $1::jsonb, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = now()`,
      [value],
    ),
  );
}
const clearGuesses = () => withDb((c) => c.query(`DELETE FROM "OscarGuess"`));

test('guesses: a viewer picks, changes and takes back; a guest is asked to sign in', async ({
  browser,
  page,
}, info) => {
  const phone = info.project.name.startsWith('mobile');
  await clearGuesses();
  await seedBoard();
  try {
    await page.goto('/oscar');
    await expect(page.getByRole('link', { name: 'Entrar para palpitar' })).toBeVisible();
    await expect(page.locator('.wf-oscars__pick')).toHaveCount(0);

    const viewer = await seedUser();
    const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 780 } } : {});
    await signIn(ctx, viewer.token);
    const me = await ctx.newPage();
    await me.goto('/oscar');
    const bar = me.locator('.wf-oscars__guess-bar');
    await expect(bar).toContainText('Seus palpites: 0 de 2.');
    const atriz = me.locator('.wf-oscars__card').filter({
      has: me.getByRole('heading', { name: 'Melhor atriz', exact: true }),
    });
    const um = atriz.getByRole('button', { name: /Atriz Um/ });
    const dois = atriz.getByRole('button', { name: /Atriz Dois/ });
    expect((await um.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await um.click();
    await expect(um).toHaveAttribute('aria-pressed', 'true');
    await expect(bar).toContainText('Seus palpites: 1 de 2.');
    await dois.click();
    await expect(dois).toHaveAttribute('aria-pressed', 'true');
    await expect(um).toHaveAttribute('aria-pressed', 'false');
    await me.reload();
    await expect(dois).toHaveAttribute('aria-pressed', 'true');
    await expect(atriz.locator('.wf-oscars__mine')).toHaveText('Seu palpite');
    await atriz.scrollIntoViewIfNeeded();
    await me.waitForTimeout(250);
    await me.screenshot({ path: `${SHOTS}/guess-${info.project.name}.png` });
    await dois.click();
    await expect(dois).toHaveAttribute('aria-pressed', 'false');
    await expect(bar).toContainText('Seus palpites: 0 de 2.');
    await ctx.close();
  } finally {
    await clearGuesses();
    await clear();
  }
});

test('ranking: right guesses once winners are marked, and each card says if you got it', async ({
  browser,
}, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'one run is enough');
  await clearGuesses();
  const [ana, bia] = await Promise.all([
    seedUser({ username: 'ana_palpite' }),
    seedUser({ username: 'bia_palpite' }),
  ]);
  const guess = (u: { id: string }, category: string, nominee: string) =>
    withDb((c) =>
      c.query(
        `INSERT INTO "OscarGuess"(edition, "userId", category, "nomineeId", "updatedAt") VALUES (99, $1, $2, $3, now())`,
        [u.id, category, nominee],
      ),
    );
  try {
    await seedBoard();
    await Promise.all([
      guess(ana, 'atriz', 'a1'),
      guess(ana, 'ator', 'b2'),
      guess(bia, 'atriz', 'a2'),
      guess(bia, 'ator', 'b2'),
    ]);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signIn(ctx, bia.token);
    const page = await ctx.newPage();
    await page.goto('/oscar');
    const ranking = page.getByRole('region', { name: 'Ranking dos palpites' });
    await expect(ranking).toContainText(
      'O ranking aparece quando o primeiro vencedor for anunciado.',
    );
    await expect(ranking).toContainText('2 pessoas já palpitaram.');

    await seedBoard({ atriz: 'a1', ator: 'b2' });
    await page.reload();
    await expect(ranking).toContainText('2 de 3 categorias anunciadas.');
    const rows = ranking.locator('.wf-oscars__rank li');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('@ana_palpite');
    await expect(rows.nth(0)).toContainText('2 acertos');
    await expect(rows.nth(1)).toContainText('@bia_palpite');
    await expect(rows.nth(1)).toContainText('1 acerto');
    await expect(ranking.locator('.wf-oscars__me')).toHaveText('Você: 1 acerto · 2º lugar');
    // decided categories are closed and say how the guess went
    const atriz = page.locator('.wf-oscars__card').filter({
      has: page.getByRole('heading', { name: 'Melhor atriz', exact: true }),
    });
    await expect(atriz.locator('.wf-oscars__pick')).toHaveCount(0);
    await expect(atriz.locator('.wf-oscars__verdict')).toHaveText('Não foi dessa vez');
    const ator = page.locator('.wf-oscars__card').filter({
      has: page.getByRole('heading', { name: 'Melhor ator', exact: true }),
    });
    await expect(ator.locator('.wf-oscars__verdict')).toHaveText('Você acertou');
    await ator.screenshot({ path: `${SHOTS}/card-verdict.png` });
    await ranking.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await ranking.screenshot({ path: `${SHOTS}/ranking.png` });
    await ctx.close();
  } finally {
    await clearGuesses();
    await clear();
  }
});
