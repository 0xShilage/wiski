/** "Redes sociais" (2026-12-24): the sums behind the pages, and what each record accepts. */
import { describe, expect, it } from 'vitest';
import {
  byWeekday,
  isPostCopy,
  late,
  networkNow,
  nextStage,
  outPosts,
  rhythm,
  short,
  totals,
} from '@/lib/social/logic';
import { findPost, sameText } from '@/lib/social/match';
import type { SocialDayView, SocialItemView } from '@/lib/social/numbers';
import type { NetworkId } from '@/lib/social/options';
import { SOCIAL_KINDS, SOCIAL_SCHEMAS, type SocialRecord } from '@/lib/social/schema';

const NOW = '2026-12-24'; // a Thursday
let n = 0;
const dayRow = (
  network: NetworkId,
  day: string,
  rest: Partial<SocialDayView> = {},
): SocialDayView => ({
  network,
  day,
  followers: null,
  views: null,
  viewerSum: 0,
  viewerSamples: 0,
  viewerPeak: null,
  ...rest,
});
const itemRow = (rest: Partial<SocialItemView>): SocialItemView => ({
  network: 'tiktok',
  id: String(n++),
  title: `Vídeo ${n}`,
  url: 'https://www.tiktok.com/@x/video/1',
  format: 'curto',
  day: NOW,
  views: null,
  likes: null,
  comments: null,
  shares: null,
  postId: null,
  hook: false,
  ...rest,
});
const post = (data: object): SocialRecord<'post'> => ({
  id: String(n++),
  version: 1,
  data: SOCIAL_SCHEMAS.post.parse({ title: 'Post', ...data }),
});

describe('the networks’ numbers', () => {
  const list = [
    dayRow('tiktok', '2026-11-20', { followers: 900 }),
    dayRow('tiktok', '2026-12-17', { followers: 1_000, views: 5 }),
    dayRow('tiktok', '2026-12-18', { views: 10 }),
    dayRow('tiktok', '2026-12-24', { followers: 1_250, views: 30 }),
    dayRow('youtube', '2026-12-24', { followers: 300 }),
    dayRow('youtube', '2026-12-21', { views: 7 }),
    dayRow('youtube', '2026-12-15', { views: 2 }),
    dayRow('youtube', '2026-12-14', { views: 1_000 }),
  ];
  it('the last one, and what came in since the one before the period', () => {
    expect(networkNow(list, 'tiktok', NOW, 7)).toMatchObject({ followers: 1_250, gained: 250 });
    expect(networkNow(list, 'tiktok', NOW, 28)).toMatchObject({ gained: 350 });
    // one number only: nothing to compare with, not a zero
    expect(networkNow(list, 'youtube', NOW, 7).gained).toBeNull();
    expect(networkNow(list, 'twitch', NOW, 7)).toMatchObject({ followers: null, viewers: null });
    expect(totals(list, NOW, 7)).toMatchObject({ followers: 1_550, gained: 250, week: 49 });
    expect(totals([], NOW, 7)).toMatchObject({ followers: null, gained: null, week: null });
  });
  it('a week of views ends on the last day the network told, and an old one is no week', () => {
    expect(networkNow(list, 'tiktok', NOW, 7).week).toBe(40);
    expect(networkNow(list, 'youtube', NOW, 7).week).toBe(9);
    expect(networkNow(list, 'youtube', '2027-01-20', 7).week).toBeNull();
  });
  it('people watching: every look counts the same, whatever the day', () => {
    const lives = [
      dayRow('twitch', '2026-12-20', { viewerSum: 300, viewerSamples: 3, viewerPeak: 140 }),
      dayRow('twitch', '2026-12-23', { viewerSum: 20, viewerSamples: 1, viewerPeak: 20 }),
      dayRow('twitch', '2026-10-01', { viewerSum: 9_000, viewerSamples: 1, viewerPeak: 9_000 }),
    ];
    expect(networkNow(lives, 'twitch', NOW, 7)).toMatchObject({ viewers: 80, peak: 140 });
  });
});

