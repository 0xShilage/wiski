import 'server-only';
import { addDays, diffDays, today as dayOf } from '@/lib/panel/days';
import type { AccountState, SocialNumbers } from '@/lib/social/numbers';
import { ITEM_FORMATS, NETWORKS, type ItemFormat, type NetworkId } from '@/lib/social/options';
import { db } from '../db';
import { canConnect } from './accounts';

/** Enough for "3 meses" and a number from before it. */
const DAYS = 100;
const ITEM_DAYS = 400;
const MAX_ITEMS = 600;

const formatOf = (f: string): ItemFormat => ITEM_FORMATS.find((x) => x.id === f)?.id ?? 'longo';

type Row = { on: boolean; syncedAt: Date | null; error: string | null };
function stateOf(a: Row): AccountState {
  if (!a.on) return 'desligada';
  if (a.error?.startsWith('renovar')) return 'renovar';
  if (a.error?.startsWith('permissao')) return 'recusada';
  if (a.error) return 'falha';
  return a.syncedAt ? 'ligada' : 'lendo';
}

/** Everything the pages show of the networks. Never a key, nor the reason in the network's words. */
export async function readNumbers(now = new Date()): Promise<SocialNumbers> {
  const today = dayOf(now);
  const [accounts, days, items] = await Promise.all([
    db().socialAccount.findMany({ omit: { tokens: true } }),
    db().socialDay.findMany({
      where: { day: { gte: new Date(`${addDays(today, -DAYS)}T00:00:00Z`) } },
      orderBy: { day: 'asc' },
    }),
    db().socialItem.findMany({
      where: { publishedAt: { gte: new Date(now.getTime() - ITEM_DAYS * 86_400_000) } },
      include: { post: { select: { data: true } } },
      orderBy: { publishedAt: 'desc' },
      take: MAX_ITEMS,
    }),
  ]);
  return {
    accounts: NETWORKS.map((n) => {
      const a = accounts.find((x) => x.network === n.id);
      const near = a?.on && a.renewBy && diffDays(today, dayOf(a.renewBy)) <= 30;
      return {
        network: n.id,
        state: !canConnect(n.id) ? 'sem-app' : a ? stateOf(a) : 'desligada',
        handle: a?.handle ?? null,
        url: a?.url ?? null,
        at: a?.syncedAt?.toISOString() ?? null,
        renewBy: near ? dayOf(a.renewBy!) : null,
      };
    }),
    days: days.map((d) => ({
      network: d.network as NetworkId,
      day: d.day.toISOString().slice(0, 10),
      followers: d.followers,
      views: d.views,
      viewerSum: d.viewerSum,
      viewerSamples: d.viewerSamples,
      viewerPeak: d.viewerPeak,
    })),
    items: items.map((i) => ({
      network: i.network as NetworkId,
      id: i.id,
      title: i.title,
      url: i.url,
      format: formatOf(i.format),
      day: dayOf(i.publishedAt),
      views: i.views,
      likes: i.likes,
      comments: i.comments,
      shares: i.shares,
      postId: i.postId,
      hook: !!(i.post?.data as { hook?: unknown } | null | undefined)?.hook,
    })),
  };
}
