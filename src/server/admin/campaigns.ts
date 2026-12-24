import 'server-only';
import type { CampaignRow } from '@/lib/admin/campaigns';
import { pictureFrom } from '@/lib/media';
import { campaignState } from '../catalog/campaigns';
import { db } from '../db';
import { CAMPAIGN_WARN_DAYS } from './counts';

/**
 * Financeiro › Vaquinhas (2026-12-24): every campaign still on the site — open, paused, or paid
 * and waiting for its live — the closest deadline first. Read-only: extending the deadline and
 * lowering the goal go through the same endpoints as the title's editor.
 */
export async function listCampaigns(now = new Date()): Promise<CampaignRow[]> {
  const rows = await db().campaign.findMany({
    where: {
      status: { in: ['OPEN', 'PAUSED', 'FUNDED'] },
      item: { status: { in: ['ACTIVE', 'SPONSORED', 'FUNDED'] } },
    },
    orderBy: { deadlineAt: 'asc' },
    include: {
      item: {
        select: {
          id: true,
          kind: true,
          title: true,
          poster: { select: { width: true, height: true, variants: true, lqip: true } },
        },
      },
    },
  });
  return rows.map((c) => {
    const state = campaignState(c, now);
    return {
      itemId: c.item.id,
      kind: c.item.kind,
      title: c.item.title,
      poster: pictureFrom(c.item.poster),
      state: state === 'OPEN' || state === 'PAUSED' ? state : 'FUNDED',
      goalCents: c.goalCents,
      raisedCents: c.raisedCents,
      reservedCents: c.reservedCents,
      supporters: c.supporterCount,
      deadlineAt: c.deadlineAt.toISOString(),
      soon:
        state === 'PAUSED' ||
        (state === 'OPEN' &&
          c.deadlineAt.getTime() - now.getTime() <= CAMPAIGN_WARN_DAYS * 86_400_000),
    };
  });
}
