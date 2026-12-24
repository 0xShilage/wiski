/** The admin panel's places, tabs and quick search (2026-12-24, "painel novo"). */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { goalRange, missingCents } from '@/lib/admin/campaigns';
import {
  dayOf,
  daysBetween,
  monthDays,
  monthLabel,
  parseMonth,
  shiftMonth,
} from '@/lib/admin/month';
import {
  ADMIN_ACTIONS,
  ADMIN_PLACES,
  labelOf,
  matchActions,
  matchSections,
  onPhoneBar,
  placeOf,
  placePending,
  placesOf,
  tabOf,
  totalPending,
  visibleTabs,
} from '@/lib/admin/nav';

const ROOT = join(import.meta.dirname, '../..');
const COUNTS = { waiting: 4, attention: 1, unread: 2, suggestions: 3, roleta: 2, campaigns: 1 };
const listed = ADMIN_PLACES.flatMap((p) => p.tabs.flatMap((t) => t.links.map((l) => l.id)));

describe('admin menu', () => {
  it('lists every admin page exactly once, by area', () => {
    const pages = readdirSync(join(ROOT, 'src/app/admin')).filter((d) =>
      statSync(join(ROOT, 'src/app/admin', d)).isDirectory(),
    );
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual([...pages].sort());
    const labels = (area: 'site' | 'pessoal' | 'redes') => placesOf(area).map((p) => p.label);
    expect(labels('site')).toEqual([
      'Hoje',
      'Agenda',
      'Live',
      'Catálogo',
      'Financeiro',
      'Comunidade',
      'Site',
    ]);
    expect(labels('pessoal')).toEqual(['Meu dia', 'Agenda', 'Finanças', 'Rotina', 'Planos']);
    expect(labels('redes')).toEqual([
      'Visão geral',
      'Calendário',
      'Criar',
      'Em alta',
      'Notícias',
      'Plataformas',
    ]);
    // a phone's bar has room for four and "Mais"
    for (const area of ['site', 'pessoal', 'redes'] as const) {
      expect(placesOf(area).filter(onPhoneBar)).toHaveLength(4);
    }
    expect(placeOf('vaquinhas').label).toBe('Financeiro');
    expect(tabOf('bingo').label).toBe('Brincadeiras');
    expect(labelOf('ao-vivo')).toBe('No ar');
  });

  it('leaves out a page out of season, and its tab when nothing else is in it', () => {
    const catalogo = placeOf('oscar');
    const especiais = (hidden: Parameters<typeof visibleTabs>[1]) =>
      visibleTabs(catalogo, hidden).find((t) => t.label === 'Especiais');
    expect(especiais(['oscar'])?.links.map((l) => l.id)).toEqual(['guias', 'jogos']);
    expect(especiais(['oscar', 'guias', 'jogos'])).toBeUndefined();
  });

  it('search finds pages by name, place or keyword, without accents or case', () => {
    expect(matchSections('moderacao').map((l) => l.id)).toEqual(['moderacao']);
    expect(matchSections('PIX').map((l) => l.id)).toEqual(['pedidos']);
    expect(matchSections('metas').map((l) => l.id)).toEqual(['cupons']);
    expect(matchSections('financeiro').map((l) => l.id)).toEqual([
      'pedidos',
      'vaquinhas',
      'cupons',
      'analise',
    ]);
    expect(matchSections('bingo')[0]?.place).toBe('Live, Brincadeiras');
    // the same name in two areas: the place says which
    expect(matchSections('agenda').map((l) => l.place)).toContain('Vida pessoal');
    expect(matchSections('noticias')[0]?.place).toBe('Redes sociais');
    expect(matchSections('  ')).toEqual([]);
  });

  it('search also finds things to do, whatever the order of the words', () => {
    expect(matchActions('ja pago').map((a) => a.label)).toEqual(['Registrar Já pago']);
    expect(matchActions('cupom criar').map((a) => a.label)).toEqual(['Criar um cupom']);
    expect(matchActions('')).toEqual([]);
    for (const a of ADMIN_ACTIONS) expect(listed).toContain(a.where);
  });

  it('the badges add up: Hoje everything, a place its own tabs', () => {
    expect(totalPending(COUNTS)).toBe(13);
    expect(placePending(placeOf('hoje'), COUNTS)).toBe(13);
    expect(placePending(placeOf('pedidos'), COUNTS)).toBe(2);
    expect(placePending(placeOf('pessoas'), COUNTS)).toBe(9);
    expect(placePending(placeOf('agenda'), COUNTS)).toBe(0);
    // nothing waits in a place that is not on the menu
    const places = ADMIN_PLACES.filter((p) => p.id !== 'hoje');
    expect(places.reduce((s, p) => s + placePending(p, COUNTS), 0)).toBe(13);
  });
});

