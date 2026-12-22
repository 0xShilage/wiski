import type { PublicCampaign, PublicItem } from './types';

/**
 * "Falta pouco" (2026-12-22): open vaquinhas that already have money, of every kind, the ones
 * missing the least first (then the fullest). Empty when none has any: the block hides.
 */
export type AlmostItem = PublicItem & { campaign: PublicCampaign };

export function almostThere(items: readonly PublicItem[], take = 5): AlmostItem[] {
  return items
    .filter(
      (i): i is AlmostItem =>
        i.state === 'ACTIVE' &&
        i.campaign?.state === 'OPEN' &&
        i.campaign.raisedCents > 0 &&
        i.campaign.raisedCents < i.campaign.goalCents,
    )
    .sort(
      (a, b) =>
        missing(a) - missing(b) ||
        b.campaign.raisedCents / b.campaign.goalCents -
          a.campaign.raisedCents / a.campaign.goalCents ||
        a.title.localeCompare(b.title, 'pt-BR'),
    )
    .slice(0, take);
}

/** What is still to be raised, pending Pix included (they may expire). */
export function missing(i: AlmostItem): number {
  return i.campaign.goalCents - i.campaign.raisedCents;
}

/** Seats lit out of `n`, never none and never all while the goal is open. */
export function litSeats(c: Pick<PublicCampaign, 'raisedCents' | 'goalCents'>, n: number): number {
  return Math.max(1, Math.min(n - 1, Math.floor((c.raisedCents / Math.max(1, c.goalCents)) * n)));
}
