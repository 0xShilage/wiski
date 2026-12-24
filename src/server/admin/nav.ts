import 'server-only';
import type { AdminSection } from '@/lib/admin/nav';
import type { Role } from '@/generated/prisma/enums';
import { hiddenSections, type AccessMap } from '@/lib/admin/access';
import { accessOf } from './access';
import { getOscars } from '../site/oscars';

/** Oscar leaves the admin menu this long after the ceremony (winners are marked before that). */
const OSCAR_AFTER_CEREMONY_DAYS = 30;

export type AdminNavState = {
  /** sections out of season: left out of the menu, still found by the quick search */
  hidden: AdminSection[];
  /** sections this moderator may not open (they are in `hidden` too) */
  closed: AdminSection[];
  /** this moderator's limits (empty = none) */
  access: AccessMap;
};

/** The admin menu's state for this request (2026-12-19). */
export async function adminNavState(
  user: { id: string; role: Role },
  now = new Date(),
): Promise<AdminNavState> {
  const [oscars, access] = await Promise.all([getOscars(), accessOf(user)]);
  const closed = hiddenSections(access);
  const after = Date.parse(oscars.board.ceremonyAt) + OSCAR_AFTER_CEREMONY_DAYS * 86_400_000;
  const over = Number.isFinite(after) && now.getTime() > after;
  return {
    hidden: [...new Set<AdminSection>([...closed, ...(over ? (['oscar'] as const) : [])])],
    closed,
    access,
  };
}
