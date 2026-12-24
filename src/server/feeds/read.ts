import 'server-only';
import { z } from 'zod';
import { classify } from '@/lib/feeds/classify';
import { NEWS_SOURCES, type NewsSource } from '@/lib/feeds/sources';
import type {
  CasesFeed,
  Headline,
  NetflixFeed,
  NetflixRow,
  SourceState,
  TrendsFeed,
  WikiFeed,
} from '@/lib/feeds/types';
import { addDays, today } from '@/lib/panel/days';
import { KIND_CLASSES } from '../wikidata/parse';
import { eachLine, readText } from './http';
import { blocks, inside, readRss, webUrl, words } from './rss';

const DAY = 86_400_000;

// ── cases ──

const fbi = z.object({
  items: z.array(
    z.object({
      title: z.string(),
      url: z.string(),
      description: z.string().nullish(),
      details: z.string().nullish(),
      caution: z.string().nullish(),
      publication: z.string().nullish(),
    }),
  ),
});

async function fromSource(s: NewsSource, extra: string[], now: Date): Promise<Headline[]> {
  const lists = await Promise.all(
    s.feeds.map(async (feed) => {
      if (s.id === 'fbi') {
        return fbi.parse(JSON.parse(await readText(feed))).items.flatMap((i) => {
          const url = webUrl(i.url);
          const t = Date.parse(i.publication ?? '');
          const title = words(i.title, 160)
            .toLowerCase()
            .replace(/(^|[\s'’(-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
          const at = Number.isFinite(t) ? new Date(t) : now;
          const text = words(
            [i.description, i.caution ?? i.details].filter(Boolean).join('. '),
            300,
          );
          return url ? [{ title, url, at, text }] : [];
        });
      }
      return readRss(await readText(feed), now);
    }),
  );
  return lists.flat().flatMap((i) => {
    const c = classify(i.title, i.text, extra);
    const kind = s.all ? (c.kind ?? 'desaparecimento') : c.kind;
    // only cases are kept: the rest of the news is not this panel's business
    if (!kind) return [];
    const at = i.at.toISOString();
    return [{ ...i, at, source: s.id, place: s.place, kind, minor: c.minor }];
  });
}

/** Today's headlines joined to the ones kept: 30 days, the newest first, at most 150 a side. */
export async function readCases(
  before: CasesFeed | null,
  off: ReadonlySet<string>,
  extra: string[],
  now = new Date(),
): Promise<CasesFeed> {
  const on = NEWS_SOURCES.filter((s) => !off.has(s.id));
  const results = await Promise.allSettled(on.map((s) => fromSource(s, extra, now)));
  const sources: SourceState[] = on.map((s, i) => ({
    id: s.id,
    ok: results[i]!.status === 'fulfilled',
    at: now.toISOString(),
  }));
  if (on.length && !sources.some((s) => s.ok)) throw new Error('no source answered');
  const by = new Map<string, Headline>();
  const ids = new Set(on.map((s) => s.id));
  for (const h of before?.items ?? []) if (ids.has(h.source)) by.set(h.url, h);
  for (const r of results) if (r.status === 'fulfilled') for (const h of r.value) by.set(h.url, h);
  const seen = new Set<string>();
  const fresh = [...by.values()]
    // the FBI's list is of open cases: its date is when the page was made
    .filter((h) => h.source === 'fbi' || now.getTime() - Date.parse(h.at) < 30 * DAY)
    .sort((a, b) => b.at.localeCompare(a.at))
    .filter((h) => {
      const k = `${h.place}|${h.title.toLowerCase()}`;
      return !seen.has(k) && !!seen.add(k);
    });
  return {
    sources,
    items: (['brasil', 'mundo'] as const).flatMap((p) =>
      fresh.filter((h) => h.place === p).slice(0, 150),
    ),
  };
}

// ── Google Trends ──

export function parseTrends(xml: string, now = new Date()): TrendsFeed {
  const items = blocks(xml, 'item', 30).flatMap((item) => {
    const title = words(inside(item, 'title'), 100);
    if (!title) return [];
    const t = Date.parse(inside(item, 'pubDate') ?? '');
    return [
      {
        title,
        traffic: words(inside(item, 'ht:approx_traffic'), 12),
        at: (Number.isFinite(t) ? new Date(t) : now).toISOString(),
        news: blocks(item, 'ht:news_item', 3).flatMap((n) => {
          const url = webUrl(inside(n, 'ht:news_item_url'));
          const name = words(inside(n, 'ht:news_item_title'), 160);
          return url && name ? [{ title: name, url }] : [];
        }),
      },
    ];
  });
  if (!items.length) throw new Error('empty list');
  return { items };
}
export const readTrends = async (geo: 'BR' | 'US') =>
  parseTrends(await readText(`https://trends.google.com/trending/rss?geo=${geo}`));

// ── Wikipedia ──

const top = z.object({
  items: z
    .array(
      z.object({
        articles: z.array(z.object({ article: z.string(), views: z.int(), rank: z.int() })),
      }),
    )
    .min(1),
});
const entities = z.object({
  entities: z.record(
    z.string(),
    z.object({
      claims: z
        .record(
          z.string(),
          z.array(
            z.object({
              mainsnak: z
                .object({ datavalue: z.object({ value: z.unknown() }).optional() })
                .optional(),
            }),
          ),
        )
        .optional(),
      sitelinks: z.record(z.string(), z.object({ title: z.string() })).optional(),
    }),
  ),
});
const FILMS = new Set(KIND_CLASSES.MOVIE);
const SERIES = new Set([
  ...KIND_CLASSES.SERIES,
  ...KIND_CLASSES.ANIME,
  'Q15416', // television programme
  'Q3464665', // a season of a series
  'Q23739', // soap opera
]);

/** Pages that are not about anything: the front page, searches, other namespaces. */
const PLUMBING =
  /^(?:main_page|p[aá]gina_principal|-|index\.html|wikip[eé]dia)$|^(?:special|especial|file|ficheiro|imagem|wikip[eé]dia|portal|talk|discussão|categor(?:y|ia)|ajuda|help|user|usuário|template|predefinição|anexo|módulo|draft):/i;

/** The most read of yesterday (or the day before, while yesterday isn't counted yet). */
export async function readWiki(lang: 'pt' | 'en', now = new Date()): Promise<WikiFeed> {
  let articles: { article: string; views: number; rank: number }[] = [];
  let day = '';
  for (const back of [1, 2]) {
    day = addDays(today(now), -back);
    const path = `${lang}.wikipedia/all-access/${day.replaceAll('-', '/')}`;
    try {
      const raw = await readText(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/${path}`);
      articles = top.parse(JSON.parse(raw)).items[0]!.articles;
      break;
    } catch (err) {
      if (back === 2) throw err;
    }
  }
  const list = articles.filter((a) => !PLUMBING.test(a.article)).slice(0, 150);
  const media = new Map<string, 'filme' | 'serie'>();
  for (let i = 0; i < list.length; i += 50) {
    const url = new URL('https://www.wikidata.org/w/api.php');
    url.search = new URLSearchParams({
      action: 'wbgetentities',
      format: 'json',
      sites: `${lang}wiki`,
      titles: list
        .slice(i, i + 50)
        .map((a) => a.article.replaceAll('_', ' '))
        .join('|'),
      props: 'claims|sitelinks',
      sitefilter: `${lang}wiki`,
    }).toString();
    const found = entities.parse(JSON.parse(await readText(url.href, 30_000_000))).entities;
    for (const e of Object.values(found)) {
      const title = e.sitelinks?.[`${lang}wiki`]?.title;
      const types = (e.claims?.P31 ?? []).map(
        (c) => (c.mainsnak?.datavalue?.value as { id?: string } | undefined)?.id ?? '',
      );
      if (!title) continue;
      if (types.some((t) => FILMS.has(t))) media.set(title, 'filme');
      else if (types.some((t) => SERIES.has(t))) media.set(title, 'serie');
    }
  }
  return {
    day,
    items: list.map((a, i) => {
      const title = a.article.replaceAll('_', ' ');
      return {
        title: words(title, 160),
        url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(a.article)}`,
        views: a.views,
        rank: i + 1,
        media: media.get(title) ?? null,
      };
    }),
  };
}

// ── Netflix Top 10 ──

type Raw = {
  week: string;
  category: string;
  rank: number;
  title: string;
  season: string;
  weeks: number;
  views: number | null;
};

/** Rows of the two newest weeks → films and series with where each was the week before. */
export function netflixLists(rows: Raw[]): NetflixFeed {
  const week = rows.reduce((w, r) => (r.week > w ? r.week : w), '');
  if (!week) throw new Error('empty list');
  const last = addDays(week, -7);
  const list = (tv: boolean, w: string) => {
    const of = rows.filter((r) => r.week === w && /^TV/i.test(r.category) === tv);
    // the world list comes split by language: one ranking, by views
    const split = new Set(of.map((r) => r.category)).size > 1;
    return of
      .sort((a, b) => (split ? (b.views ?? 0) - (a.views ?? 0) : a.rank - b.rank))
      .slice(0, 10);
  };
  const key = (r: Raw) => `${r.title}|${r.season}`;
  const make = (tv: boolean): NetflixRow[] => {
    const before = list(tv, last).map(key);
    return list(tv, week).map((r, i) => {
      const was = before.indexOf(key(r));
      return {
        rank: i + 1,
        title: words(r.title, 160),
        season: r.season && r.season !== 'N/A' ? words(r.season, 160) : null,
        weeks: r.weeks,
        before: was < 0 ? null : was + 1,
        views: r.views,
      };
    });
  };
  return { week, films: make(false), series: make(true) };
}

/**
 * Netflix publishes every week since 2021 in one file, newest first (the countries' one is sorted
 * by country). Reading stops as soon as the two newest weeks are in.
 */
export async function readNetflix(where: 'BR' | 'MUNDO'): Promise<NetflixFeed> {
  const file = where === 'BR' ? 'all-weeks-countries' : 'all-weeks-global';
  let col: Record<string, number> | null = null;
  const rows: Raw[] = [];
  const weeks = new Set<string>();
  await eachLine(
    `https://www.netflix.com/tudum/top10/data/${file}.tsv`,
    (text) => {
      const c = text.split('\t');
      if (!col) {
        col = Object.fromEntries(c.map((name, i) => [name.trim(), i]));
        if (!('week' in col && 'weekly_rank' in col && 'show_title' in col)) {
          throw new Error('another shape of file');
        }
        return true;
      }
      const at = (name: string) => c[col![name] ?? -1]?.trim() ?? '';
      if (where === 'BR' && at('country_iso2') !== 'BR') return rows.length === 0;
      const week = at('week');
      if (!/^\d{4}-\d\d-\d\d$/.test(week)) return true;
      if (!weeks.has(week)) {
        if (weeks.size === 2) return false;
        weeks.add(week);
      }
      rows.push({
        week,
        category: at('category'),
        rank: Number(at('weekly_rank')) || 99,
        title: at('show_title'),
        season: at('season_title'),
        weeks: Number(at('cumulative_weeks_in_top_10')) || 1,
        views: Number(at('weekly_views')) || null,
      });
      return true;
    },
    80_000_000,
  );
  return netflixLists(rows);
}
