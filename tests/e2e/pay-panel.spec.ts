/**
 * "Encha a sala" (2026-12-22): the contribution on a title's page. A small card where the amount
 * lights its seats; one button opens a window (a sheet on phones) with the message, the e-mail, the
 * terms and the Pix; and on phones a small bar once the card's button was scrolled past.
 * Cloudflare's script and the order endpoint are stood in for, so the exact request is checked.
 */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openPay } from './support/pages';
import { seedUser, signIn } from './support/seed';

const SHOTS = 'test-results/pay-panel';
mkdirSync(SHOTS, { recursive: true });
const MOVIE = '/filmes/a-noite-do-esquilo'; // R$ 20, nothing raised

async function open(page: Page) {
  await page.addInitScript(() => {
    Object.assign(window, {
      turnstile: {
        render: (_el: HTMLElement, o: { callback: (t: string) => void }) => {
          setTimeout(() => o.callback('token-de-teste'), 20);
          return 'w1';
        },
        reset: () => undefined,
        remove: () => undefined,
      },
    });
  });
  await page.goto(MOVIE, { waitUntil: 'networkidle' });
  return page.locator('#contribuir');
}

test('the amount lights its seats, and closing the goal fills the room', async ({ page }, info) => {
  const panel = await open(page);
  const lit = panel.locator('.wf-seat--preview');
  const amount = (name: string) => panel.getByRole('button', { name, exact: true });
  await expect(amount('R$ 10')).toHaveAttribute('aria-pressed', 'true');
  await expect(lit).toHaveCount(30);
  await expect(lit.first()).toHaveCSS('fill', 'rgb(255, 210, 122)');
  await expect(panel).toContainText('R$ 10 acende 30 lugares.');
  await amount('R$ 5').click();
  await expect(lit).toHaveCount(15);
  await amount('R$ 20').click();
  await expect(lit).toHaveCount(60);
  await expect(panel).toContainText('R$ 20 enche a sala, e o filme entra na Fila.');
  await panel.screenshot({ path: `${SHOTS}/passo-1-${info.project.name}.png` });

  // another amount: a wrong one says why, and the window doesn't open
  await amount('Outro').click();
  const input = panel.locator('input[name="amount"]');
  await input.fill('3');
  await amount('Contribuir').click();
  await expect(panel.getByRole('alert')).toHaveText('Escolha um valor de R$ 5 a R$ 20.');
  await expect(input).toBeFocused();
  await expect(panel.getByRole('dialog')).toHaveCount(0);
  await input.fill('7');
  await expect(panel.getByRole('alert')).toHaveCount(0);
  await expect(lit).toHaveCount(21);
  await input.press('Enter');
  const form = panel.getByRole('dialog', { name: 'R$ 7, 21 lugares' });
  await expect(form).toBeVisible();
  await expect(form.getByRole('heading', { level: 2 })).toBeFocused(); // no keyboard over the form
  await expect(form.locator('.wf-pay__bar .is-preview')).toHaveCount(8);

  // closing keeps what was typed: Esc, "Fechar" and a press outside, but not a text selection
  await form.locator('textarea[name="message"]').fill('Boa sessão!');
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();
  await expect(input).toHaveValue('7');
  await amount('R$ 10').click();
  await amount('Contribuir com R$ 10').click();
  const again = panel.getByRole('dialog', { name: 'R$ 10, 30 lugares' });
  await expect(again.locator('textarea[name="message"]')).toHaveValue('Boa sessão!');
  // measured once it has slid in
  await again.evaluate((d) => Promise.all(d.getAnimations().map((x) => x.finished)));
  const box = (await again.boundingBox())!;
  const text = (await again.locator('textarea').boundingBox())!;
  await page.mouse.move(text.x + 40, text.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 40, box.y - 12);
  await page.mouse.up();
  await expect(again).toBeVisible();
  await page.mouse.click(box.x + 40, box.y - 12);
  await expect(again).toBeHidden();
  await amount('Contribuir com R$ 10').click();
  await again.getByRole('button', { name: 'Fechar' }).click();
  await expect(again).toBeHidden();
  await expect(amount('Contribuir com R$ 10')).toBeFocused();
});

