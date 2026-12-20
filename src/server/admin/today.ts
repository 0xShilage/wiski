import 'server-only';
import type { AdminCounts } from '@/lib/admin/nav';
import { campaignState } from '../catalog/campaigns';
import { db } from '../db';
import { queue, sessionsWithEntries } from '../live/schedule';
import { campaignsNeedingAction } from './counts';

export type TodayCampaign = {
  itemId: string;
  kind: 'MOVIE' | 'SERIES' | 'FRANCHISE' | 'ANIME';
  title: string;
  raisedCents: number;
  goalCents: number;
  deadlineAt: string;
  paused: boolean;
  /** whole days left before it pauses (0 = today); null once paused */
  daysLeft: number | null;
};

export type TodaySession = {
  id: string;
  status: 'PLANNED' | 'LIVE';
  startsAt: string;
  capacityMinutes: number;
  bookedMinutes: number;
  entries: { key: string; title: string; minutes: number; playing: boolean }[];
};

export type TodayOverview = {
  counts: AdminCounts;
  campaigns: TodayCampaign[];
  session: TodaySession | null;
  /** titles waiting in the Fila, and for how many whole days the oldest has waited */
  waiting: { count: number; oldestDays: number | null };
};

/**
 * Admin › Hoje (2026-12-19): what waits for the team, the live that's on (or the next one) and
 * the Fila still without a live. Read-only: every action links to its own section.
 */
export async function todayOverview(counts: AdminCounts, now = new Date()): Promise<TodayOverview> {
  const [campaignRows, sessions, fila] = await Promise.all([
    db().campaign.findMany({
      where: campaignsNeedingAction(now),
      orderBy: { deadlineAt: 'asc' },
      take: 6,
      include: { item: { select: { id: true, kind: true, title: true } } },
    }),
    sessionsWithEntries({
      from: new Date(now.getTime() - 12 * 3_600_000),
      statuses: ['PLANNED', 'LIVE'],
      take: 4,
    }),
    queue(),
  ]);
  const live = sessions.find((s) => s.status === 'LIVE');
  const next =
    live ??
    sessions
      .filter(
        (s) => s.status === 'PLANNED' && s.startsAt.getTime() >= now.getTime() - 6 * 3_600_000,
      )
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0];
  const oldest = fila
    .map((e) => Date.parse(e.since))
    .filter((t) => Number.isFinite(t) && t > 0)
    .sort((a, b) => a - b)[0];
  const DAY = 86_400_000;
  return {
    counts,
    campaigns: campaignRows.map((c) => ({
      itemId: c.item.id,
      kind: c.item.kind,
      title: c.item.title,
      raisedCents: c.raisedCents,
      goalCents: c.goalCents,
      deadlineAt: c.deadlineAt.toISOString(),
      paused: campaignState(c, now) === 'PAUSED',
      daysLeft:
        campaignState(c, now) === 'PAUSED'
          ? null
          : Math.max(0, Math.floor((c.deadlineAt.getTime() - now.getTime()) / DAY)),
    })),
    session: next
      ? {
          id: next.id,
          status: next.status as 'PLANNED' | 'LIVE',
          startsAt: next.startsAt.toISOString(),
          capacityMinutes: next.capacityMinutes,
          bookedMinutes: next.bookedMinutes,
          entries: next.entries.map((e) => ({
            key: `${e.kind}:${e.id}`,
            title: e.segment?.label ?? e.item?.title ?? 'Evento',
            minutes: e.runtimeMinutes,
            playing: next.playing?.id === e.id,
          })),
        }
      : null,
    waiting: {
      count: fila.length,
      oldestDays: oldest === undefined ? null : Math.floor((now.getTime() - oldest) / DAY),
    },
  };
}
