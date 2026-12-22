/**
 * Phase 4 operations end to end: an OBS overlay opened with a real key (fragment exchanged for
 * the cookie and removed from the address, then live SSE updates), the agenda board moving a
 * booked movie, the home page's next live from the dev seed, and "Já pago" in Pedidos.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { seedUser, signIn, withDb } from './support/seed';

test.describe.configure({ mode: 'serial' });
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'overlays and the agenda are desktop tools');
});

async function overlayKey(widgets: string[]) {
  const raw = `wfo_${randomBytes(32).toString('base64url')}`;
  await withDb((c) =>
    c.query(
      `INSERT INTO "OverlayKey"(id, label, "keyHash", "keyPrefix", widgets) VALUES ($1, 'e2e', $2, $3, $4)`,
      [randomUUID(), createHash('sha256').update(raw).digest(), raw.slice(4, 10), widgets],
    ),
  );
  return raw;
}

test('home shows the next live with the booked movie', async ({ page }) => {
  await page.goto('/');
  // "Hoje, 20h", "Amanhã, 20h", "Sexta, 25/12, 20h" or "Estamos ao vivo" (2026-12-22)
  const next = page.locator('.wf-next');
  await expect(next.getByRole('heading', { level: 2 })).toHaveText(
    /^(?:Estamos ao vivo|(?:Hoje|Amanhã|\S+, \d\d\/\d\d), \d{1,2}h(?:\d\d)?)$/,
  );
  await expect(next.getByRole('list').getByRole('link').first()).toBeVisible();
  await expect(next.getByRole('link', { name: 'Abrir na Twitch' })).toBeVisible();
  await expect(next.getByRole('link', { name: 'Ver a programação' })).toHaveAttribute(
    'href',
    '/programacao',
  );
});

test('overlay: the key in the fragment opens the stream and leaves the address bar', async ({
  page,
}) => {
  const key = await overlayKey(['fila', 'meta']);
  await page.goto(`/overlay/fila#k=${key}`);
  await expect(page.getByText('Próximos da fila')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === '__Host-wf_overlay')?.httpOnly).toBe(true);

  // same cookie, another widget the key allows
  await page.goto('/overlay/meta');
  await expect(page.getByText('10 filmes patrocinados no mês')).toBeVisible();

  // a widget the key does not allow
  await page.goto('/overlay/agora');
  await expect(page.getByText('Sem acesso a “Agora assistindo”')).toBeVisible();
});

test('overlay: after the stream drops and a reconnect gets a 502 (a deploy), it recovers by itself', async ({
  page,
}) => {
  const key = await overlayKey(['fila']);
  let n = 0;
  await page.route('**/api/v1/overlay/stream?**', async (route) => {
    n += 1;
    if (n === 1) {
      // a stream that opens, shows something, and ends (like the server's 10-minute rotation)
      return route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
        body: 'retry: 1000\n\ndata: {"type":"queue","items":[{"title":"Título velho","sponsor":null,"jumped":false}]}\n\n',
      });
    }
    if (n === 2) return route.fulfill({ status: 502, body: 'Bad Gateway' });
    return route.continue();
  });
  await page.goto(`/overlay/fila#k=${key}`);
  await expect(page.getByText('Título velho')).toBeVisible();
  // the real stream comes back with the real queue (before 2026-11-05 it froze on the old one)
  await expect(page.getByText('Título velho')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator('.wf-overlay__queue li').first()).toBeVisible();
  expect(n).toBeGreaterThanOrEqual(3);
});

