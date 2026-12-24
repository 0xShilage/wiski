/**
 * The panel's three areas (2026-12-24, docs/phase-6 §90–92): the areas and what each person sees,
 * a personal record that stays after a reload and never shows for someone else, colors by hand,
 * an idea, the catalog as a list, and "Quem pode o quê" from the streamer's side to the moderator's.
 */
import { expect, test, type Browser, type Page } from '@playwright/test';
import type { RoleName } from '../../src/lib/roles';
import { seedUser, signIn, withDb } from './support/seed';

async function staff(browser: Browser, role: RoleName, viewport = { width: 1440, height: 900 }) {
  const u = await seedUser({ role, passkeyVerified: true });
  const ctx = await browser.newContext({ viewport });
  await signIn(ctx, u.token);
  return { ...u, ctx, page: await ctx.newPage() };
}
const noSideways = async (page: Page, width: number) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
    page.url(),
  ).toBeLessThanOrEqual(width);

test('three areas: the pills switch the side menu', async ({ browser }, info) => {
  test.skip(info.project.name === 'mobile-360', 'desktop layout');
  const { ctx, page } = await staff(browser, 'STREAMER');
  await page.goto('/admin/hoje');
  const areas = page.getByRole('navigation', { name: 'Áreas do painel' });
  await areas.getByRole('link', { name: 'Vida pessoal' }).click();
  await expect(page).toHaveURL(/\/admin\/vida$/);
  const nav = page.getByRole('navigation', { name: 'Seções do painel' });
  await expect(nav.getByRole('link')).toHaveText([
    'Meu dia',
    'Agenda',
    'Finanças',
    'Rotina',
    'Planos',
  ]);
  await areas.getByRole('link', { name: 'Redes sociais' }).click();
  await expect(page).toHaveURL(/\/admin\/redes$/);
  await expect(nav.getByRole('link', { name: 'Notícias' })).toBeVisible();
  await ctx.close();
});

test('Vida pessoal: kept, painted by hand, encrypted, and only for its owner', async ({
  browser,
}, info) => {
  test.skip(info.project.name === 'mobile-360', 'desktop layout');
  const { ctx, page, id } = await staff(browser, 'STREAMER');
  await page.goto('/admin/financas');
  await page.getByRole('textbox', { name: 'O que foi' }).fill('Feira de sábado');
  await page.getByRole('textbox', { name: 'Valor em reais' }).fill('58,40');
  await page.getByRole('button', { name: 'Lançar gasto' }).click();
  await expect(page.getByText('Feira de sábado').first()).toBeVisible();
  await page.getByRole('button', { name: 'À mão' }).click();
  await page.getByRole('button', { name: 'Rosa', exact: true }).click();
  const dot = page.getByRole('button', { name: 'Pintar Feira de sábado' }).first();
  await dot.click();
  await expect(dot).toHaveAttribute('data-cor', 'rosa');
  await page.waitForLoadState('networkidle');
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Pintar Feira de sábado' }).first(),
  ).toHaveAttribute('data-cor', 'rosa');
  // the database holds no readable word of it
  const stored = await withDb(
    async (c) =>
      (
        await c.query(
          `SELECT encode(data, 'escape') AS d FROM "PersonalRecord" WHERE "userId" = $1`,
          [id],
        )
      ).rows as { d: string }[],
  );
  expect(stored.length).toBeGreaterThan(0);
  expect(stored.map((r) => r.d).join()).not.toMatch(/Feira|5840/);
  await ctx.close();

  const other = await staff(browser, 'SUPER_MODERATOR');
  await other.page.goto('/admin/financas');
  await expect(other.page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(other.page.getByText('Feira de sábado')).toHaveCount(0);
  await other.ctx.close();
});