test('the window sends exactly what was chosen, and a refused message opens its field', async ({
  page,
}, info) => {
  const panel = await open(page);
  const sent: { url: string; body: Record<string, unknown>; token: string | undefined }[] = [];
  await page.route('**/api/v1/movies/*/contributions', async (route) => {
    const r = route.request();
    sent.push({
      url: r.url(),
      body: r.postDataJSON() as Record<string, unknown>,
      token: r.headers()['x-turnstile-token'],
    });
    await route.fulfill({
      status: 422,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        type: 'about:blank',
        title: 'Dados inválidos',
        status: 422,
        code: 'VALIDATION',
        detail: 'Revise os campos.',
        errors: [{ path: 'message', message: 'Tire o link da mensagem.' }],
      }),
    });
  });
  await openPay(page);
  await panel.locator('input[name="email"]').fill('pessoa@example.com');
  await panel.locator('input[name="legal"]').check();
  await expect(panel).toContainText('Se a sala não encher no prazo, ele é prorrogado.');
  await expect(panel.getByRole('link', { name: 'seção de reembolsos' })).toHaveAttribute(
    'href',
    '/reembolso',
  );
  await page.waitForTimeout(400); // the window's entrance
  await page.screenshot({ path: `${SHOTS}/janela-${info.project.name}.png` });
  // the whole form fits the screen, and on a phone it sits at the bottom of it
  const form = (await panel.getByRole('dialog').boundingBox())!;
  const vp = page.viewportSize()!;
  expect(form.y).toBeGreaterThanOrEqual(0);
  if (vp.width <= 760) {
    expect(Math.round(form.y + form.height)).toBe(vp.height);
    expect(Math.round(form.width)).toBe(vp.width);
  } else {
    expect(Math.round(form.width)).toBe(440);
    expect(form.height).toBeLessThan(640);
  }
  const pix = panel.getByRole('button', { name: 'Gerar Pix de R$ 10' });
  await pix.click();
  await expect(panel.locator('textarea[name="message"]')).toBeVisible();
  await expect(panel).toContainText('Tire o link da mensagem.');
  expect(sent).toHaveLength(1);
  expect(sent[0]!.token).toBe('token-de-teste');
  expect(sent[0]!.body).toMatchObject({
    amountCents: 1000,
    contactEmail: 'pessoa@example.com',
    anonymous: false,
    wall: false,
  });
  expect(sent[0]!.body).not.toHaveProperty('message');
  expect(sent[0]!.body.legal).toBeTruthy();
});

test('signed in: no e-mail to type, and it says the @ appears on the live', async ({
  page,
  context,
}, info) => {
  const user = await seedUser({
    username: `paga_${info.project.name === 'mobile-360' ? 'm' : 'd'}`,
  });
  await signIn(context, user.token);
  const panel = await open(page);
  await openPay(page);
  await expect(panel.locator('input[name="email"]')).toHaveCount(0);
  await expect(panel).toContainText('Pedido na conta');
  await expect(panel).toContainText('Seu @ aparece na live.');
  await expect(panel.locator('textarea[name="message"]')).toBeVisible();
  await expect(panel.locator('input[name="nickname"]')).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/conta-${info.project.name}.png` });
});

test('phones: a small bar with the seats and the button once its button was scrolled past', async ({
  page,
}, info) => {
  // a low window, so this short page scrolls past the button
  if (info.project.name === 'mobile-360') await page.setViewportSize({ width: 360, height: 560 });
  await open(page);
  const bar = page.locator('.wf-paybar');
  await expect(bar).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  if (info.project.name !== 'mobile-360') {
    await expect(bar).toBeHidden(); // computers have the card on the screen
    return;
  }
  await expect(bar).toBeVisible();
  // measured once it has slid in
  await bar.evaluate((el) => Promise.all(el.getAnimations().map((x) => x.finished)));
  // right above the menu, and the end of the footer isn't under it
  const [b, menu, legal] = await Promise.all(
    ['.wf-paybar', '.wf-tabbar', '.wf-footer__legal'].map((x) => page.locator(x).boundingBox()),
  );
  expect(Math.abs(b!.y + b!.height - menu!.y)).toBeLessThanOrEqual(1);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect
    .poll(async () => {
      const l = (await page.locator('.wf-footer__legal').boundingBox())!;
      return l.y + l.height;
    })
    .toBeLessThanOrEqual(b!.y);
  expect(legal).not.toBeNull();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/barra-${info.project.name}.png` });
  await bar.getByRole('button', { name: 'Contribuir com R$ 10' }).click();
  await expect(page.locator('#contribuir').getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(bar).toHaveCount(0);
});
