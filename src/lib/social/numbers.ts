/** What the networks told us (2026-12-24, docs/phase-6 §93), as the pages get it. No Zod here. */
import type { ItemFormat, NetworkId } from './options';

/** One day of one network. */
export type SocialDayView = {
  network: NetworkId;
  day: string;
  followers: number | null;
  /** views the account had that day (Twitch has none) */
  views: number | null;
  /** Twitch: people watching, summed over the looks of that day's live */
  viewerSum: number;
  viewerSamples: number;
  viewerPeak: number | null;
};

/** A post as it is on the network. */
export type SocialItemView = {
  network: NetworkId;
  id: string;
  title: string;
  url: string;
  format: ItemFormat;
  day: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  /** the panel's post it came from, and whether that one had a hook */
  postId: string | null;
  hook: boolean;
};

export type AccountState =
  /** the server has no app of this network yet */
  | 'sem-app'
  | 'desligada'
  /** connected a moment ago: the first numbers are on their way */
  | 'lendo'
  | 'ligada'
  /** did not answer the last time; it tries again by itself */
  | 'falha'
  /** the network refuses the reading: a permission, or a kind of account */
  | 'recusada'
  /** the permission ended: a person must connect again */
  | 'renovar';

export type SocialAccountView = {
  network: NetworkId;
  state: AccountState;
  handle: string | null;
  url: string | null;
  /** when the numbers were last read (ISO) */
  at: string | null;
  /** the permission ends on this day (TikTok), when it is near */
  renewBy: string | null;
};

export type SocialNumbers = {
  accounts: SocialAccountView[];
  days: SocialDayView[];
  items: SocialItemView[];
};

/** Why connecting failed, in the page's address (?conectar=…). */
export const CONNECT_SAYS: Record<string, { ok: boolean; text: string }> = {
  ligado: { ok: true, text: 'Conectado. Os primeiros números chegam em um minuto.' },
  cancelado: { ok: false, text: 'Você cancelou, nada mudou.' },
  expirado: { ok: false, text: 'A permissão demorou demais. Tente de novo.' },
  incompleto: { ok: false, text: 'Faltou uma permissão. Conecte de novo e deixe todas marcadas.' },
  falha: { ok: false, text: 'A rede não respondeu agora. Tente de novo em instantes.' },
};