test('Catálogo as a list: filters, marks and opens a title of any kind', async ({
  browser,
}, info) => {
  test.skip(info.project.name === 'mobile-360', 'desktop layout');
  const { ctx, page } = await staff(browser, 'MODERATOR');
  await page.goto('/admin/catalogo');
  await page.getByRole('button', { name: 'Ver como lista' }).click();
  await expect(page).toHaveURL(/ver=lista/);
  await page.getByRole('searchbox', { name: 'Buscar no catálogo' }).fill('cronicas');
  const row = page.getByRole('row', { name: /Crônicas do Bosque/ });
  await expect(row).toBeVisible();
  await row.getByRole('checkbox').check();
  await expect(page.getByRole('group', { name: 'Mudar os marcados' })).toContainText(
    '1 título marcado',
  );
  await row.getByRole('button', { name: /Crônicas do Bosque/ }).click();
  await expect(page).toHaveURL(/tipo=series&item=.+&ver=lista/);
  await expect(
    page.getByRole('region', { name: 'Editor' }).getByLabel('Título', { exact: true }),
  ).toHaveValue('Crônicas do Bosque');
  await page.getByRole('button', { name: 'Ver como pôsteres' }).click();
  await expect(page.getByRole('navigation', { name: 'Tipos de título' })).toBeVisible();
  await ctx.close();
});

test('"Quem pode o quê": what the streamer closes disappears for that moderator', async ({
  browser,
}, info) => {
  test.skip(info.project.name === 'mobile-360', 'desktop layout');
  const mod = await staff(browser, 'MODERATOR');
  const st = await staff(browser, 'STREAMER');
  await st.page.goto('/admin/configuracoes');
  const place = (label: string) =>
    st.page.getByRole('combobox', { name: `${label}, @${mod.username}` });
  await place('Financeiro').selectOption('Não vê');
  await expect(st.page.getByRole('status')).toContainText('em Financeiro: não vê');
  await place('Site').selectOption('Só vê');
  await expect(st.page.getByRole('status')).toContainText('em Site: só vê');

  await mod.page.goto('/admin/hoje');
  const nav = mod.page.getByRole('navigation', { name: 'Seções do painel' });
  await expect(nav.getByRole('link', { name: /^Financeiro/ })).toHaveCount(0);
  await expect(mod.page.getByRole('heading', { name: /até agora$/ })).toHaveCount(0);
  expect((await mod.page.goto('/admin/pedidos'))!.status()).toBe(404);
  await mod.page.goto('/admin/configuracoes');
  // the table is not for a moderator, and a change is refused
  await expect(mod.page.getByRole('heading', { name: 'Quem pode o quê' })).toHaveCount(0);
  await mod.page.getByRole('button', { name: 'Pausar patrocínios' }).click();
  await mod.page.getByRole('button', { name: 'Pausar', exact: true }).click();
  await expect(mod.page.locator('.wf-toast--err')).toBeVisible();
  await expect(mod.page.getByText('Abertos', { exact: true })).toBeVisible();
  await place('Financeiro').selectOption('Vê e muda');
  await expect(st.page.getByRole('status')).toContainText('em Financeiro: vê e muda');
  await mod.ctx.close();
  await st.ctx.close();
});

test('phone: the areas, the open tab in sight and no sideways scroll', async ({
  browser,
}, info) => {
  test.skip(info.project.name !== 'mobile-360', 'phone layout');
  const { ctx, page } = await staff(browser, 'STREAMER', { width: 360, height: 780 });
  for (const path of [
    'vida',
    'vida-agenda',
    'financas',
    'rotina',
    'planos',
    'redes',
    'calendario',
    'ideias',
    'criar-post',
    'noticias',
    'plataformas',
    'em-alta',
    'tendencias',
    'auditoria',
    'configuracoes',
    'catalogo?ver=lista',
  ]) {
    await page.goto(`/admin/${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await noSideways(page, 360);
  }
  await page.goto('/admin/auditoria');
  await expect(
    page.getByRole('navigation', { name: 'Abas de Site' }).getByRole('link', { name: 'Histórico' }),
  ).toBeInViewport({ ratio: 0.9 });
  await ctx.close();
});