test('overlay "Novo patrocínio": name, message and amount, one alert after the other', async ({
  page,
}, info) => {
  const key = await overlayKey(['patrocinio']);
  const alert = (
    n: number,
    sponsor: string | null,
    message: string | null,
    amountCents: number | null = null,
    contribution = false,
  ) =>
    `data: ${JSON.stringify({
      type: 'new-sponsorship',
      title: `Filme ${n}`,
      sponsor,
      message,
      amountCents,
      contribution,
      voice: false,
      id: `${1_700_000_000_000 + n}-abcdef`,
      at: new Date(1_700_000_000_000 + n).toISOString(),
    })}\n\n`;
  let served = false;
  await page.route('**/api/v1/overlay/stream?**', async (route) => {
    if (served) return route.abort();
    served = true;
    return route.fulfill({
      status: 200,
      headers: { 'content-type': 'text/event-stream' },
      body: `retry: 60000\n\n${alert(1, 'Tia Lu', 'Que filme lindo!', 3000)}${alert(2, null, null, 2550, true)}${alert(3, 'Sem valor', null)}`,
    });
  });
  await page.clock.install();
  await page.goto(`/overlay/patrocinio#k=${key}`);
  const box = page.locator('.wf-overlay__flash');
  await expect(box).toContainText('Filme 1');
  await expect(box).toContainText('por Tia Lu');
  await expect(box).toContainText('“Que filme lindo!”');
  // how much they gave (2026-11-16): a whole movie…
  await expect(box.locator('.wf-overlay__amount')).toHaveText('patrocinou com R$ 30,00');
  await page.screenshot({ path: `test-results/alert-amount-${info.project.name}.png` });
  // the second waits its turn, then shows "Anônimo", no message, and a share of a campaign
  await page.clock.runFor(10_000);
  await expect(box).toContainText('Filme 2');
  await expect(box).toContainText('por Anônimo');
  await expect(box.locator('.wf-overlay__message')).toHaveCount(0);
  await expect(box.locator('.wf-overlay__amount')).toHaveText('contribuiu com R$ 25,50');
  // an alert without an amount (sent before this change) shows none
  await page.clock.runFor(10_000);
  await expect(box).toContainText('Filme 3');
  await expect(box.locator('.wf-overlay__amount')).toHaveCount(0);
  await page.clock.runFor(10_000);
  await expect(box).toHaveCount(0);
});

test('overlay: "Próximos da fila" shows for two minutes, hides, and !fila brings it back', async ({
  page,
}) => {
  const key = await overlayKey(['fila']);
  const command = `wfc_${randomBytes(32).toString('base64url')}`;
  await withDb((c) =>
    c.query(
      `INSERT INTO "AppSetting"(key, value, "updatedAt") VALUES ('subathon.commandKey', $1, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = now()`,
      [
        JSON.stringify({
          hash: createHash('sha256').update(command).digest('base64url'),
          prefix: command.slice(4, 10),
          createdAt: new Date().toISOString(),
        }),
      ],
    ),
  );
  await page.clock.install();
  await page.goto(`/overlay/fila#k=${key}`);
  const box = page.locator('.wf-overlay__box');
  await expect(box).toBeVisible();
  await page.clock.fastForward('02:05');
  await expect(box).toBeHidden();

  // !fila in chat (StreamElements calls this URL) → back for two minutes
  const res = await page.request.get(`/api/v1/subathon/command?a=fila&k=${command}`);
  expect(res.status()).toBe(200);
  expect(await res.text()).toMatch(/^📋 Próximos na live: 1\. /);
  await expect(box).toBeVisible();
  await page.clock.fastForward('02:05');
  await expect(box).toBeHidden();
  // leave no chat-command key behind (the subathon spec creates its own)
  await withDb((c) => c.query(`DELETE FROM "AppSetting" WHERE key = 'subathon.commandKey'`));
});

test('overlay: two keys in one browser (like OBS) both keep working; clear messages otherwise', async ({
  page,
}) => {
  const newer = await overlayKey(['meta-total']);
  const older = await overlayKey(['fila']);
  await page.goto(`/overlay/meta-total#k=${newer}`);
  await expect(page.locator('.wf-overlay__total')).toBeVisible();
  await page.goto(`/overlay/fila#k=${older}`);
  await expect(page.getByText('Próximos da fila')).toBeVisible();
  // the older key did not push the newer one out
  await page.goto('/overlay/meta-total');
  await expect(page.locator('.wf-overlay__total')).toBeVisible();

  // a key that does not list the widget, and a key that does not exist
  await page.goto(`/overlay/agora#k=${older}`);
  await expect(page.getByText('Esta chave não inclui “Agora assistindo”')).toBeVisible();
  await page.goto('about:blank'); // a fresh load, as OBS does (a fragment-only change keeps the page)
  await page.goto(`/overlay/agora#k=wfo_${'A'.repeat(43)}`);
  await expect(page.getByText('Chave inválida ou revogada')).toBeVisible();
});

