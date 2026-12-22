/**
 * Fixes from the 2026-12-12 design audit (impeccable, make-interfaces-feel-better, Vercel's web
 * interface guidelines, Emil Kowalski's fix-layout-shift, revenue-centric-design):
 * - the hero's arrows stay put from slide to slide, so clicking "next" again hits the arrow;
 * - "Gerar Pix" stays enabled and says what is missing (focus on the first missing field);
 * - touch targets of at least 44 px on a phone;
 * - the hover lift only with a real pointer.
 */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { withDb } from './support/seed';
import { openGrid, payStep2 } from './support/pages';

mkdirSync('test-results/design-audit', { recursive: true });

const MOVIE = '/filmes/a-noite-do-esquilo';

async function arrowY(page: Page) {
  // page coordinates: a click may scroll the page a little
  return page
    .getByRole('button', { name: 'Próximo filme' })
    .evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY));
}

test('hero: the arrows do not move between slides', async ({ page }) => {
  await page.goto('/');
  const next = page.getByRole('button', { name: 'Próximo filme' });
  await expect(next).toBeVisible();
  const ys: number[] = [];
  const counts: string[] = [];
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(450);
    ys.push(await arrowY(page));
    counts.push((await page.locator('.wf-hero__count').textContent()) ?? '');
    await next.click();
  }
  // the clicks really changed the slide, and the arrow stayed under the pointer
  expect(new Set(counts).size).toBeGreaterThan(4);
  expect(Math.max(...ys) - Math.min(...ys), ys.join(',')).toBeLessThanOrEqual(2);
});

test('vaquinha: "Gerar Pix" says what is missing instead of staying grey', async ({ page }) => {
  await page.goto(MOVIE);
  await payStep2(page);
  const pix = page.getByRole('button', { name: /^Gerar Pix de R\$/ });
  await expect(pix).toBeEnabled();
  await pix.click();
  // a guest: the e-mail first, and the terms
  const email = page.locator('#contribuir input[name="email"]');
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#contribuir')).toContainText('Informe o e-mail que recebe o link');
  await expect(page.locator('#contribuir')).toContainText('marque que leu e aceita os termos');
  await expect(email).toHaveAttribute('spellcheck', 'false');

  await email.fill('pessoa@example.com');
  await expect(page.locator('#contribuir')).not.toContainText('Informe o e-mail que recebe o link');
  await pix.click();
  const legal = page.locator('#contribuir input[name="legal"]');
  await expect(legal).toBeFocused();
  await legal.check();
  await expect(page.locator('#contribuir')).not.toContainText('marque que leu e aceita os termos');
  await expect(legal).not.toHaveAttribute('aria-invalid', 'true');
});

test('touch: 44 px targets on a phone, no hover lift after a tap', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-360', 'the phone layout');
  const atLeast44 = async (sel: string) => {
    const boxes = await page
      .locator(sel)
      .evaluateAll((els) =>
        els.filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().height),
      );
    expect(boxes.length, sel).toBeGreaterThan(0);
    for (const h of boxes) expect(h, sel).toBeGreaterThanOrEqual(43.5);
  };
  await page.goto('/');
  await atLeast44('.wf-hero__controls .wf-iconbtn');
  // the small "Ver mais" link: its invisible hit area reaches 44 px
  const more = await page.locator('.wf-hero__more').evaluate((el) => {
    const r = el.getBoundingClientRect();
    const a = getComputedStyle(el, '::after');
    return r.height - parseFloat(a.top) - parseFloat(a.bottom);
  });
  expect(more).toBeGreaterThanOrEqual(43.5);
  // a tapped neon button does not stay lifted
  const cta = page.locator('.wf-hero__ctas .wf-btn--neon').first();
  await cta.hover();
  await expect(cta).toHaveCSS('transform', 'none');
  await atLeast44('.wf-viewswitch__opt');
  await openGrid(page);
  await atLeast44('.wf-filters__select');

  await page.goto(MOVIE);
  await atLeast44('#contribuir .wf-pay__amount');
  await payStep2(page);
  await atLeast44('#contribuir .wf-pay__link, #contribuir .wf-pay__check');
  await page.goto('/assistidos');
  await atLeast44('.wf-seen__filter a');
});

test('desktop: the neon button still lifts under a mouse', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'mouse only');
  await page.goto('/');
  const cta = page.locator('.wf-hero__ctas .wf-btn--neon').first();
  await cta.hover();
  await expect(cta).not.toHaveCSS('transform', 'none');
});

