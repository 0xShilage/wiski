/** What the panel reads from outside (2026-12-24): headlines, searches, most read, Netflix. */
import type { CaseKind, PlaceId } from '@/lib/social/options';

export type SourceState = { id: string; ok: boolean; /** ISO */ at: string };

export type Headline = {
  title: string;
  url: string;
  source: string;
  place: PlaceId;
  /** null = not a murder, a disappearance or a mystery by its words */
  kind: CaseKind | null;
  /** the words say a child or a teenager is involved */
  minor: boolean;
  /** ISO */
  at: string;
  /** the first lines, plain text */
  text: string;
};
export type CasesFeed = { items: Headline[]; sources: SourceState[] };

export type TrendsFeed = {
  items: { title: string; traffic: string; at: string; news: { title: string; url: string }[] }[];
};

export type WikiFeed = {
  /** the day counted, YYYY-MM-DD */
  day: string;
  items: {
    title: string;
    url: string;
    views: number;
    rank: number;
    /** a film or a series, by Wikidata */
    media: 'filme' | 'serie' | null;
  }[];
};

export type NetflixRow = {
  rank: number;
  title: string;
  season: string | null;
  weeks: number;
  /** the place in the week before; null = out of the top 10 */
  before: number | null;
  /** only in the world list */
  views: number | null;
};
export type NetflixFeed = { week: string; films: NetflixRow[]; series: NetflixRow[] };

export type FeedMap = {
  cases: CasesFeed;
  'trends:BR': TrendsFeed;
  'trends:US': TrendsFeed;
  'wiki:pt': WikiFeed;
  'wiki:en': WikiFeed;
  'netflix:BR': NetflixFeed;
  'netflix:MUNDO': NetflixFeed;
};
export type FeedKey = keyof FeedMap;
export const FEED_KEYS = [
  'cases',
  'trends:BR',
  'trends:US',
  'wiki:pt',
  'wiki:en',
  'netflix:BR',
  'netflix:MUNDO',
] as const satisfies FeedKey[];

export type FeedView<K extends FeedKey> = {
  data: FeedMap[K] | null;
  /** ISO, when the data came */
  at: string | null;
  /** the last try failed (the data shown is from before) */
  failed: boolean;
};
