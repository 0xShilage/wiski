/** The rest of Site (2026-12-24): access table, history in words, the catalog's list, filling a live. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { API_ACCESS, apiVerdict, hiddenSections, levelOf } from '@/lib/admin/access';
import { actionPt, areaOf, hasWords, historyDay } from '@/lib/admin/history';
import { canArchive, filterTitles, hasOpenCampaign, type ListedTitle } from '@/lib/catalog/list';
import { fits } from '@/lib/live/fill';
import { AUDIT_ACTIONS } from '@/server/audit/audit';

const API = join(import.meta.dirname, '../../src/app/api/v1/admin');
const api = (path: string) => `/api/v1/admin/${path}`;

describe('"Quem pode o quê"', () => {
  it('every admin endpoint belongs to a place', () => {
    const folders = readdirSync(API).filter((d) => statSync(join(API, d)).isDirectory());
    expect(folders.filter((f) => !(f in API_ACCESS))).toEqual([]);
    expect(Object.keys(API_ACCESS).filter((f) => !existsSync(join(API, f)))).toEqual([]);
  });

  it('no limit = everything; "Só vê" reads; "Não vê" hides', () => {
    expect(levelOf({}, 'site')).toBe('edit');
    expect(apiVerdict({}, api('orders'), true)).toBe('ok');
    const view = { financeiro: 'view' } as const;
    expect(apiVerdict(view, api('orders'), false)).toBe('ok');
    expect(apiVerdict(view, api('orders/x/refund'), true)).toBe('readonly');
    const none = { financeiro: 'none', catalogo: 'none' } as const;
    expect(apiVerdict(none, api('orders'), false)).toBe('hidden');
    // other pages pick titles from the catalog: still readable, never changeable
    expect(apiVerdict(none, api('catalog/items'), false)).toBe('ok');
    expect(apiVerdict(none, api('catalog/items'), true)).toBe('readonly');
    // the person's own life, and something nobody classified
    expect(apiVerdict(none, api('personal/task'), true)).toBe('ok');
    expect(apiVerdict(none, api('novidade'), false)).toBe('hidden');
    expect(apiVerdict({}, api('novidade'), false)).toBe('ok');
  });

  it('a live is run from either place; ready answers belong to Comunidade', () => {
    expect(apiVerdict({ agenda: 'none' }, api('sessions/x/start'), true)).toBe('ok');
    expect(apiVerdict({ agenda: 'none', live: 'none' }, api('sessions'), false)).toBe('hidden');
    expect(apiVerdict({ redes: 'none' }, api('social/reply'), true)).toBe('ok');
    expect(apiVerdict({ comunidade: 'none' }, api('social/reply'), false)).toBe('hidden');
  });

  it('a hidden place loses all its pages', () => {
    const h = hiddenSections({ financeiro: 'none', live: 'view' });
    expect(h).toEqual(expect.arrayContaining(['pedidos', 'vaquinhas', 'analise']));
    expect(h).not.toContain('ao-vivo');
    expect(hiddenSections({})).toEqual([]);
  });
});

describe('the history in words', () => {
  it('every audited action has words and a place', () => {
    const all = Object.keys(AUDIT_ACTIONS);
    expect(all.filter((a) => !hasWords(a))).toEqual([]);
    expect(all.filter((a) => !areaOf(a))).toEqual([]);
  });

  it('says what was made, and an access that ended is not a live', () => {
    expect(actionPt('social.create', { kind: 'post' })).toBe('criou um post');
    expect(actionPt('social.create')).toBe('criou algo em Redes sociais');
    expect(areaOf('session.revoke')!.id).toBe('entrada');
    expect(areaOf('session.start')!.id).toBe('agenda');
  });

  it('names the days', () => {
    expect(historyDay('2026-12-24', '2026-12-24', '2026-12-23')).toBe('Hoje, 24/12');
    expect(historyDay('2026-12-23', '2026-12-24', '2026-12-23')).toBe('Ontem, 23/12');
    expect(historyDay('2026-12-20', '2026-12-24', '2026-12-23')).toBe('20 de dezembro');
    expect(historyDay('2025-12-20', '2026-12-24', '2026-12-23')).toBe('20 de dezembro de 2025');
  });
});

describe('the catalog as a list', () => {
  const t = (over: Partial<ListedTitle>): ListedTitle => ({
    id: over.title ?? 'x',
    kind: 'MOVIE',
    status: 'ACTIVE',
    title: 'X',
    reserved: false,
    missing: [],
    campaign: null,
    ...over,
  });
  const list = [
    t({ title: 'Maré Alta' }),
    t({ title: 'Baile', status: 'DRAFT', missing: [{ message: 'Escreva a sinopse.' }] }),
    t({
      title: 'Crônicas',
      kind: 'SERIES',
      campaign: { state: 'PAUSED', goalCents: 100, raisedCents: 5 },
    }),
    t({ title: 'Farol', status: 'SPONSORED' }),
    t({ title: 'Neblina', status: 'ARCHIVED' }),
  ];
  const names = (f: Partial<Parameters<typeof filterTitles>[1]>) =>
    filterTitles(list, { kind: null, situation: 'todos', find: '', ...f }).map((x) => x.title);

  it('filters by type, situation, what is missing and the name without accents', () => {
    expect(names({})).toEqual(['Baile', 'Crônicas', 'Farol', 'Maré Alta']);
    expect(names({ kind: 'SERIES' })).toEqual(['Crônicas']);
    expect(names({ situation: 'fila' })).toEqual(['Farol']);
    expect(names({ situation: 'falta' })).toEqual(['Baile']);
    // out of the site: only when asked for
    expect(names({ situation: 'arquivado' })).toEqual(['Neblina']);
    expect(names({ find: 'mare' })).toEqual(['Maré Alta']);
  });

  it('offers only what the server accepts', () => {
    expect(list.filter(hasOpenCampaign).map((x) => x.title)).toEqual(['Crônicas']);
    expect(list.filter(canArchive).map((x) => x.title)).toEqual(['Maré Alta']);
    expect(canArchive(t({ reserved: true }))).toBe(false);
    expect(canArchive(t({ status: 'WATCHED' }))).toBe(true);
  });
});

describe('"Encher com a Fila"', () => {
  const q = [
    { id: 'a', runtimeMinutes: 100, whole: true },
    { id: 'b', runtimeMinutes: 200, whole: true },
    { id: 'serie', runtimeMinutes: 10, whole: false },
    { id: 'c', runtimeMinutes: 60, whole: true },
  ];
  it('keeps the order and skips what does not fit or enters by parts', () => {
    const r = fits(q, 170, (e) => e.whole);
    expect(r.take.map((e) => e.id)).toEqual(['a', 'c']);
    expect(r.left).toBe(10);
    expect(fits(q, 0, (e) => e.whole).take).toEqual([]);
  });
});

describe('no Zod schema in the browser', () => {
  // a Zod object tries `new Function` once when it is made: the CSP refuses it and reports it
  it('client components take only types from the schema files', () => {
    const src = join(import.meta.dirname, '../../src');
    const files = (readdirSync(src, { recursive: true }) as string[]).filter(
      (f) => /\.tsx?$/.test(f) && !f.startsWith('generated'),
    );
    const read = (f: string) => readFileSync(join(src, f), 'utf8');
    const client = files.filter((f) => /^'use client'/m.test(read(f)));
    const pure = files.filter((f) =>
      /^lib\/(?:social|personal|feeds|panel)\/(?!schema|fields)/.test(f),
    );
    const bad = [...client, ...pure].filter((f) =>
      /import (?!type )[^;]*from '[^']*(?:\/schema|panel\/fields)'/.test(read(f)),
    );
    expect(client.length).toBeGreaterThan(50);
    expect(bad).toEqual([]);
  });
});
