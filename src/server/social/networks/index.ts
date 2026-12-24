import 'server-only';
import { NETWORKS, type NetworkId } from '@/lib/social/options';
import { instagram } from './instagram';
import { tiktok } from './tiktok';
import { twitch } from './twitch';
import type { Network } from './types';
import { youtube } from './youtube';

export const networks: Record<NetworkId, Network> = { instagram, tiktok, youtube, twitch };
export const isNetwork = (v: string): v is NetworkId => NETWORKS.some((n) => n.id === v);
