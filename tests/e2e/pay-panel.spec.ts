/**
 * "Encha a sala" (2026-12-22): the contribution in two short steps on a title's page. The amount
 * lights its seats; then the e-mail, the terms and the Pix, with the optional parts folded.
 * Cloudflare's script and the order endpoint are stood in for, so the exact request is checked.
 */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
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

  // another amount: a wrong one says why on "Continuar", and the step doesn't change
  await amount('Outro').click();
  const input = panel.locator('input[name="amount"]');
  await input.fill('3');
  await amount('Continuar').click();
  await expect(panel.getByRole('alert')).toHaveText('Escolha um valor de R$ 5 a R$ 20.');
  await expect(input).toBeFocused();
  await input.fill('7');
  await expect(panel.getByRole('alert')).toHaveCount(0);
  await expect(lit).toHaveCount(21);
  await input.press('Enter');
  await expect(panel.locator('input[name="email"]')).toBeFocused();
  await expect(panel).toContainText('R$ 7, 21 lugares');
  // "Trocar" goes back with the amount as it was
  await amount('Trocar').click();
  await expect(input).toHaveValue('7');
});

test('step two sends exactly what was chosen, and a refused message opens its field', async ({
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
  await panel.getByRole('button', { name: 'Continuar' }).click();
  await panel.locator('input[name="email"]').fill('pessoa@example.com');
  await panel.locator('input[name="legal"]').check();
  await expect(panel).toContainText('Se a sala não encher no prazo, ele é prorrogado.');
  await expect(panel.getByRole('link', { name: 'seção de reembolsos' })).toHaveAttribute(
    'href',
    '/reembolso',
  );
  await panel.screenshot({ path: `${SHOTS}/passo-2-${info.project.name}.png` });
  const pix = panel.getByRole('button', { name: 'Gerar Pix de R$ 10' });
  // about half the panel, centred, on a computer; all of it on a phone (2026-12-22)
  const [button, form] = [await pix.boundingBox(), await panel.locator('form').boundingBox()];
  expect(Math.round(button!.width)).toBe(Math.min(384, Math.round(form!.width)));
  expect(Math.abs(button!.x + button!.width / 2 - (form!.x + form!.width / 2))).toBeLessThanOrEqual(
    1,
  );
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
  await panel.getByRole('button', { name: 'Continuar' }).click();
  await expect(panel.locator('input[name="legal"]')).toBeFocused();
  await expect(panel.locator('input[name="email"]')).toHaveCount(0);
  await expect(panel).toContainText('Pedido na conta');
  await expect(panel).toContainText('Seu @ aparece na live.');
  await expect(panel.locator('textarea[name="message"]')).toBeVisible();
  await expect(panel.locator('input[name="nickname"]')).toHaveCount(0);
  await panel.screenshot({ path: `${SHOTS}/conta-${info.project.name}.png` });
});
