import 'server-only';
import type { AdminCounts } from '@/lib/admin/nav';
import { db } from '../db';
import { orderCounts } from '../checkout/admin';
import { waitingCount } from '../reviews/moderation';
import { pendingRoletaCount } from '../roleta/roleta';

/** A campaign whose deadline is this close (or past) is on the "Hoje" list (2026-12-19). */
export const CAMPAIGN_WARN_DAYS = 3;

/** Campaigns about to pause (or paused) that still need money: the "Hoje" list's last item. */
export function campaignsNeedingAction(now = new Date()) {
  return {
    status: { in: ['OPEN', 'PAUSED'] as ('OPEN' | 'PAUSED')[] },
    remainingCents: { gt: 0 },
    deadlineAt: { lte: new Date(now.getTime() + CAMPAIGN_WARN_DAYS * 86_400_000) },
    item: { status: 'ACTIVE' as const },
  };
}

/** Sidebar badges: reviews waiting, orders needing a decision, unread contact messages, new
 *  suggestions, Roleta prizes waiting, and (2026-12-19) campaigns about to pause or paused.
 *  Sponsor names and messages are never a queue (2026-11-04). */
export async function opsCounts(now = new Date()): Promise<AdminCounts> {
  const [waiting, orders, unread, suggestions, roleta, campaigns] = await Promise.all([
    waitingCount(),
    orderCounts(),
    db().contactMessage.count({ where: { status: 'NEW' } }),
    db().suggestion.count({ where: { status: 'NEW' } }),
    pendingRoletaCount(),
    db().campaign.count({ where: campaignsNeedingAction(now) }),
  ]);
  return { waiting, attention: orders.attention, unread, suggestions, roleta, campaigns };
}
