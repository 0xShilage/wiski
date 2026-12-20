import 'server-only';
import { cookies } from 'next/headers';
import {
  ADMIN_NAV_COOKIE,
  parseOpenGroups,
  type AdminGroupId,
  type AdminSection,
} from '@/lib/admin/nav';
import { getOscars } from '../site/oscars';

/** Oscar leaves the admin menu this long after the ceremony (winners are marked before that). */
const OSCAR_AFTER_CEREMONY_DAYS = 30;

export type AdminNavState = {
  /** groups open in the menu (cookie, else the defaults) */
  open: AdminGroupId[];
  /** sections out of season: left out of the menu, still found by the quick search */
  hidden: AdminSection[];
};

/** The admin menu's state for this request (2026-12-19). */
export async function adminNavState(now = new Date()): Promise<AdminNavState> {
  const [jar, oscars] = await Promise.all([cookies(), getOscars()]);
  const hidden: AdminSection[] = [];
  const after = Date.parse(oscars.board.ceremonyAt) + OSCAR_AFTER_CEREMONY_DAYS * 86_400_000;
  if (Number.isFinite(after) && now.getTime() > after) hidden.push('oscar');
  return { open: parseOpenGroups(jar.get(ADMIN_NAV_COOKIE)?.value), hidden };
}
