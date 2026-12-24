/** "Redes sociais" (2026-12-24): the sums behind the pages, and what each record accepts. */
import { describe, expect, it } from 'vitest';
import { byWeekday, late, networkNow, nextStage, rhythm, short, totals } from '@/lib/social/logic';
import { SOCIAL_SCHEMAS, type SocialRecord } from '@/lib/social/schema';

const NOW = '2026-12-24'; // a Thursday
let n = 0;
const metric = (network: string, day: string, followers: number): SocialRecord<'metric'> => ({
  id: String(n++),
  version: 1,
  data: SOCIAL_SCHEMAS.metric.parse({ network, day, followers }),
});
const post = (data: object): SocialRecord<'post'> => ({
  id: String(n++),
  version: 1,
  data: SOCIAL_SCHEMAS.post.parse({ title: 'Post', ...data }),
});

describe('numbers typed by hand', () => {
  const list = [
    metric('tiktok', '2026-11-20', 900),
    metric('tiktok', '2026-12-17', 1_000),
    metric('tiktok', '2026-12-24', 1_250),
    metric('youtube', '2026-12-24', 300),
  ];
  it('the last one, and what came in since the one before the period', () => {
    expect(networkNow(list, 'tiktok', NOW, 7)).toMatchObject({ followers: 1_250, gained: 250 });
    expect(networkNow(list, 'tiktok', NOW, 28)).toMatchObject({ gained: 350 });
    // one number only: nothing to compare with, not a zero
    expect(networkNow(list, 'youtube', NOW, 7).gained).toBeNull();
    expect(networkNow(list, 'twitch', NOW, 7).followers).toBeNull();
    expect(totals(list, NOW, 7)).toMatchObject({ followers: 1_550, gained: 250 });
    expect(totals([], NOW, 7)).toMatchObject({ followers: null, gained: null });
  });
  it('typed twice on a day: the last one counts', () => {
    expect(networkNow([...list, metric('youtube', NOW, 310)], 'youtube', NOW, 7).followers).toBe(
      310,
    );
  });
});

describe('posts', () => {
  it('average views by weekday, only of what is published and counted', () => {
    const d = byWeekday([
      post({ stage: 'publicado', day: '2026-12-24', views: 100 }),
      post({ stage: 'publicado', day: '2026-12-17', views: 300 }),
      post({ stage: 'publicado', day: '2026-12-17' }),
      post({ stage: 'gravar', day: '2026-12-24', views: 9_999 }),
    ]);
    expect(d[4]).toEqual({ posts: 2, views: 200 });
    expect(d[1]).toEqual({ posts: 0, views: null });
  });
  it('four weeks of rhythm, Monday first, up to this week', () => {
    const r = rhythm([post({ stage: 'publicado', day: '2026-12-23' })], NOW);
    expect(r).toHaveLength(28);
    expect([r[0]!.day, r[27]!.day]).toEqual(['2026-11-30', '2026-12-27']);
    expect(r.reduce((s, x) => s + x.posts, 0)).toBe(1);
    expect(r.at(-1)!.future).toBe(true);
  });
  it('what is close to its day and not ready', () => {
    const soon = post({ stage: 'editar', day: '2026-12-26' });
    const past = post({ stage: 'gravar', day: '2026-12-20' });
    expect(
      late(
        [
          soon,
          past,
          post({ stage: 'agendado', day: '2026-12-25' }),
          post({ stage: 'gravar', day: '2027-01-20' }),
          post({ stage: 'gravar' }),
        ],
        NOW,
      ),
    ).toEqual([past, soon]);
  });
  it('the stages end at published; big numbers read short', () => {
    expect(nextStage('ideia')).toBe('gravar');
    expect(nextStage('publicado')).toBeNull();
    expect([short(999), short(9_840), short(12_400), short(1_240_000), short(999_900)]).toEqual([
      '999',
      '9.840',
      '12 mil',
      '1,2 mi',
      '1 mi',
    ]);
  });
});

describe('what a record accepts', () => {
  it('a hashtag loses its #, and is one word', () => {
    expect(SOCIAL_SCHEMAS.hashtag.parse({ title: '#FilmeDaSemana' }).title).toBe('FilmeDaSemana');
    expect(SOCIAL_SCHEMAS.hashtag.safeParse({ title: 'duas palavras' }).success).toBe(false);
  });
  it('only https addresses, only known networks and checks', () => {
    const bad = [
      ['account', { network: 'orkut', handle: 'x', url: 'https://x.com' }],
      ['account', { network: 'tiktok', handle: 'x', url: 'http://x.com' }],
      ['post', { title: 'x', url: 'data:text/html,x' }],
      ['case', { title: 'x', place: 'brasil', kind: 'misterio', checks: ['outra'] }],
      ['post', { title: 'x', editedBy: 'eu' }],
    ] as const;
    for (const [kind, data] of bad)
      expect(SOCIAL_SCHEMAS[kind].safeParse(data).success).toBe(false);
  });
});
