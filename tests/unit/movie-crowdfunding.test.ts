/** Movies are crowdfunded (2026-12-18): the goal, the status a funded campaign leaves, the copy. */
import { describe, expect, it } from 'vitest';
import { priceLine } from '@/components/catalog/SponsorLine';
import { fundedItemStatus } from '@/lib/catalog/kinds';
import { movieGoalCents } from '@/lib/catalog/pricing';
import type { PublicCampaign } from '@/lib/catalog/types';

const campaign = (over: Partial<PublicCampaign> = {}): PublicCampaign => ({
  id: null,
  goalCents: 2000,
  raisedCents: 0,
  remainingCents: 2000,
  supporterCount: 0,
  deadlineAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
  extensions: 0,
  state: 'OPEN',
  ...over,
});

describe('movie goal', () => {
  it('is the price, rounded up to whole reais so whole-real contributions reach it', () => {
    expect(movieGoalCents(100, null)).toBe(2000);
    expect(movieGoalCents(140, null)).toBe(3000);
    expect(movieGoalCents(100, 2990)).toBe(3000);
    expect(movieGoalCents(100, 4500)).toBe(4500);
  });
});

describe('funded status', () => {
  it('a movie becomes SPONSORED (ci_status_kind), a series or franchise FUNDED', () => {
    expect(fundedItemStatus('MOVIE')).toBe('SPONSORED');
    expect(fundedItemStatus('SERIES')).toBe('FUNDED');
    expect(fundedItemStatus('ANIME')).toBe('FUNDED');
    expect(fundedItemStatus('FRANCHISE')).toBe('FUNDED');
  });
});

describe('the movie line', () => {
  const base = { slug: 'x', sponsorName: null } as const;
  it('shows the goal, then what was raised, a pause, the goal met, and the old single sponsor', () => {
    expect(priceLine({ ...base, state: 'ACTIVE', campaign: campaign() })).toEqual({
      lead: 'Vaquinha: meta de ',
      amount: 'R$ 20,00',
      rest: ' · qualquer valor a partir de R$ 5',
    });
    expect(
      priceLine({ ...base, state: 'ACTIVE', campaign: campaign({ id: 'c', raisedCents: 1200 }) }),
    ).toEqual({
      lead: 'Vaquinha: ',
      amount: 'R$ 12,00',
      rest: ' de R$ 20,00 · qualquer valor a partir de R$ 5',
    });
    expect(
      priceLine({ ...base, state: 'PAUSED', campaign: campaign({ id: 'c', state: 'PAUSED' }) })
        .rest,
    ).toContain('aguardando prorrogação');
    expect(
      priceLine({ ...base, state: 'SPONSORED', campaign: campaign({ id: 'c', state: 'FUNDED' }) })
        .lead,
    ).toBe('Meta atingida');
    expect(
      priceLine({ ...base, state: 'SPONSORED', sponsorName: '@ana', campaign: null }).lead,
    ).toBe('Patrocinado por @ana');
  });
});