describe('posts', () => {
  it('the same video on two networks is one post, with the views of both', () => {
    const planned = post({ stage: 'publicado', day: '2026-12-20', title: 'Só no papel' });
    const linked = post({ stage: 'publicado', day: '2026-12-24' });
    const out = outPosts(
      [
        itemRow({ title: 'O caso da mala azul', views: 100 }),
        itemRow({ title: 'O caso da mala azul 💙 #misterio', views: 50, network: 'instagram' }),
        itemRow({ title: 'Outro', views: null, postId: linked.id, day: '2026-12-23' }),
        itemRow({ title: 'Live de ontem', format: 'live', network: 'twitch', views: 900 }),
      ],
      [planned, linked, post({ stage: 'gravar', day: NOW })],
    );
    expect(out.map((o) => [o.title, o.day, o.views])).toEqual([
      ['O caso da mala azul', '2026-12-24', 150],
      ['Outro', '2026-12-23', null],
      ['Só no papel', '2026-12-20', null],
    ]);
  });
  const up = (day: string, views: number | null = null) => ({ key: day, title: 'x', day, views });
  it('average views by weekday, only of what has views', () => {
    const d = byWeekday([up('2026-12-24', 100), up('2026-12-17', 300), up('2026-12-17')]);
    expect(d[4]).toEqual({ posts: 2, views: 200 });
    expect(d[1]).toEqual({ posts: 0, views: null });
  });
  it('four weeks of rhythm, Monday first, up to this week', () => {
    const r = rhythm([up('2026-12-23')], NOW);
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

describe('a post that went up', () => {
  const p = (title: string, caption = '', day: string | null = NOW) => ({ title, caption, day });
  it('is known by how its caption begins, whatever the accents, emoji and hashtags', () => {
    const c = 'A mala azul que ninguém reclamou 😱 #truecrime';
    expect(sameText(p('x', c), 'a mala azul que ninguem reclamou!! #fy Parte 1')).toBe(true);
    expect(sameText(p('x', c), 'A mala verde que ninguém reclamou')).toBe(false);
    // too short to be sure
    expect(sameText(p('Parte 2', 'Parte 2'), 'Parte 2 do caso de ontem')).toBe(false);
    expect(sameText(p('O caso da mala azul'), 'O caso da mala azul: o que sabemos')).toBe(true);
    expect(sameText(p('O caso da mala'), 'O caso da malandragem carioca')).toBe(false);
  });
  it('the one planned closest to that day, and never one planned for another month', () => {
    const near = p('O caso da mala azul', '', '2026-12-23');
    const far = p('O caso da mala azul', '', '2026-12-15');
    expect(findPost([far, near], 'O caso da mala azul', NOW)).toBe(near);
    expect(findPost([p('O caso da mala azul', '', '2026-11-01')], 'O caso da mala azul', NOW)).toBe(
      null,
    );
  });
});

describe('what a record accepts', () => {
  it('no number of a network is typed: there is no such kind, nor field', () => {
    expect(SOCIAL_KINDS).not.toContain('metric');
    for (const field of ['views', 'likes', 'comments']) {
      expect(SOCIAL_SCHEMAS.post.safeParse({ title: 'x', [field]: 10 }).success).toBe(false);
    }
  });
  it('a hashtag loses its #, and is one word', () => {
    expect(SOCIAL_SCHEMAS.hashtag.parse({ title: '#FilmeDaSemana' }).title).toBe('FilmeDaSemana');
    expect(SOCIAL_SCHEMAS.hashtag.safeParse({ title: 'duas palavras' }).success).toBe(false);
  });
  it('only https addresses, only known networks and checks', () => {
    const bad = [
      ['goal', { network: 'orkut', goal: 10 }],
      ['goal', { network: 'tiktok', goal: -1 }],
      ['post', { title: 'x', url: 'data:text/html,x' }],
      ['case', { title: 'x', place: 'brasil', kind: 'misterio', checks: ['outra'] }],
      ['post', { title: 'x', editedBy: 'eu' }],
    ] as const;
    for (const [kind, data] of bad)
      expect(SOCIAL_SCHEMAS[kind].safeParse(data).success).toBe(false);
  });
});

describe('the two calendars', () => {
  it('a post copied to Google is one thing, not two', () => {
    const posts = [post({ title: 'Reel', day: NOW })];
    expect(isPostCopy({ title: 'Post: Reel', day: NOW }, posts)).toBe(true);
    expect(isPostCopy({ title: 'Post: Reel', day: '2026-12-25' }, posts)).toBe(false);
    expect(isPostCopy({ title: 'Reel', day: NOW }, posts)).toBe(false);
  });
});
