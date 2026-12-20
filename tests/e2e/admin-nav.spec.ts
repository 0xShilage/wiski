/**
 * The admin panel's new navigation (2026-12-19): /admin opens on Hoje; the menu is grouped by
 * task and remembers which groups are open; Ctrl+K searches sections, titles and people; pages
 * show the way back; on a phone a bar at the bottom holds the main sections and "Mais".
 */
import { mkdirSync } from 'node:fs';
import { expect, test, type Browser } from '@playwright/test';
import { seedUser, signIn } from './support/seed';

const SHOTS = 'test-results/admin-nav';
mkdirSync(SHOTS, { recursive: true });

async function staff(browser: Browser, viewport?: { width: number; height: number }) {
  const u = await seedUser({ role: 'STREAMER', passkeyVerified: true });
  const ctx = await browser.newContext(viewport ? { viewport } : {});
  await signIn(ctx, u.token);
  return { ctx, page: await ctx.newPage() };
}

test('desktop: Hoje first, groups fold and stay folded, the way back, Ctrl+K', async ({
  browser,
}, info) => {
  test.skip(info.project.name === 'mobile-360', 'desktop layout');
  const { ctx, page } = await staff(browser, { width: 1440, height: 900 });
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/hoje$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Hoje' })).toBeVisible();
  await expect(
    page
      .getByRole('heading', { name: 'Próxima live' })
      .or(page.getByRole('heading', { name: 'Ao vivo agora' })),
  ).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Seções do painel' });
  await expect(nav.getByRole('link', { name: /^Hoje/ })).toHaveAttribute('aria-current', 'page');
  await page.screenshot({ path: `${SHOTS}/hoje-desktop.png` });

  // groups: Live open by default, Site closed; the choice survives a reload
  const live = nav.getByRole('button', { name: /^Live/ });
  const site = nav.getByRole('button', { name: /^Site/ });
  await expect(live).toHaveAttribute('aria-expanded', 'true');
  await expect(site).toHaveAttribute('aria-expanded', 'false');
  await expect(nav.getByRole('link', { name: 'Aparência' })).toBeHidden();
  await site.click();
  await live.click();
  await expect(nav.getByRole('link', { name: 'Aparência' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Agenda da live' })).toBeHidden();
  await page.reload();
  await expect(nav.getByRole('button', { name: /^Site/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(nav.getByRole('button', { name: /^Live/ })).toHaveAttribute(
    'aria-expanded',
    'false',
  );

  // a page's group is open on that page; the breadcrumb leads back to Hoje
  await page.goto('/admin/agenda');
  await expect(nav.getByRole('link', { name: 'Agenda da live' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const crumbs = page.getByRole('navigation', { name: 'Caminho' });
  await expect(crumbs).toContainText('Live');
  await crumbs.getByRole('link', { name: 'Hoje' }).click();
  await expect(page).toHaveURL(/\/admin\/hoje$/);

  // Ctrl+K: sections and titles
  await page.keyboard.press('Control+K');
  const search = page.getByRole('dialog', { name: 'Buscar no painel' });
  await expect(search).toBeVisible();
  await search.getByRole('combobox').fill('pix');
  await expect(search.getByRole('option', { name: /Pedidos/ })).toBeVisible();
  await search.getByRole('combobox').fill('esquilo');
  const title = search.getByRole('option', { name: /A Noite do Esquilo/ });
  await expect(title).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/busca-desktop.png` });
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/admin\/catalogo\?tipo=filmes&item=/);
  await ctx.close();
});

test('live mode: the live, its buttons and the chat on one page', async ({ browser }, info) => {
  test.skip(info.project.name === 'mobile-360', 'desktop layout');
  const { ctx, page } = await staff(browser, { width: 1440, height: 900 });
  await page.goto('/admin/ao-vivo');
  await expect(page.getByRole('heading', { level: 1, name: 'Modo ao vivo' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Escrever no chat' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Nova sessão' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /^Fila/ })).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/ao-vivo-desktop.png`, fullPage: true });
  await ctx.close();
});

test('live mode: a notice shows under the live card and moves nothing sideways', async ({
  browser,
}, info) => {
  test.skip(info.project.name === 'mobile-360', 'desktop layout');
  const { ctx, page } = await staff(browser, { width: 1352, height: 900 });
  await page.goto('/admin/ao-vivo');
  const shortcuts = page.getByRole('heading', { name: 'Atalhos da live' });
  const before = (await shortcuts.boundingBox())!;
  await page.getByRole('button', { name: 'Adicionar evento' }).first().click();
  const form = page.getByRole('form', { name: /Novo evento/ });
  await form.getByLabel('Nome do evento').fill('Aviso no modo ao vivo');
  await form.getByLabel('Duração (minutos)').fill('15');
  await form.getByRole('button', { name: 'Adicionar evento' }).click();
  const notice = page.getByText('Evento adicionado: feito.');
  await expect(notice).toBeVisible();
  const row = page.locator('li', { hasText: 'Aviso no modo ao vivo' }).first();
  const noticeBox = (await notice.boundingBox())!;
  const rowBox = (await row.boundingBox())!;
  // below the live card's items, in the same column
  expect(noticeBox.y).toBeGreaterThan(rowBox.y + rowBox.height);
  expect(Math.abs(noticeBox.x - rowBox.x)).toBeLessThan(80);
  // the shortcuts card keeps its column
  expect(Math.abs((await shortcuts.boundingBox())!.x - before.x)).toBeLessThan(2);
  await page.screenshot({ path: `${SHOTS}/ao-vivo-aviso.png`, fullPage: true });
  await row.getByRole('button', { name: 'Tirar da sessão' }).click();
  await expect(page.getByText('Tirado da sessão: feito.')).toBeVisible();
  await ctx.close();
});

test('phone: bottom bar, "Mais" opens every section, no sideways scroll', async ({
  browser,
}, info) => {
  test.skip(info.project.name !== 'mobile-360', 'phone layout');
  const { ctx, page } = await staff(browser, { width: 390, height: 844 });
  await page.goto('/admin/hoje');
  const bar = page.getByRole('navigation', { name: 'Painel (celular)' });
  await expect(bar).toBeVisible();
  for (const name of [/^Hoje/, 'Agenda', /^Pedidos/, /^Moderação/]) {
    await expect(bar.getByRole('link', { name })).toBeVisible();
  }
  const box = await bar.getByRole('link', { name: 'Agenda' }).boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: `${SHOTS}/hoje-phone.png` });
  await bar.getByRole('button', { name: 'Mais' }).click();
  const sheet = page.getByRole('dialog', { name: 'Todas as seções' });
  await expect(sheet.getByRole('region', { name: 'Financeiro' })).toBeVisible();
  await expect(sheet.getByRole('link', { name: 'Cupons' })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/mais-phone.png` });
  await sheet.getByRole('link', { name: 'Cupons' }).click();
  await expect(page).toHaveURL(/\/admin\/cupons$/);
  await ctx.close();
});