test('overlay "Meta total": one percentage for every board, with a bar per kind', async ({
  page,
}) => {
  await page.goto(`/overlay/meta-total#k=${await overlayKey(['meta-total'])}`);
  const box = page.locator('.wf-overlay__total');
  await expect(box.getByText('Meta total')).toBeVisible();
  await expect(box.locator('.wf-overlay__total-pct')).toHaveText(/^\d{1,3}%$/);
  await expect(box.getByText(/^\d{1,4} de \d{1,4} títulos? garantidos?$/)).toBeVisible();
  // the dev seed has movies, series and franchises on the boards
  await expect(box.locator('.wf-overlay__kinds li')).toHaveText([
    /^Filmes/,
    /^Séries/,
    /^Franquias/,
  ]);
  await expect(box).not.toContainText('R$');
});

test('agenda: a moderator starts the live and the overlay follows over SSE', async ({
  browser,
}) => {
  const mod = await seedUser({ role: 'MODERATOR', passkeyVerified: true });
  const ctx = await browser.newContext();
  await signIn(ctx, mod.token);
  const admin = await ctx.newPage();
  await admin.goto('/admin/agenda');
  await expect(admin.getByRole('heading', { name: 'Nova sessão' })).toBeVisible();

  const overlayCtx = await browser.newContext();
  const overlay = await overlayCtx.newPage();
  await overlay.goto(`/overlay/agora#k=${await overlayKey(['agora'])}`);
  await expect(overlay.locator('main.wf-overlay')).toBeAttached();

  admin.on('dialog', (d) => void d.accept());
  await admin.getByRole('button', { name: 'Começar live' }).first().click();
  await expect(admin.getByText('Sessão ao vivo: feito.')).toBeVisible();
  const nowBtn = admin.getByRole('button', { name: 'Agora assistindo' }).first();
  await nowBtn.click();
  await expect(admin.getByText('Agora assistindo: feito.')).toBeVisible();
  await expect(overlay.getByText('Agora assistindo')).toBeVisible();

  // put the seeded state back for the other specs (the agenda is not undo-able by design)
  await withDb(async (c) => {
    await c.query(`UPDATE "Order" SET status = 'SCHEDULED' WHERE status = 'WATCHING'`);
    await c.query(
      `UPDATE "StreamSession" SET status = 'PLANNED', "startedAt" = NULL, "nowItemId" = NULL WHERE status = 'LIVE'`,
    );
  });
  await ctx.close();
  await overlayCtx.close();
});

test('agenda: a custom event goes on a live, shows on the Cronograma and comes off again', async ({
  browser,
}) => {
  const mod = await seedUser({ role: 'MODERATOR', passkeyVerified: true });
  const ctx = await browser.newContext();
  await signIn(ctx, mod.token);
  const admin = await ctx.newPage();
  await admin.goto('/admin/agenda');
  await admin.getByRole('button', { name: 'Adicionar evento' }).first().click();
  const form = admin.getByRole('form', { name: /Novo evento/ });
  await form.getByLabel('Nome do evento').fill('Jogando com os Viewers');
  await form.getByLabel('Duração (minutos)').fill('45');
  await form.getByLabel('No começo da live').check();
  await form.getByRole('button', { name: 'Adicionar evento' }).click();
  await expect(admin.getByText('Evento adicionado: feito.')).toBeVisible();
  const row = admin.locator('li', { hasText: 'Jogando com os Viewers' }).first();
  await expect(row).toContainText('Evento');
  await expect(row).toContainText('No começo');

  const pub = await (await browser.newContext()).newPage();
  await pub.goto('/programacao');
  const item = pub
    .locator('.wf-next__titles li, .wf-lives__titles li', { hasText: 'Jogando com os Viewers' })
    .first();
  await expect(item).toBeVisible();
  await expect(item).toContainText('Na live');
  // an event has no title page to link to
  await expect(item.getByRole('link')).toHaveCount(0);

  await row.getByRole('button', { name: 'Tirar da sessão' }).click();
  await expect(admin.getByText('Tirado da sessão: feito.')).toBeVisible();
  await expect(admin.locator('li', { hasText: 'Jogando com os Viewers' })).toHaveCount(0);
  await ctx.close();
});

