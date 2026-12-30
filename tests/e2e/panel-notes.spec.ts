/**
 * The two calendars, the tasks and the notes (2026-12-30, docs/phase-6 §95): a daily appointment
 * with a last day, tasks in the Agenda, posts in the personal calendar and the personal agenda
 * between the posts (only its owner's), "Depois" by day, notes and lists that keep themselves.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';
import type { RoleName } from '../../src/lib/roles';
import { addDays, addMonths, longDay, today } from '../../src/lib/panel/days';
import { seedUser, signIn, withDb } from './support/seed';

async function staff(browser: Browser, role: RoleName, phone: boolean) {
  const u = await seedUser({ role, passkeyVerified: true });
  const ctx = await browser.newContext({
    viewport: phone ? { width: 360, height: 780 } : { width: 1440, height: 900 },
  });
  await signIn(ctx, u.token);
  return { ...u, ctx, page: await ctx.newPage() };
}
const isPhone = (info: { project: { name: string } }) => info.project.name === 'mobile-360';
/** what is on a month's calendar: the grid, or the phone's list of days */
const inCalendar = (page: Page, name: RegExp, phone: boolean) =>
  page.locator(phone ? '.wf-dlist' : '.wf-month__grid').getByText(name);

/** a record of the person, through the same endpoint the pages use */
async function keep(page: Page, path: string, data: object) {
  const status = await page.evaluate(
    async ([p, d]) => {
      const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')!.content;
      const r = await fetch(`/api/v1/admin/${p}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-csrf-token': csrf },
        body: JSON.stringify({ data: d }),
      });
      return r.status;
    },
    [path, data] as const,
  );
  expect(status).toBe(201);
}

test('Agenda: an appointment every day until a day, and the tasks under Google Calendário', async ({
  browser,
}, info) => {
  const phone = isPhone(info);
  const { ctx, page } = await staff(browser, 'STREAMER', phone);
  // in the middle of next month, so every day of it is on one page
  const first = `${addMonths(`${today().slice(0, 7)}-01`, 1).slice(0, 7)}-10`;
  await page.goto(`/admin/vida-agenda?dia=${first}`);
  await page.getByRole('button', { name: 'Mês', exact: true }).click();
  await page.getByRole('button', { name: 'Marcar compromisso' }).click();
  const dialog = page.getByRole('dialog', { name: 'Marcar compromisso' });
  await dialog.getByLabel('Nome').fill('Remédio do teste');
  await dialog.getByLabel('Dia', { exact: true }).fill(first);
  await dialog.getByRole('combobox', { name: /^Repetir/ }).selectOption('Todo dia');
  await dialog.getByLabel('Repetir até o dia').fill(addDays(first, -1));
  await dialog.getByRole('button', { name: 'Marcar' }).click();
  await expect(dialog.getByRole('alert')).toContainText('último dia');
  await dialog.getByLabel('Repetir até o dia').fill(addDays(first, 3));
  await dialog.getByRole('button', { name: 'Marcar' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(inCalendar(page, /Remédio do teste/, phone)).toHaveCount(4);

  // the tasks come right after Google Calendário
  const side = page.locator('.wf-life__side');
  await expect(side.getByRole('heading', { level: 2 })).toHaveText([
    'Google Calendário',
    'Tarefas',
    'Personalizar',
  ]);
  await side.getByRole('textbox', { name: 'Nova tarefa para hoje' }).fill('Tarefa pela agenda');
  await page.keyboard.press('Enter');
  await expect(side.getByRole('checkbox', { name: 'Tarefa pela agenda' })).toBeVisible();
  await page.goto('/admin/rotina');
  await page.getByRole('checkbox', { name: 'Tarefa pela agenda' }).check();
  await page.waitForLoadState('networkidle');
  await page.goto('/admin/vida-agenda');
  await expect(page.getByRole('checkbox', { name: 'Tarefa pela agenda' })).toBeChecked();
  await ctx.close();
});

test('the two calendars show each other, and the personal one only to its owner', async ({
  browser,
}, info) => {
  const phone = isPhone(info);
  const { ctx, page } = await staff(browser, 'STREAMER', phone);
  const day = today();
  const name = `Gravação ${Date.now()}`;
  await page.goto('/admin/vida-agenda');
  await keep(page, 'personal/event', { title: 'Consulta só minha', day, area: 'saude' });
  await page.reload();
  await page.getByRole('button', { name: 'Mês', exact: true }).click();

  // a post made from the personal agenda, moved from there too
  await page.getByRole('button', { name: 'Marcar compromisso' }).click();
  const own = page.getByRole('dialog', { name: 'Marcar compromisso' });
  await own.getByLabel('Nome').fill(name);
  await own.getByRole('combobox', { name: /^Área/ }).selectOption('Post, em Redes sociais');
  const post = page.getByRole('dialog', { name: 'Novo post' });
  await expect(post.getByLabel('Nome')).toHaveValue(name);
  await expect(post.getByLabel('Dia')).toHaveValue(day);
  await post.getByRole('button', { name: 'Salvar' }).click();
  await expect(post).toHaveCount(0);
  await inCalendar(page, new RegExp(name), phone).click();
  await page.getByRole('dialog', { name: 'Post' }).getByLabel('Hora').fill('19:30');
  await page.getByRole('dialog', { name: 'Post' }).getByRole('button', { name: 'Salvar' }).click();
  await expect(inCalendar(page, new RegExp(`19:30.*${name}`), phone)).toHaveCount(1);

  await page.goto('/admin/calendario');
  await expect(inCalendar(page, new RegExp(name), phone)).toHaveCount(1);
  const mine = page.getByRole('link', { name: /Consulta só minha.*na sua agenda/ });
  await expect(mine).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include('.wf-ev--mine').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await page.getByRole('checkbox', { name: /Mostrar a minha agenda/ }).uncheck();
  await expect(mine).toHaveCount(0);
  await page.getByRole('checkbox', { name: /Mostrar a minha agenda/ }).check();
  await mine.click();
  await expect(page).toHaveURL(new RegExp(`/admin/vida-agenda\\?dia=${day}$`));
  await ctx.close();

  // someone else of the team: the post, never the appointment
  const other = await staff(browser, 'MODERATOR', phone);
  const html = await (await other.ctx.request.get('/admin/calendario')).text();
  expect(html).toContain(name);
  expect(html).not.toContain('Consulta só minha');
  await other.ctx.close();
  await withDb((c) =>
    c.query(`DELETE FROM "PanelRecord" WHERE kind = 'post' AND data->>'title' = $1`, [name]),
  );
});

test('Rotina: "Depois" goes by the calendar, and the notes keep themselves', async ({
  browser,
}, info) => {
  const { ctx, page, id } = await staff(browser, 'STREAMER', isPhone(info));
  const [near, far] = [addDays(today(), 20), addDays(today(), 60)];
  await page.goto('/admin/rotina');
  await keep(page, 'personal/task', { title: 'Escrita primeiro, sem dia', area: 'casa' });
  await keep(page, 'personal/task', { title: 'A mais longe', area: 'casa', due: far });
  await keep(page, 'personal/task', { title: 'A mais perto', area: 'casa', due: near });
  await page.reload();
  const later = page.getByRole('region', { name: 'Depois' });
  await expect(later.getByRole('heading', { level: 4 })).toHaveText([
    new RegExp(longDay(near), 'i'),
    new RegExp(longDay(far), 'i'),
    'Sem data',
  ]);
  await expect(later.getByRole('checkbox')).toHaveCount(3);
  await expect(later.getByRole('checkbox').first()).toHaveAccessibleName('A mais perto');

  const notes = page.getByRole('region', { name: 'Anotações' });
  await notes.getByRole('button', { name: 'Nova anotação' }).click();
  await notes.getByRole('textbox', { name: /^Texto de/ }).fill('Levar o documento\nligar antes');
  await expect(notes.getByRole('status')).toHaveText('Salvo');
  await page.reload();
  await expect(notes.getByRole('textbox', { name: /^Texto de/ })).toHaveValue(
    'Levar o documento\nligar antes',
  );
  // kept encrypted
  const stored = await withDb(
    async (c) =>
      (
        await c.query(
          `SELECT encode(data, 'escape') AS d FROM "PersonalRecord" WHERE "userId" = $1 AND kind = 'note'`,
          [id],
        )
      ).rows as { d: string }[],
  );
  expect(stored).toHaveLength(1);
  expect(stored[0]!.d).not.toContain('documento');
  await notes.getByRole('button', { name: /^Apagar/ }).click();
  await notes.getByRole('button', { name: /^Apagar mesmo/ }).click();
  await expect(notes.getByText('Nenhuma anotação ainda.')).toBeVisible();
  await ctx.close();
});

test('Criar: the person’s lists and notes stay beside every post', async ({ browser }, info) => {
  const { ctx, page } = await staff(browser, 'STREAMER', isPhone(info));
  await page.goto('/admin/criar-post');
  const notes = page.getByRole('region', { name: 'Listas e anotações' });
  await notes.getByRole('button', { name: 'Nova lista' }).click();
  await notes.getByRole('textbox', { name: 'Nome da lista' }).fill('Para gravar');
  const item = notes.getByRole('textbox', { name: /^Item de/ });
  await item.fill('Luz do quarto');
  await item.press('Enter');
  await expect(notes.getByRole('checkbox', { name: 'Luz do quarto' })).toBeVisible();
  await item.fill('Microfone');
  await item.press('Enter');
  await notes.getByRole('checkbox', { name: 'Luz do quarto' }).check();
  await expect(notes.getByRole('status')).toHaveText('Salvo');
  await page.goto('/admin/criar-post?modelo=nada');
  await expect(notes.getByRole('textbox', { name: 'Nome da lista' })).toHaveValue('Para gravar');
  await expect(notes.getByRole('checkbox', { name: 'Luz do quarto' })).toBeChecked();
  await notes.getByRole('button', { name: 'Tirar Microfone' }).click();
  await expect(notes.getByRole('checkbox')).toHaveCount(1);
  // the routine keeps its own notes apart
  await page.goto('/admin/rotina');
  await expect(page.getByText('Para gravar')).toHaveCount(0);
  await ctx.close();
});
