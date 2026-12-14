import 'server-only';
import { z } from 'zod';
import type { User } from '@/generated/prisma/client';
import { type NameBadge } from '@/lib/name-badge';
import { oscarWinners, type OscarsBoard } from '@/lib/oscars';
import { rankedUser, withPositions } from '../community/rankings';
import { nameBadgeOf, nameBadgeUserSelect } from '../community/name-badge';
import { db } from '../db';
import { HttpError, Problems } from '../http/problem';
import { CATEGORY_KEY, getOscars, NOMINEE_ID } from '../site/oscars';

/**
 * Oscar guesses (2026-12-13, docs/phase-6/README.md §69). A signed-in viewer with a username picks,
 * in each category, the nominee they think will win. A guess can be changed or taken back until
 * the ceremony starts (the board's `ceremonyAt`) or until the team marks that category's winner in
 * Admin › Oscar, whichever comes first. Each right guess is a point; the ranking on /oscar lists
 * who got the most (equal scores share a place), with the same people as /ranking (active, with
 * a username, ranking not turned off, not the streamer).
 */
type Viewer = Pick<User, 'id' | 'username' | 'status'>;

export const oscarGuessInput = z
  .object({
    category: z.string().regex(CATEGORY_KEY),
    /** null takes the guess back */
    nomineeId: z.string().regex(NOMINEE_ID).nullable(),
  })
  .strict();

export const OscarGuessProblems = {
  onboarding: () =>
    new HttpError(409, 'ONBOARDING_REQUIRED', 'Escolha seu nome de usuário antes de palpitar.'),
  suspended: () =>
    new HttpError(403, 'ACCOUNT_SUSPENDED', 'Sua conta está suspensa e não pode palpitar.'),
  closed: () =>
    new HttpError(409, 'OSCAR_GUESSES_CLOSED', 'Os palpites fecharam quando a cerimônia começou.'),
  decided: () =>
    new HttpError(
      409,
      'OSCAR_CATEGORY_DECIDED',
      'Esta categoria já tem vencedor: não dá mais para mudar o palpite.',
    ),
  noNominees: () =>
    new HttpError(
      409,
      'OSCAR_NO_NOMINEES',
      'Esta categoria ainda não tem indicados. Os palpites abrem quando eles saírem.',
    ),
};

/** category key → nominee id */
export type OscarGuesses = Record<string, string>;

export async function myOscarGuesses(userId: string, edition: number): Promise<OscarGuesses> {
  const rows = await db().oscarGuess.findMany({
    where: { userId, edition },
    select: { category: true, nomineeId: true },
  });
  return Object.fromEntries(rows.map((r) => [r.category, r.nomineeId]));
}

export async function setOscarGuess(
  user: Viewer,
  input: z.infer<typeof oscarGuessInput>,
  now = new Date(),
): Promise<{ guesses: OscarGuesses }> {
  if (!user.username) throw OscarGuessProblems.onboarding();
  if (user.status !== 'ACTIVE') throw OscarGuessProblems.suspended();
  const { board } = await getOscars();
  if (now.getTime() >= Date.parse(board.ceremonyAt)) throw OscarGuessProblems.closed();
  const cat = board.categories.find((c) => c.key === input.category);
  if (!cat) throw Problems.notFound();
  if (!cat.nominees.length) throw OscarGuessProblems.noNominees();
  if (cat.nominees.some((n) => n.winner)) throw OscarGuessProblems.decided();

  const key = { edition: board.edition, userId: user.id, category: cat.key };
  if (input.nomineeId === null) {
    await db().oscarGuess.deleteMany({ where: key });
  } else {
    if (!cat.nominees.some((n) => n.id === input.nomineeId)) {
      throw Problems.validation([{ path: 'nomineeId', message: 'Indicado fora desta categoria.' }]);
    }
    await db().oscarGuess.upsert({
      where: { edition_userId_category: key },
      create: { ...key, nomineeId: input.nomineeId },
      update: { nomineeId: input.nomineeId },
    });
  }
  return { guesses: await myOscarGuesses(user.id, board.edition) };
}

export type OscarRankRow = {
  position: number;
  username: string;
  avatarKey: string;
  /** right guesses */
  value: number;
  badge: NameBadge | null;
};
export type OscarRanking = {
  /** categories that already have a winner */
  decided: number;
  /** people with at least one guess this edition */
  participants: number;
  rows: OscarRankRow[];
  /** the signed-in viewer: right guesses, and their place when they are in the ranking */
  me: { correct: number; position: number | null } | null;
};

export const OSCAR_RANKING_SIZE = 20;

export async function oscarRanking(
  board: OscarsBoard,
  userId: string | null,
): Promise<OscarRanking> {
  const winners = oscarWinners(board);
  const participants = (
    await db().oscarGuess.groupBy({ by: ['userId'], where: { edition: board.edition } })
  ).length;
  if (!winners.size) {
    return {
      decided: 0,
      participants,
      rows: [],
      me: userId ? { correct: 0, position: null } : null,
    };
  }
  const right = {
    edition: board.edition,
    OR: [...winners].map(([category, nomineeId]) => ({ category, nomineeId })),
  };
  const groups = await db().oscarGuess.groupBy({
    by: ['userId'],
    where: { ...right, user: rankedUser },
    _count: { _all: true },
  });
  const byId = new Map(groups.map((g) => [g.userId, g._count._all]));
  const users = byId.size
    ? await db().user.findMany({
        where: { id: { in: [...byId.keys()] } },
        select: { id: true, username: true, avatarKey: true, ...nameBadgeUserSelect },
      })
    : [];
  const ranked = withPositions(
    users
      .map((u) => ({
        id: u.id,
        username: u.username!,
        avatarKey: u.avatarKey,
        value: byId.get(u.id)!,
        badge: nameBadgeOf(u),
      }))
      .sort((a, b) => b.value - a.value || a.username.localeCompare(b.username)),
  );
  let me: OscarRanking['me'] = null;
  if (userId) {
    const mine = ranked.find((r) => r.id === userId);
    me = mine
      ? { correct: mine.value, position: mine.position }
      : { correct: await db().oscarGuess.count({ where: { ...right, userId } }), position: null };
  }
  return {
    decided: winners.size,
    participants,
    rows: ranked.slice(0, OSCAR_RANKING_SIZE).map(({ id: _id, ...r }) => r),
    me,
  };
}