// Look changes Iara chose (2026-12-12)
test('look: no caps labels or glow on headings; drawn icons', async ({ page }) => {
  await page.goto(MOVIE);
  const h1 = page.locator('#titulo');
  await expect(h1).toHaveCSS('text-shadow', 'none');
  // the old "FILME" label above the title and "PALETA" beside the swatches are gone
  expect(
    await page.evaluate(
      () => document.querySelectorAll('.wf-kicker, .wf-palette__label, .wf-soon__eyebrow').length,
    ),
  ).toBe(0);
  await page.goto('/');
  await expect(page.locator('.wf-hero__title')).toHaveCSS('text-shadow', 'none');
  await page.goto('/cronograma');
  const soon = page.getByRole('region', { name: 'Em breve' });
  await expect(soon.locator('.wf-soon__when')).toContainText(/^Próxima live: [a-zç]/);
  await expect(soon.locator('.wf-soon__title')).toHaveCSS('text-shadow', 'none');
  // no emoji or text symbols standing in for icons in the public pages visited
  for (const url of ['/', MOVIE, '/cronograma', '/series']) {
    await page.goto(url);
    expect(await page.locator('main').innerText(), url).not.toMatch(/[✓✕🏁]/u);
  }
});

test('checkout: name and message open, with a button to hide them; the payment line', async ({
  page,
}) => {
  await page.goto(MOVIE);
  await payStep2(page);
  const panel = page.locator('#contribuir');
  await expect(panel.locator('.wf-co__trust')).toHaveText('Pagamento via Pix pelo Mercado Pago');
  await expect(panel.locator('.wf-co__trust svg')).toHaveCount(1);
  // open from the start; hidden, how the person will show up is still said (2026-12-22)
  const message = panel.locator('textarea[name="message"]');
  await expect(message).toBeVisible();
  await expect(panel).toContainText('Você aparece na live como Anônimo.');
  const hide = panel.getByRole('button', { name: 'Esconder nome, mensagem e anonimato' });
  await expect(hide).toHaveAttribute('aria-expanded', 'true');
  await message.fill('Boa sessão!');
  await hide.click();
  await expect(message).toBeHidden();
  await expect(panel.locator('input[name="nickname"]')).toBeHidden();
  await expect(panel).toContainText('Você aparece na live como Anônimo.');
  const show = panel.getByRole('button', { name: 'Mostrar nome, mensagem e anonimato' });
  await expect(show).toHaveAttribute('aria-expanded', 'false');
  await show.click();
  await expect(message).toHaveValue('Boa sessão!'); // what was written stays
  await panel.locator('input[name="nickname"]').fill('Lia');
  await expect(panel).toContainText('Você aparece na live como Lia.');
  await panel.getByRole('checkbox', { name: 'Contribuir como anônimo' }).check();
  await expect(panel).toContainText('Você não aparece na live.');
  await expect(panel.getByRole('checkbox', { name: /mural/ })).toBeDisabled();
});

test('the payment panel stays lavender: no Christmas glow, no poster accent', async ({
  page,
}, info) => {
  const set = (value: object | null) =>
    withDb((c) =>
      value
        ? c.query(
            `INSERT INTO "AppSetting" (key, value, "updatedAt") VALUES ('season', $1, now())
             ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = now()`,
            [JSON.stringify(value)],
          )
        : c.query(`DELETE FROM "AppSetting" WHERE key = 'season'`),
    );
  await set({ theme: 'natal', until: null });
  try {
    await page.goto(MOVIE);
    await expect(page.locator('html')).toHaveAttribute('data-season', 'natal');
    // the seed movie has a poster palette, so the page itself is accented
    await expect(page.locator('.wf-detail')).toHaveAttribute('data-accented', 'true');
    const panel = page.locator('#contribuir');
    await expect(panel).toHaveCSS('border-top-color', 'rgba(169, 157, 224, 0.35)');
    const pix = panel.locator('button[type="submit"]');
    // polled: the glow eases in (box-shadow transition)
    await expect
      .poll(() => pix.evaluate((el) => getComputedStyle(el).boxShadow))
      .toContain('rgba(169, 157, 224');
    expect(await pix.evaluate((el) => getComputedStyle(el).boxShadow)).not.toContain(
      'rgba(255, 120, 135',
    );
    await page.waitForTimeout(800); // after the page's fade-in
    await page.screenshot({
      path: `test-results/design-audit/pay-panel-natal-${info.project.name}.png`,
    });
  } finally {
    await set(null);
  }
});
