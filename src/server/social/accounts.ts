import 'server-only';
import * as oidc from 'openid-client';
import { z } from 'zod';
import type { SocialAccount, User } from '@/generated/prisma/client';
import type { NetworkId } from '@/lib/social/options';
import { audit } from '../audit/audit';
import { db } from '../db';
import { getEnv } from '../env';
import { logger } from '../log';
import { decryptRecord, encryptRecord, personalKeyReady } from '../personal/crypto';
import { safeEqual, seal, unseal } from '../security/crypto';
import { networks } from './networks';
import type { Reading, Tokens } from './networks/types';

/**
 * The account connected on each network (2026-12-24, docs/phase-6 §93). It is the team's: the
 * Streamer or the Desenvolvedor connects it once, on the network's own page, and the worker reads
 * it from then on (sync.ts). Tokens are encrypted with PERSONAL_DATA_KEY, are only opened here,
 * and never reach a page, a log or the history.
 */
export const SOCIAL_COOKIE_TTL_MS = 10 * 60_000;
const PURPOSE = '__Host-wf_social';

export const canConnect = (network: NetworkId) =>
  personalKeyReady() && networks[network].configured();

const row = (network: NetworkId) => ({ userId: 'team', kind: 'social', id: network });
const lock = (network: NetworkId, tokens: Tokens) => encryptRecord(tokens, row(network));
const tokensSchema = z.object({
  access: z.string(),
  until: z.number(),
  refresh: z.string().optional(),
  renewBy: z.number().optional(),
});
/** null when there is none, or it was written with another key */
export function openTokens(a: Pick<SocialAccount, 'network' | 'tokens'>): Tokens | null {
  if (!a.tokens) return null;
  try {
    return tokensSchema.parse(decryptRecord(a.tokens, row(a.network as NetworkId)));
  } catch {
    return null;
  }
}

/** Keeps a renewed token, unless the account was connected again or taken off meanwhile. */
export async function keepTokens(a: SocialAccount, tokens: Tokens): Promise<void> {
  await db().socialAccount.updateMany({
    where: { network: a.network, on: true, connectedAt: a.connectedAt },
    data: {
      tokens: lock(a.network as NetworkId, tokens),
      renewBy: tokens.renewBy ? new Date(tokens.renewBy) : null,
    },
  });
}

const cookieSchema = z.strictObject({
  s: z.string().min(32).max(128),
  v: z.string().min(43).max(128),
  u: z.uuid(),
  n: z.string(),
});
const sealKeys = () => {
  const env = getEnv();
  return { current: env.COOKIE_SEAL_KEY, previous: env.COOKIE_SEAL_KEY_PREVIOUS };
};
export const callbackUrl = (network: NetworkId) =>
  new URL(`/api/auth/social/${network}/callback`, getEnv().APP_ORIGIN).href;

/** The network's permission page, and the sealed cookie that ties the answer to this person. */
export async function beginConnect(
  network: NetworkId,
  userId: string,
): Promise<{ url: URL; cookie: string } | null> {
  const { login } = networks[network];
  if (!login || !canConnect(network)) return null;
  const state = oidc.randomState();
  const verifier = oidc.randomPKCECodeVerifier();
  const url = login.page({
    state,
    challenge: await oidc.calculatePKCECodeChallenge(verifier),
    redirectUri: callbackUrl(network),
  });
  const value = { s: state, v: verifier, u: userId, n: network };
  return { url, cookie: seal(value, sealKeys(), PURPOSE, SOCIAL_COOKIE_TTL_MS) };
}

type Ctx = { actor: User | null; requestId: string | null };

/** Finishes the permission. Returns why it failed, or null when the account is on. */
export async function completeConnect(
  network: NetworkId,
  ctx: Ctx & { actor: User },
  params: URLSearchParams,
  cookieValue: string | undefined,
  now = new Date(),
): Promise<'cancelado' | 'expirado' | 'incompleto' | 'falha' | null> {
  const { login, who } = networks[network];
  if (!login || !canConnect(network)) return 'falha';
  if (params.get('error')) return params.get('error') === 'access_denied' ? 'cancelado' : 'falha';
  const cookie = cookieSchema.safeParse(
    cookieValue ? unseal(cookieValue, sealKeys(), PURPOSE) : null,
  );
  const state = params.get('state');
  const code = params.get('code');
  // the same person who asked, for the same network, in the same browser
  if (
    !cookie.success ||
    cookie.data.u !== ctx.actor.id ||
    cookie.data.n !== network ||
    !state ||
    !safeEqual(state, cookie.data.s)
  ) {
    return 'expirado';
  }
  if (!code || code.length > 4096) return 'falha';
  try {
    const tokens = await login.exchange({
      code,
      verifier: cookie.data.v,
      redirectUri: callbackUrl(network),
      now,
    });
    if (!tokens) return 'incompleto';
    await saveAccount(network, ctx, await who(tokens), tokens, now);
    return null;
  } catch (err) {
    logger.warn(
      { network, err: err instanceof Error ? err.message : 'unknown' },
      'social account not connected',
    );
    return 'falha';
  }
}

/** Turns the account on. Another account of the same network starts its history from zero. */
export async function saveAccount(
  network: NetworkId,
  ctx: Ctx,
  account: Reading['account'],
  tokens: Tokens,
  now = new Date(),
): Promise<void> {
  await db().$transaction(async (t) => {
    const before = await t.socialAccount.findUnique({ where: { network } });
    const same = before?.accountId === account.id;
    if (before && !same) {
      await t.socialDay.deleteMany({ where: { network } });
      await t.socialItem.deleteMany({ where: { network } });
    }
    const data = {
      on: true,
      accountId: account.id,
      handle: account.handle,
      url: account.url,
      tokens: lock(network, tokens),
      renewBy: tokens.renewBy ? new Date(tokens.renewBy) : null,
      connectedAt: now,
      syncedAt: same ? before.syncedAt : null,
      triedAt: null,
      error: null,
    };
    await t.socialAccount.upsert({
      where: { network },
      create: { network, ...data },
      update: data,
    });
    await audit(
      {
        action: 'social.connect',
        actor: ctx.actor,
        requestId: ctx.requestId,
        targetType: 'SocialAccount',
        targetId: network,
        metadata: { network },
      },
      t,
    );
  });
}

/** A network that needs no sign-in (Twitch): the site's own channel, with the app's key. */
export async function connectByKey(network: NetworkId, ctx: Ctx, now = new Date()): Promise<void> {
  const n = networks[network];
  const tokens = await n.renew(null, now);
  await saveAccount(network, ctx, await n.who(tokens), tokens, now);
}

/** Stops the reading, erases the key here and gives it back there. The numbers so far stay. */
export async function disconnect(network: NetworkId, ctx: Ctx & { actor: User }): Promise<boolean> {
  const before = await db().socialAccount.findUnique({ where: { network } });
  if (!before?.on) return false;
  const tokens = openTokens(before);
  await db().$transaction(async (t) => {
    await t.socialAccount.update({
      where: { network },
      data: { on: false, tokens: null, renewBy: null, error: null },
    });
    await audit(
      {
        action: 'social.disconnect',
        actor: ctx.actor,
        requestId: ctx.requestId,
        targetType: 'SocialAccount',
        targetId: network,
        metadata: { network },
      },
      t,
    );
  });
  if (tokens) {
    await networks[network].login
      ?.revoke(tokens)
      .catch(() => logger.warn({ network }, 'social permission was not given back'));
  }
  return true;
}
