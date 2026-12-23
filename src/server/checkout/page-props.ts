import 'server-only';
import type { CheckoutProps } from '@/lib/checkout/types';
import { publicCached } from '@/server/cache/public';
import { getCurrentSession } from '../auth/current';
import { getEnv } from '../env';
import { activeRuleSet } from '../pricing/ruleset';
import { perkFor } from './orders';
import { CLOSED_COPY, checkoutStatus, currentLegal } from './status';

/** The part that is about the visitor. Never cached: it carries their e-mail. */
type VisitorPart = Pick<CheckoutProps, 'signedIn' | 'perk'>;

/** The part that is the same for everyone (no secrets: the Turnstile site key is public). */
async function checkoutSharedFresh(): Promise<Omit<CheckoutProps, keyof VisitorPart>> {
  const [status, rs, legal] = await Promise.all([
    checkoutStatus(),
    activeRuleSet(),
    currentLegal(),
  ]);
  return {
    open: status.open,
    closedCopy: status.open ? null : CLOSED_COPY[status.reason],
    siteKey: getEnv().TURNSTILE_SITE_KEY,
    legal: legal
      ? { terms: legal.TERMS.version, privacy: legal.PRIVACY.version, refund: legal.REFUND.version }
      : null,
    tiers:
      rs?.config.queueJump.enabled === true
        ? rs.config.queueJump.tiers.map((t) => ({ id: t.id, label: t.label, bps: t.bps }))
        : [],
    contributionMinCents: rs?.config.contributions.minCents ?? 500,
  };
}

/** Read from memory for a few seconds (2026-12-19, src/server/cache/public.ts). */
const checkoutShared = publicCached('checkout.shared', checkoutSharedFresh);

/**
 * What the checkout forms on the detail pages need. Only the shared part comes from memory; who is
 * signed in is read on every request (2026-12-23: the whole object used to be cached, so a visitor
 * could get the previous visitor's e-mail in "Pedido na conta …").
 */
export async function checkoutProps(): Promise<CheckoutProps> {
  const [shared, ctx] = await Promise.all([checkoutShared(), getCurrentSession()]);
  const user = ctx?.user ?? null;
  const perk = perkFor(user);
  return {
    ...shared,
    signedIn: user ? { email: user.email } : null,
    perk: perk === 'NONE' ? null : perk === 'VIP' ? 'VIP' : 'MODERATOR',
  };
}