test('agenda: ↑/↓ reorder a session and "Limpar encerradas e canceladas" hides finished ones', async ({
  browser,
}) => {
  const mod = await seedUser({ role: 'MODERATOR', passkeyVerified: true });
  const sessionId = randomUUID();
  const cancelledId = randomUUID();
  await withDb(async (c) => {
    await c.query(
      `INSERT INTO "StreamSession"(id, "startsAt", "capacityMinutes", "updatedAt")
       VALUES ($1, now() + interval '40 days', 300, now())`,
      [sessionId],
    );
    await c.query(
      `INSERT INTO "StreamSession"(id, "startsAt", "capacityMinutes", status, "cancelledAt", "updatedAt")
       VALUES ($1, now() + interval '1 day', 120, 'CANCELLED', now(), now())`,
      [cancelledId],
    );
    for (const [label, at] of [
      ['Primeiro evento', '1 minute'],
      ['Segundo evento', '0 minutes'],
    ] as const) {
      await c.query(
        `INSERT INTO "LiveSegment"(id, "sessionId", kind, label, minutes, "createdAt")
         VALUES ($1, $2, 'EVENT', $3, 30, now() - $4::interval)`,
        [randomUUID(), sessionId, label, at],
      );
    }
  });
  const ctx = await browser.newContext();
  await signIn(ctx, mod.token);
  const admin = await ctx.newPage();
  admin.on('dialog', (d) => void d.accept());
  await admin.goto('/admin/agenda');
  const card = admin.locator('section.wf-ops-card').filter({ hasText: 'Primeiro evento' });
  const rows = card.locator('.wf-ops-row__title');
  await expect(rows).toHaveText(['Primeiro evento', 'Segundo evento']);
  await card.getByRole('button', { name: 'Descer “Primeiro evento”' }).click();
  await expect(admin.getByText('Ordem salva: feito.')).toBeVisible();
  await expect(rows).toHaveText(['Segundo evento', 'Primeiro evento']);

  await expect(
    admin
      .getByRole('region', { name: /Sessão de/ })
      .filter({ hasText: 'Cancelada' })
      .first(),
  ).toBeVisible();
  await admin.getByRole('button', { name: 'Limpar encerradas e canceladas' }).click();
  await expect(admin.getByText('Agenda limpa: feito.')).toBeVisible();
  await expect(
    admin.getByRole('region', { name: /Sessão de/ }).filter({ hasText: 'Cancelada' }),
  ).toHaveCount(0);

  await withDb((c) =>
    c.query(`DELETE FROM "StreamSession" WHERE id = ANY($1)`, [[sessionId, cancelledId]]),
  );
  await ctx.close();
});

test('agenda: the Fila can be sorted A→Z and Z→A by title', async ({ browser }) => {
  const mod = await seedUser({ role: 'MODERATOR', passkeyVerified: true });
  const ctx = await browser.newContext();
  await signIn(ctx, mod.token);
  const admin = await ctx.newPage();
  await admin.goto('/admin/agenda');

  const fila = admin.getByRole('region', { name: /Fila/ });
  const titles = fila.locator('.wf-ops-row__title');
  test.skip((await titles.count()) < 2, 'the dev seed queue needs two entries to test ordering');
  const cmp = (a: string, b: string) =>
    a.localeCompare(b, 'pt-BR', { sensitivity: 'base', numeric: true });

  await fila.getByLabel('Ordenar').selectOption('az');
  const az = await titles.allTextContents();
  expect(az).toEqual([...az].sort(cmp));

  await fila.getByLabel('Ordenar').selectOption('za');
  const za = await titles.allTextContents();
  expect(za).toEqual([...za].sort((a, b) => cmp(b, a)));

  await ctx.close();
});

