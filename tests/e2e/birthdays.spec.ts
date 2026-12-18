/**
 * Aniversários (2026-12-18): a moderator marks birthdays in Admin › Aniversários; the public tab
 * lists today's first, then month by month. Screenshots go to test-results/birthdays.
 */
import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { seedUser, signIn, withDb } from './support/seed';

const SHOTS = 'test-results/birthdays';
mkdirSync(SHOTS, { recursive: true });

const sp = (offsetDays: number) => {
  const [, m, d] = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(new Date(Date.now() + offsetDays * 86_400_000))
    .split('-')
    .map(Number);
  return { month: m!, day: d! };
};
const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

test('a moderator marks birthdays and the public tab lists them', async ({
  browser,
  page,
}, info) => {
  const tag = info.project.name.startsWith('mobile') ? 'm' : 'd';
  const today = await seedUser({ username: `hoje_${tag}_bday` });
  const later = await seedUser({ username: `logo_${tag}_bday` });
  const t = sp(0);
  const soon = sp(10);
  try {
    if (tag === 'd') {
      const mod = await seedUser({ role: 'MODERATOR', passkeyVerified: true });
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await signIn(ctx, mod.token);
      const admin = await ctx.newPage();
      await admin.goto('/admin/aniversarios');
      for (const [u, d] of [
        [today.username!, t],
        [later.username!, soon],
      ] as const) {
        await admin.getByLabel('Nome de usuário').fill(`@${u}`);
        await admin.getByLabel('Dia').fill(String(d.day));
        await admin.getByLabel('Mês').selectOption(String(d.month));
        await admin.getByRole('button', { name: 'Salvar aniversário' }).click();
        await expect(admin.getByRole('status')).toHaveText(
          `Aniversário de @${u} salvo: ${d.day} de ${MONTHS[d.month - 1]}.`,
        );
      }
      // a day that doesn't exist is caught before sending
      await admin.getByLabel('Nome de usuário').fill(`@${today.username}`);
      await admin.getByLabel('Dia').fill('31');
      await admin.getByLabel('Mês').selectOption('4');
      await admin.getByRole('button', { name: 'Salvar aniversário' }).click();
      await expect(admin.getByRole('status')).toHaveText('Esse dia não existe nesse mês.');
      const saved = admin.getByRole('region', { name: /Aniversários salvos/ });
      await expect(saved.getByText(`@${today.username}`)).toBeVisible();
      await expect(saved.locator('li', { hasText: `@${today.username}` })).toContainText('hoje');
      await admin.screenshot({ path: `${SHOTS}/admin.png` });
      await ctx.close();
    } else {
      await withDb((c) =>
        c.query(
          `INSERT INTO "Birthday"("userId", month, day, "updatedAt") VALUES ($1, $2, $3, now()), ($4, $5, $6, now())`,
          [today.id, t.month, t.day, later.id, soon.month, soon.day],
        ),
      );
    }

    await page.goto('/aniversarios');
    await expect(page.getByRole('heading', { level: 1, name: 'Aniversários' })).toBeVisible();
    const hoje = page.getByRole('region', { name: 'Hoje' });
    await expect(hoje.getByRole('link', { name: `@${today.username}` })).toBeVisible();
    await expect(page.getByRole('link', { name: `@${later.username}` })).toBeVisible();
    await expect(page.locator('.wf-bday__person', { hasText: `@${later.username}` })).toContainText(
      `${soon.day} de ${MONTHS[soon.month - 1]}`,
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      page.viewportSize()!.width,
    );
    await page.screenshot({ path: `${SHOTS}/public-${info.project.name}.png`, fullPage: true });
  } finally {
    await withDb((c) =>
      c.query(`DELETE FROM "Birthday" WHERE "userId" = ANY($1)`, [[today.id, later.id]]),
    );
  }
});
