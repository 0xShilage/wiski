/** Financeiro › Vaquinhas (2026-12-24): the row the page shows, and its rules. Client-safe. */
import type { Picture } from '@/lib/media';

export type CampaignRow = {
  itemId: string;
  kind: 'MOVIE' | 'SERIES' | 'FRANCHISE' | 'ANIME';
  title: string;
  poster: Picture | null;
  state: 'OPEN' | 'PAUSED' | 'FUNDED';
  goalCents: number;
  /** confirmed payments */
  raisedCents: number;
  /** a Pix opened and not paid yet */
  reservedCents: number;
  supporters: number;
  deadlineAt: string;
  /** pauses within 3 days, or already paused */
  soon: boolean;
};

/** The smallest goal the site takes (server/catalog/input.ts `goalInput`). */
const MIN_GOAL_CENTS = 500;

/** The whole-real goals a campaign can be lowered to; null when there is no room. */
export function goalRange(
  c: Pick<CampaignRow, 'goalCents' | 'raisedCents' | 'reservedCents'>,
): { min: number; max: number } | null {
  const floor = Math.max(MIN_GOAL_CENTS, c.raisedCents + c.reservedCents);
  const min = Math.ceil(floor / 100);
  const max = Math.ceil(c.goalCents / 100) - 1;
  return min <= max ? { min, max } : null;
}

export function missingCents(c: Pick<CampaignRow, 'goalCents' | 'raisedCents'>): number {
  return Math.max(0, c.goalCents - c.raisedCents);
}
