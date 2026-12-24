import type { ItemFormat, NetworkId } from '@/lib/social/options';

/** What is kept (encrypted) of a permission. */
export type Tokens = {
  access: string;
  /** when `access` ends (ms) */
  until: number;
  /** left out where the access token renews itself (Instagram) */
  refresh?: string | undefined;
  /** when only a person can renew it (ms) */
  renewBy?: number | undefined;
};

export type Item = {
  id: string;
  /** the caption or the title, as published */
  text: string;
  url: string;
  format: ItemFormat;
  publishedAt: Date;
  /** left out = not read this time: the last number stays */
  views?: number | null;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
};

export type Reading = {
  account: { id: string; handle: string; url: string };
  followers: number | null;
  /**
   * The account's views by day. Left out where the network has no such number: then the views the
   * posts gained since the last reading count for today (TikTok), or nothing does (Twitch).
   */
  views?: { day: string; views: number }[];
  /** followers on days gone by, where the network tells (YouTube) */
  past?: { day: string; followers: number }[];
  /** the newest posts, up to a limit of the network's own file */
  items: Item[];
};

export type ReadWith = {
  tokens: Tokens;
  now: Date;
  /** today in São Paulo */
  today: string;
  /** the last reading that worked; null = never */
  since: Date | null;
  /** a post whose numbers are fresh enough to skip an extra call */
  fresh: (id: string, publishedAt: Date) => boolean;
};

export type Network = {
  id: NetworkId;
  configured: () => boolean;
  /** views gained by the posts count as the account's views of the day */
  countsGains?: boolean;
  /** a person gives permission on the network's page; null = the app's own key is enough */
  login: {
    page: (args: { state: string; challenge: string; redirectUri: string }) => URL;
    /** null when a permission was left unticked */
    exchange: (args: {
      code: string;
      verifier: string;
      redirectUri: string;
      now: Date;
    }) => Promise<Tokens | null>;
    revoke: (tokens: Tokens) => Promise<void>;
  } | null;
  /** a token good for the next minutes: the same one, or a new one to keep */
  renew: (tokens: Tokens | null, now: Date) => Promise<Tokens>;
  /** whose account the permission is */
  who: (tokens: Tokens) => Promise<Reading['account']>;
  read: (w: ReadWith) => Promise<Reading>;
};
