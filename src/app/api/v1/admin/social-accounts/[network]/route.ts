import { HttpError, Problems } from '@/server/http/problem';
import { route } from '@/server/http/route';
import { logger } from '@/server/log';
import { RL } from '@/server/ratelimit/rules';
import { canConnect, connectByKey, disconnect } from '@/server/social/accounts';
import { isNetwork, networks } from '@/server/social/networks';

type P = { network: string };

/** POST — turn on a network that needs no sign-in (Twitch); the others go through their page. */
export const POST = route<'streamer', undefined, undefined, P>(
  { methods: ['POST'], access: 'streamer', rateLimit: RL.adminWrite },
  async ({ user, requestId, params }) => {
    const { network } = params;
    if (!isNetwork(network) || networks[network].login) throw Problems.notFound();
    const failed = new HttpError(502, 'NETWORK_UNAVAILABLE', 'A rede não respondeu agora.');
    if (!canConnect(network)) throw failed;
    await connectByKey(network, { actor: user, requestId }).catch((err: unknown) => {
      logger.warn(
        { network, err: err instanceof Error ? err.message : 'unknown' },
        'not connected',
      );
      throw failed;
    });
    return { ok: true };
  },
);

/** DELETE — stop reading a network; its key is erased here and given back there. */
export const DELETE = route<'streamer', undefined, undefined, P>(
  { methods: ['DELETE'], access: 'streamer', rateLimit: RL.adminWrite },
  async ({ user, requestId, params }) => {
    if (!isNetwork(params.network)) throw Problems.notFound();
    await disconnect(params.network, { actor: user, requestId });
    return { ok: true };
  },
);