test('agenda: the Fila search box filters, and every row lines up its session picker and button', async ({
  browser,
}) => {
  const mod = await seedUser({ role: 'MODERATOR', passkeyVerified: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await signIn(ctx, mod.token);
  const admin = await ctx.newPage();
  await admin.goto('/admin/agenda');

  const fila = admin.getByRole('region', { name: /Fila/ });
  const titles = fila.locator('.wf-ops-row__title');
  const all = await titles.allTextContents();
  test.skip(all.length < 2, 'the dev seed queue needs two entries');

  // 2026-12-12: the picker and the button sit in the same columns on every row
  const cols = await fila.locator('.wf-ops-actions--queue').evaluateAll((els) =>
    els.map((el) => {
      const sel = el.querySelector('select')!.getBoundingClientRect();
      const btn = el.querySelector('button')!.getBoundingClientRect();
      return [sel.left, sel.right, btn.left, btn.right].map(Math.round);
    }),
  );
  expect(cols.length).toBe(all.length);
  for (const c of cols) expect(c).toEqual(cols[0]);
  await fila.screenshot({ path: 'test-results/agenda-fila-aligned.png' });

  // the search box: accents and case do not matter, every word must match
  const word = all[0]!.split(/[^\p{L}\p{N}]+/u).find((w) => w.length >= 4) ?? all[0]!;
  const box = fila.getByRole('searchbox', { name: 'Buscar na fila' });
  await box.fill(word.toUpperCase());
  await expect(titles.first()).toBeVisible();
  const hits = await titles.allTextContents();
  expect(hits.length).toBeGreaterThan(0);
  expect(hits.length).toBeLessThanOrEqual(all.length);
  expect(hits).toContain(all[0]);
  await box.fill('zzqq nada disso');
  await expect(fila.getByRole('status')).toHaveText('Nada na fila com “zzqq nada disso”.');
  await expect(titles).toHaveCount(0);
  await box.fill('');
  await expect(titles).toHaveCount(all.length);

  await ctx.close();
});

test('pedidos: the streamer registers a movie as "Já pago" (it enters the queue) and undoes it', async ({
  browser,
}) => {
  const st = await seedUser({ role: 'STREAMER', passkeyVerified: true });
  const ctx = await browser.newContext();
  await signIn(ctx, st.token);
  const page = await ctx.newPage();
  page.on('dialog', (d) => void d.accept());
  await page.goto('/admin/pedidos');
  await page.getByRole('button', { name: /Já pago/ }).click();
  const form = page.getByRole('form', { name: 'Já pago' });
  const title = form.getByLabel('Título');
  await expect(title.locator('option').nth(1)).toBeAttached();
  const value = await title
    .locator('optgroup[label="Filmes"] option')
    .first()
    .getAttribute('value');
  // "07 · Title (faltam R$ 20,00)": a movie is a vaquinha since 2026-12-18; the default fills it
  const name = (await title.locator(`option[value="${value}"]`).textContent())!
    .replace(/^\d{2} · /, '')
    .replace(/ \(faltam .*\)$/, '');
  await title.selectOption(value!);
  await expect(form.getByLabel('Valor recebido (R$)')).toHaveValue(/^\d+(,\d{2})?$/);
  await form.getByLabel('Nome público (opcional)').fill('Tia Lu');
  await form.getByRole('button', { name: 'Registrar como pago' }).click();
  await expect(page.getByText(`Pagamento de “${name}” registrado: entrou na fila.`)).toBeVisible();
  const card = page.locator('.wf-ops-card', { hasText: name }).filter({ hasText: 'Já pago' });
  await expect(card.first()).toContainText('Pago fora do site');
  expect(
    await withDb(
      async (c) =>
        (
          await c.query<{ status: string }>(`SELECT status FROM "CatalogItem" WHERE id = $1`, [
            value,
          ])
        ).rows[0]!.status,
    ),
  ).toBe('SPONSORED');

  await card.first().getByRole('button', { name: 'Desfazer registro' }).click();
  await expect(page.getByText('Registro desfeito: feito.')).toBeVisible();
  expect(
    await withDb(
      async (c) =>
        (
          await c.query<{ status: string }>(`SELECT status FROM "CatalogItem" WHERE id = $1`, [
            value,
          ])
        ).rows[0]!.status,
    ),
  ).toBe('ACTIVE');
  await ctx.close();
});
