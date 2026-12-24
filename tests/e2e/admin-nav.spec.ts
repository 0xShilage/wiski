/**
 * The admin panel's frame (2026-12-24, "painel novo"): /admin opens on Hoje; seven places at the
 * side, each with its tabs; "Criar"; Ctrl+K searches pages, titles, people and things to do; on a
 * phone a bar at the bottom holds four places and "Mais". Vaquinhas: a longer deadline in place.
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

test('desktop: places, tabs, chips, old addresses, Ctrl+K and Criar', async ({ browser }, info) => {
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
  await expect(nav.getByRole('link')).toHaveCount(7);
  await expect(nav.getByRole('link', { name: /^Hoje/ })).toHaveAttribute('aria-current', 'page');
  await page.screenshot({ path: `${SHOTS}/hoje-desktop.png` });

  // a place opens its first tab; the others are one click away
  await nav.getByRole('link', { name: /^Financeiro/ }).click();
  await expect(page).toHaveURL(/\/admin\/pedidos$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Financeiro: Pedidos');
  const tabs = page.getByRole('navigation', { name: 'Abas de Financeiro' });
  await tabs.getByRole('link', { name: 'Números' }).click();
  await expect(page).toHaveURL(/\/admin\/analise$/);
  await expect(tabs.getByRole('link', { name: 'Números' })).toHaveAttribute('aria-current', 'page');

  // a tab with several pages shows them as chips
  await page.goto('/admin/roleta');
  await page
    .getByRole('navigation', { name: 'Brincadeiras' })
    .getByRole('link', { name: 'Bingo' })
    .click();
  await expect(page).toHaveURL(/\/admin\/bingo$/);
  await expect(
    page
      .getByRole('navigation', { name: 'Abas de Live' })
      .getByRole('link', { name: /^Brincadeiras/ }),
  ).toHaveAttribute('aria-current', 'page');

  // the two pages that joined a neighbour
  await page.goto('/admin/metas');
  await expect(page).toHaveURL(/\/admin\/cupons#metas$/);
  await expect(page.getByRole('heading', { level: 2, name: 'Metas' })).toBeVisible();
  await page.goto('/admin/media-kit');
  await expect(page).toHaveURL(/\/admin\/links#media-kit$/);

  // Ctrl+K: things to do, pages and titles
  await page.keyboard.press('Control+K');
  const search = page.getByRole('dialog', { name: 'Buscar no painel' });
  await expect(search).toBeVisible();
  await search.getByRole('combobox').fill('já pago');
  await expect(search.getByRole('option', { name: /Registrar Já pago/ })).toBeVisible();
  await search.getByRole('combobox').fill('esquilo');
  const title = search.getByRole('option', { name: /A Noite do Esquilo/ });
  await expect(title).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/busca-desktop.png` });
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/admin\/catalogo\?tipo=filmes&item=/);

  // Criar › Já pago opens the form
  await page.getByRole('button', { name: 'Criar', exact: true }).click();
  const create = page.getByRole('group', { name: 'Criar' });
  await expect(create).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/criar-desktop.png` });
  await create.getByRole('link', { name: /^Já pago/ }).click();
  await expect(page).toHaveURL(/\/admin\/pedidos\?novo=1$/);
  await expect(page.getByRole('form', { name: 'Já pago' })).toBeVisible();
  await ctx.close();
});

test('Vaquinhas: a longer deadline without opening the title', async ({ browser }, info) => {
  test.skip(info.project.name === 'mobile-360', 'desktop layout');
  const { ctx, page } = await staff(browser, { width: 1440, height: 900 });
  await page.goto('/admin/vaquinhas');
  const row = page.locator('.wf-camp').last();
  const name = (await row.locator('.wf-camp__title a').innerText()).trim();
  const before = await row.locator('.wf-camp__when span').innerText();
  await row.getByRole('button', { name: new RegExp(`^Prorrogar.+${name}`) }).click();
  const days = row.getByLabel('Quantos dias a mais?');
  await expect(days).toBeFocused();
  await days.fill('0');
  await row.getByRole('button', { name: 'Prorrogar', exact: true }).click();
  await expect(row.getByRole('alert')).toHaveText('Escolha de 1 a 365 dias.');
  await days.fill('10');
  await page.screenshot({ path: `${SHOTS}/vaquinhas-desktop.png` });
  await row.getByRole('button', { name: 'Prorrogar', exact: true }).click();
  await expect(page.getByRole('status')).toContainText(`${name}: prazo 10 dias maior`);
  const after = page.locator('.wf-camp', { hasText: name }).locator('.wf-camp__when span');
  await expect(after).not.toHaveText(before);
  await ctx.close();
});

test('live mode: the live, its buttons and the chat on one page', async ({ browser }, info) => {
  test.skip(info.project.name === 'mobile-360', 'desktop layout');
  const { ctx, page } = await staff(browser, { width: 1440, height: 900 });
  await page.goto('/admin/ao-vivo');
  await expect(page.getByRole('heading', { level: 1, name: 'No ar' })).toBeVisible();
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

test('phone: bottom bar, tabs that fit, "Mais" opens every section, no sideways scroll', async ({
  browser,
}, info) => {
  test.skip(info.project.name !== 'mobile-360', 'phone layout');
  const { ctx, page } = await staff(browser, { width: 390, height: 844 });
  await page.goto('/admin/hoje');
  const bar = page.getByRole('navigation', { name: 'Painel (celular)' });
  await expect(bar).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Seções do painel' })).toBeHidden();
  for (const name of [/^Hoje/, 'Live', 'Catálogo', /^Financeiro/]) {
    await expect(bar.getByRole('link', { name })).toBeVisible();
  }
  const box = await bar.getByRole('link', { name: 'Live' }).boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: `${SHOTS}/hoje-phone.png` });
  await bar.getByRole('button', { name: /^Mais/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Todas as seções' });
  await expect(sheet.getByRole('region', { name: 'Financeiro' })).toBeVisible();
  await expect(sheet.getByRole('link', { name: 'Cupons e metas' })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/mais-phone.png` });
  await sheet.getByRole('link', { name: 'Cupons e metas' }).click();
  await expect(page).toHaveURL(/\/admin\/cupons$/);
  await page.goto('/admin/vaquinhas');
  await expect(page.locator('.wf-camp').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: `${SHOTS}/vaquinhas-phone.png` });
  await ctx.close();
});