describe('Vaquinhas: how low a goal can go', () => {
  it('from what is raised or in an open Pix, in whole reais, to one real below today', () => {
    expect(goalRange({ goalCents: 20_000, raisedCents: 14_800, reservedCents: 0 })).toEqual({
      min: 148,
      max: 199,
    });
    // an uneven amount rounds up: R$ 14,01 raised cannot become a goal of R$ 14
    expect(goalRange({ goalCents: 3_000, raisedCents: 1_001, reservedCents: 400 })).toEqual({
      min: 15,
      max: 29,
    });
  });

  it('never below R$ 5, and null when there is no room', () => {
    expect(goalRange({ goalCents: 2_000, raisedCents: 0, reservedCents: 0 })?.min).toBe(5);
    expect(goalRange({ goalCents: 500, raisedCents: 0, reservedCents: 0 })).toBeNull();
    expect(goalRange({ goalCents: 8_000, raisedCents: 8_000, reservedCents: 0 })).toBeNull();
  });

  it('what is missing never goes negative', () => {
    expect(missingCents({ goalCents: 3_000, raisedCents: 2_000 })).toBe(1_000);
    expect(missingCents({ goalCents: 3_000, raisedCents: 3_200 })).toBe(0);
  });
});

describe('Agenda › Mês', () => {
  it('whole weeks from Monday, whatever day the month starts on', () => {
    const dec = monthDays({ year: 2026, month: 12 }); // Dec 1st is a Tuesday
    expect(dec).toHaveLength(35);
    expect(dec[0]).toEqual({ day: '2026-11-30', number: 30, inMonth: false });
    expect(dec.at(-1)?.day).toBe('2027-01-03');
    expect(monthDays({ year: 2027, month: 2 })).toHaveLength(28); // Monday the 1st to Sunday
    expect(monthDays({ year: 2027, month: 8 })).toHaveLength(42); // a Sunday the 1st
    expect(monthDays({ year: 2028, month: 2 }).filter((d) => d.inMonth)).toHaveLength(29);
  });

  it('reads the address, crosses the year, and refuses anything else', () => {
    expect(parseMonth('2026-12')).toEqual({ year: 2026, month: 12 });
    for (const bad of ['2026-13', '2026-1', '1999-01', '', undefined, ['2026-12']]) {
      expect(parseMonth(bad)).toBeNull();
    }
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
    expect(monthLabel({ year: 2026, month: 12 })).toBe('dezembro de 2026');
  });

  it('a live at 22:30 in São Paulo stays on its day, though it is the next one in UTC', () => {
    expect(dayOf(new Date('2026-12-25T01:30:00Z'))).toBe('2026-12-24');
  });

  it('days off are cut to the weeks shown', () => {
    expect(daysBetween('2026-11-28', '2026-12-02', '2026-11-30', '2027-01-03')).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ]);
    expect(daysBetween('2027-01-02', '2027-01-09', '2026-11-30', '2027-01-03')).toHaveLength(2);
  });
});
