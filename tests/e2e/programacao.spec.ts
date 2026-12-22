/**
 * Programação (2026-12-22): Cronograma and Fila in one page. The next live, the board, the lives
 * after it, the Fila with only what has no live yet, and what was just watched. The old addresses
 * lead here. Uses the dev seed (a live tomorrow with a sponsored movie, a funded series and a
 * funded franchise waiting) plus two lives of its own: one next week, one that ended yesterday.
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { withDb } from './support/seed';

const SHOTS = 'test-results/programacao';
mkdirSync(SHOTS, { recursive: true });

test('in order: the next live, the board, later lives, the Fila, what just played', async ({
  page,
}, info) => {
  const id = randomUUID();
  const ended = randomUUID();
  await withDb(async (c) => {
    await c.query(
      `INSERT INTO "StreamSession"(id, "startsAt", "capacityMinutes", status, "publicNote", "updatedAt")
       VALUES ($1, now() + interval '9 days', 240, 'PLANNED', 'Noite de teste', now())`,
      [id],
    );
    await c.query(
      `INSERT INTO "StreamSession"(id, "startsAt", "startedAt", "endsAt", "capacityMinutes", status, "updatedAt")
       VALUES ($1, now() - interval '26 hours', now() - interval '26 hours', now() - interval '22 hours', 240, 'DONE', now())`,
      [ended],
    );
    await c.query(
      `INSERT INTO "LiveSegment"(id, "sessionId", kind, label, minutes, status, "doneAt", "createdAt")
       VALUES ($1, $2, 'EVENT', 'Karaokê de teste', 40, 'DONE', now() - interval '22 hours', now() - interval '30 hours')`,
      [randomUUID(), ended],
    );
  });
  try {
    await page.goto('/programacao');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Programação');
    expect(await page.locator('main h2').allInnerTexts()).toEqual([
      expect.stringMatching(/^(?:hoje|amanhã|\S+, \d\d\/\d\d), \d+h/i),
      expect.stringMatching(/^painel de sessões$/i),
      expect.stringMatching(/^próximas lives$/i),
      expect.stringMatching(/^próximas temporadas$/i),
      expect.stringMatching(/^na fila, esperando uma data$/i),
      expect.stringMatching(/^acabou de passar$/i),
    ]);

    // the next live has the sponsored movie, with its time; the Fila doesn't repeat it
    const next = page.locator('.wf-next');
    const booked = await next.locator('.wf-next__titles b').first().innerText();
    await expect(next.locator('time').first()).toHaveText(/^\d+h(?:\d\d)?$/);
    const fila = page.getByRole('region', { name: 'Na fila, esperando uma data' });
    const names = await fila.locator('b').allInnerTexts();
    expect(names.length).toBeGreaterThan(0);
    expect(names).not.toContain(booked);
    await expect(fila.getByRole('link').first()).toHaveAttribute(
      'href',
      /^\/(?:filmes|series|franquias|animes)\//,
    );

    // the live nine days from now, with its note and no titles yet; not the next one again
    const later = page.getByRole('region', { name: 'Próximas lives' });
    await expect(later).toContainText('Noite de teste');
    await expect(later).toContainText('Os títulos ainda não foram escolhidos.');
    await expect(later).not.toContainText(booked);

    const past = page.getByRole('region', { name: 'Acabou de passar' });
    await expect(past).toContainText('Karaokê de teste');
    await expect(past.getByRole('link', { name: /Ver tudo o que passou/ })).toHaveAttribute(
      'href',
      '/assistidos',
    );
    // "Dias sem live" left the public page
    await expect(page.locator('main')).not.toContainText('Sem live');
    expect(await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth])).toEqual([
      page.viewportSize()!.width,
      page.viewportSize()!.width,
    ]);
    await page.waitForTimeout(700); // the page's fade-in
    await page.screenshot({ path: `${SHOTS}/${info.project.name}.png`, fullPage: true });
  } finally {
    await withDb((c) => c.query(`DELETE FROM "StreamSession" WHERE id = ANY($1)`, [[id, ended]]));
  }
});

test('the old addresses lead here, the Fila one straight to its part', async ({ page }) => {
  const res = await page.request.get('/cronograma', { maxRedirects: 0 });
  expect(res.status()).toBe(308);
  expect(res.headers().location).toMatch(/\/programacao$/);
  await page.goto('/fila');
  await expect(page).toHaveURL(/\/programacao#fila$/);
  await expect(page.locator('#fila')).toBeInViewport();
});
