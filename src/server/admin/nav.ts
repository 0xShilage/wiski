import 'server-only';
import type { AdminSection } from '@/lib/admin/nav';
import { getOscars } from '../site/oscars';

/** Oscar leaves the admin menu this long after the ceremony (winners are marked before that). */
const OSCAR_AFTER_CEREMONY_DAYS = 30;

export type AdminNavState = {
  /** sections out of season: left out of the menu, still found by the quick search */
  hidden: AdminSection[];
};

/** The admin menu's state for this request (2026-12-19). */
export async function adminNavState(now = new Date()): Promise<AdminNavState> {
  const oscars = await getOscars();
  const after = Date.parse(oscars.board.ceremonyAt) + OSCAR_AFTER_CEREMONY_DAYS * 86_400_000;
  return { hidden: Number.isFinite(after) && now.getTime() > after ? ['oscar'] : [] };
}
