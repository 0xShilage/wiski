import 'server-only';
import { fold } from '@/lib/admin/nav';
import { db } from '../db';

export type OnSite = { title: string; status: string; href: string };

const key = (s: string) =>
  fold(s)
    .replace(/\((?:filme|serie|minisserie|telenovela|film|tv series|miniseries)[^)]*\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Which of these titles the catalog already has (by name or original name), 2026-12-24. */
export async function onSite(titles: string[]): Promise<Record<string, OnSite>> {
  const items = await db().catalogItem.findMany({
    where: { status: { not: 'ARCHIVED' } },
    select: { id: true, title: true, originalTitle: true, status: true, kind: true },
  });
  const by = new Map<string, (typeof items)[number]>();
  for (const i of items) for (const t of [i.originalTitle, i.title]) if (t) by.set(key(t), i);
  const TIPO = { MOVIE: 'filmes', SERIES: 'series', FRANCHISE: 'franquias', ANIME: 'animes' };
  return Object.fromEntries(
    titles.flatMap((t) => {
      const i = by.get(key(t));
      return i
        ? [
            [
              t,
              {
                title: i.title,
                status: i.status,
                href: `/admin/catalogo?${new URLSearchParams({ tipo: TIPO[i.kind], item: i.id })}`,
              },
            ],
          ]
        : [];
    }),
  );
}
