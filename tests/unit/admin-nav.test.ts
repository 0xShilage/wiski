/** The admin menu's groups (2026-12-19, "navegação nova"). */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ADMIN_GROUPS,
  ADMIN_GROUPS_OPEN_BY_DEFAULT,
  groupOf,
  labelOf,
  matchSections,
  parseOpenGroups,
  serializeOpenGroups,
  totalPending,
} from '@/lib/admin/nav';

const ROOT = join(import.meta.dirname, '../..');

describe('admin menu', () => {
  it('lists every admin page exactly once (Hoje on its own), in seven task groups', () => {
    const pages = readdirSync(join(ROOT, 'src/app/admin')).filter((d) =>
      statSync(join(ROOT, 'src/app/admin', d)).isDirectory(),
    );
    const listed = ADMIN_GROUPS.flatMap((g) => g.links.map((l) => l.id));
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed, 'hoje'].sort()).toEqual([...pages].sort());
    expect(ADMIN_GROUPS.map((g) => g.label)).toEqual([
      'Live',
      'Catálogo',
      'Financeiro',
      'Comunidade',
      'Eventos',
      'Site',
      'Sistema',
    ]);
    expect(groupOf('pedidos')?.label).toBe('Financeiro');
    expect(labelOf('ao-vivo')).toBe('Modo ao vivo');
    expect(labelOf('hoje')).toBe('Hoje');
  });

  it('keeps the open groups in a cookie value; no cookie = the defaults; junk ignored', () => {
    expect(parseOpenGroups(undefined)).toEqual(ADMIN_GROUPS_OPEN_BY_DEFAULT);
    expect(parseOpenGroups('-')).toEqual([]);
    expect(parseOpenGroups('live.sistema.nada')).toEqual(['live', 'sistema']);
    expect(serializeOpenGroups([])).toBe('-');
    expect(serializeOpenGroups(['live', 'financeiro'])).toBe('live.financeiro');
  });

  it('search finds sections by name, group or keyword, without accents or case', () => {
    expect(matchSections('moderacao').map((l) => l.id)).toEqual(['moderacao']);
    expect(matchSections('PIX').map((l) => l.id)).toEqual(['pedidos']);
    expect(matchSections('financeiro').map((l) => l.id)).toEqual(['pedidos', 'cupons', 'metas']);
    expect(matchSections('  ')).toEqual([]);
  });

  it('the Hoje badge adds up everything waiting', () => {
    expect(
      totalPending({
        waiting: 4,
        attention: 1,
        unread: 2,
        suggestions: 3,
        roleta: 2,
        campaigns: 1,
      }),
    ).toBe(13);
  });
});
