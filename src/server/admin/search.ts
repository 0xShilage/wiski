import 'server-only';
import { normalizeUsername } from '@/lib/username';
import { db } from '../db';

export type AdminSearchResult = {
  titles: {
    id: string;
    kind: 'MOVIE' | 'SERIES' | 'FRANCHISE' | 'ANIME';
    title: string;
    year: number | null;
    status: string;
  }[];
  people: { username: string; role: string; status: string }[];
};

const TAKE = 6;

/**
 * The panel's quick search (2026-12-19): titles by name (original title too) and people by
 * @username prefix. Staff only (the route); sections are matched in the browser.
 */
export async function adminSearch(q: string): Promise<AdminSearchResult> {
  const text = q.trim();
  const person = text.startsWith('@');
  const name = normalizeUsername(text.replace(/^@/, '')).replace(/[^a-z0-9_]/g, '');
  const [titles, people] = await Promise.all([
    person
      ? Promise.resolve([])
      : db().catalogItem.findMany({
          where: {
            status: { not: 'ARCHIVED' },
            OR: [
              { title: { contains: text, mode: 'insensitive' } },
              { originalTitle: { contains: text, mode: 'insensitive' } },
            ],
          },
          orderBy: [{ title: 'asc' }],
          take: TAKE,
          select: { id: true, kind: true, title: true, year: true, status: true },
        }),
    name.length >= 2
      ? db().user.findMany({
          where: { username: { startsWith: name }, status: { not: 'DELETED' } },
          orderBy: { username: 'asc' },
          take: person ? TAKE : 3,
          select: { username: true, role: true, status: true },
        })
      : Promise.resolve([]),
  ]);
  return {
    titles,
    people: people.flatMap((p) => (p.username ? [{ ...p, username: p.username }] : [])),
  };
}
