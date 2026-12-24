/** What the panel reads from outside (2026-12-24): RSS, which headlines are cases, Netflix's file. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { classify } from '@/lib/feeds/classify';
import { NEWS_SOURCES } from '@/lib/feeds/sources';
import { netflixLists, parseTrends, readCases, readNetflix } from '@/server/feeds/read';
import { openUrl } from '@/server/feeds/http';
import { readRss, words } from '@/server/feeds/rss';
import { resetEnvCache } from '@/server/env';
import { testEnv } from '../support/env';

Object.assign(process.env, testEnv());
resetEnvCache();
afterEach(() => vi.unstubAllGlobals());
const NOW = new Date('2026-12-24T12:00:00Z');

const rss = (items: string) =>
  `<?xml version="1.0"?><rss xmlns:dc="x"><channel><title>Feed</title>${items}</channel></rss>`;
const item = (title: string, link: string, extra = '') =>
  `<item><title>${title}</title><link>${link}</link><pubDate>Wed, 23 Dec 2026 20:26:00 -0300</pubDate>${extra}</item>`;

describe('RSS', () => {
  it('titles, dates and the first lines, as plain text', () => {
    const [a] = readRss(
      rss(
        item(
          '<![CDATA[Mulher &amp; marido: “caso”]]>',
          'https://x.com/a?b=1&amp;c=2',
          '<description><![CDATA[<p>Pol&iacute;cia <b>investiga</b></p><script>alert(1)</script>]]></description>',
        ),
      ),
      NOW,
    );
    expect(a).toMatchObject({ title: 'Mulher & marido: “caso”', url: 'https://x.com/a?b=1&c=2' });
    expect(a!.at.toISOString()).toBe('2026-12-23T23:26:00.000Z');
    expect(a!.text).toContain('investiga');
    expect(a!.text).not.toContain('alert');
    expect(a!.text).not.toContain('<');
  });

  it('drops an item without a safe address, and survives a broken file', () => {
    const bad = ['data:text/html,x', 'http://x.com', 'https://a:b@x.com', ''];
    expect(readRss(rss(bad.map((u) => item('Título', u)).join('')), NOW)).toEqual([]);
    expect(readRss('<item><title>sem fim', NOW)).toEqual([]);
    expect(readRss('nada', NOW)).toEqual([]);
  });

  it('a long text is cut at a word', () => {
    expect(words('uma frase comprida demais', 12)).toBe('uma frase…');
    // a sloppy closing tag doesn't let a script's text through
    expect(words('<p>Antes</p><script>x()</script\n foo><b>Depois</b>', 80)).toBe('Antes Depois');
  });
});

describe('which headlines are cases', () => {
  it.each([
    ['Homem é preso suspeito de matar a mulher em Goiás', 'homicidio'],
    ['Corpo de jovem é encontrado em mata no interior de SP', 'homicidio'],
    ['Feminicídio: polícia prende ex-marido', 'homicidio'],
    ['Família procura adolescente desaparecida há três dias', 'desaparecimento'],
    ['Turista sumiu durante trilha no Rio', 'desaparecimento'],
    ['Caso sem solução há 20 anos tem nova pista', 'misterio'],
    ['Man charged with murder after wife found dead', 'homicidio'],
    ['Search continues for hiker who vanished in Utah', 'desaparecimento'],
    ['DNA leads to arrest in 1985 cold case', 'misterio'],
  ])('%s → %s', (title, kind) => expect(classify(title).kind).toBe(kind));

  it.each([
    'Fachin: ameaças a membros do STF afrontam independência do Judiciário',
    'Ataque aéreo deixa mortos em Gaza',
    'Novela: quem matou Odete Roitman?',
    'Preço da gasolina cai pela segunda semana',
    'Trailer de série sobre assassinato é divulgado',
  ])('not a case: %s', (title) => expect(classify(title).kind).toBeNull());

  it('says when a minor is involved, and takes the words the person follows', () => {
    expect(classify('Menina de 9 anos desaparece em BH').minor).toBe(true);
    expect(classify('Missing 14-year-old found').minor).toBe(true);
    expect(classify('Mulher de 35 anos desaparece').minor).toBe(false);
    expect(classify('Seita é investigada no Paraná').kind).toBeNull();
    expect(classify('Seita é investigada no Paraná', '', ['seita']).kind).toBe('misterio');
  });
});

describe('reading the sources', () => {
  const answer = (feeds: (url: URL) => Response) =>
    vi.stubGlobal('fetch', (input: URL | string) => Promise.resolve(feeds(new URL(String(input)))));

  it('one that fails does not stop the others; old ones stay 30 days; no repeats', async () => {
    answer((u) =>
      u.hostname === 'agenciabrasil.ebc.com.br'
        ? new Response(
            rss(
              item('Homem é condenado por assassinato', 'https://agenciabrasil.ebc.com.br/1') +
                item('Previsão do tempo', 'https://agenciabrasil.ebc.com.br/2'),
            ),
          )
        : u.hostname === 'api.fbi.gov'
          ? Response.json({
              items: [
                {
                  title: 'JANE EXAMPLE',
                  url: 'https://www.fbi.gov/wanted/kidnap/jane-example',
                  description: 'June 1, 2001\r\nCity, State',
                  publication: '2010-05-10T00:00:00',
                },
              ],
            })
          : new Response('no', { status: 503 }),
    );
    const old = (days: number, url: string) => ({
      title: `Caso ${days}`,
      url,
      source: 'agencia',
      place: 'brasil' as const,
      kind: 'homicidio' as const,
      minor: false,
      at: new Date(NOW.getTime() - days * 86_400_000).toISOString(),
      text: '',
    });
    const r = await readCases(
      { sources: [], items: [old(10, 'https://x.com/10'), old(40, 'https://x.com/40')] },
      new Set(['cbs']),
      [],
      NOW,
    );
    expect(r.items.map((i) => i.title)).toEqual([
      'Homem é condenado por assassinato',
      'Caso 10',
      'Jane Example',
    ]);
    expect(r.items.at(-1)).toMatchObject({ place: 'mundo', kind: 'desaparecimento' });
    const state = Object.fromEntries(r.sources.map((s) => [s.id, s.ok]));
    expect(state).toMatchObject({ agencia: true, fbi: true, g1: false });
    expect(state).not.toHaveProperty('cbs');
  });

  it('nothing answered: an error, so the last list stays', async () => {
    answer(() => new Response('no', { status: 500 }));
    await expect(readCases(null, new Set(), [], NOW)).rejects.toThrow();
  });

  it('follows a redirect only inside the same site', async () => {
    answer((u) =>
      u.hostname === 'metropoles.com'
        ? Response.redirect('https://www.metropoles.com/feed', 301)
        : u.hostname === 'evil.com'
          ? new Response('evil')
          : u.pathname === '/out'
            ? Response.redirect('https://evil.com/', 302)
            : new Response('ok'),
    );
    expect(await (await openUrl('https://metropoles.com/feed')).text()).toBe('ok');
    await expect(openUrl('https://www.metropoles.com/out')).rejects.toThrow('another site');
  });

  it('every source has a name, a place and https addresses', () => {
    expect(new Set(NEWS_SOURCES.map((s) => s.id)).size).toBe(NEWS_SOURCES.length);
    for (const s of NEWS_SOURCES)
      for (const f of s.feeds) expect(new URL(f).protocol).toBe('https:');
    // half and half: Brazil and the world
    const br = NEWS_SOURCES.filter((s) => s.place === 'brasil').length;
    expect(Math.abs(br - (NEWS_SOURCES.length - br))).toBeLessThanOrEqual(1);
  });
});

describe('Google Trends', () => {
  it('searches with their news', () => {
    const r = parseTrends(
      rss(
        `<item><title>tom hanks</title><ht:approx_traffic>500+</ht:approx_traffic><pubDate>Mon, 26 Oct 2026 10:30:00 -0700</pubDate>
         <ht:news_item><ht:news_item_title>Novo filme</ht:news_item_title><ht:news_item_url>https://g1.globo.com/x</ht:news_item_url></ht:news_item></item>`,
      ),
      NOW,
    );
    expect(r.items).toEqual([
      {
        title: 'tom hanks',
        traffic: '500+',
        at: '2026-10-26T17:30:00.000Z',
        news: [{ title: 'Novo filme', url: 'https://g1.globo.com/x' }],
      },
    ]);
    expect(() => parseTrends(rss(''))).toThrow();
  });
});

describe('Netflix Top 10', () => {
  const HEAD =
    'country_name\tcountry_iso2\tweek\tcategory\tweekly_rank\tshow_title\tseason_title\tcumulative_weeks_in_top_10';
  const line = (iso: string, week: string, cat: string, rank: number, title: string, weeks = 1) =>
    `X\t${iso}\t${week}\t${cat}\t${rank}\t${title}\tN/A\t${weeks}`;

  it('reads only Brazil’s two newest weeks, and stops there', async () => {
    let sent = 0;
    const lines = [
      HEAD,
      line('AR', '2026-12-20', 'Films', 1, 'Outro país'),
      line('BR', '2026-12-20', 'Films', 1, 'Rio 2', 3),
      line('BR', '2026-12-20', 'Films', 2, 'Novo filme'),
      line('BR', '2026-12-20', 'TV', 1, 'Rauls', 2),
      line('BR', '2026-12-13', 'Films', 1, 'Outro'),
      line('BR', '2026-12-13', 'Films', 2, 'Rio 2', 2),
      line('BR', '2026-12-06', 'Films', 1, 'Antigo'),
      ...Array.from({ length: 5000 }, () => line('CL', '2026-12-20', 'Films', 1, 'Chile')),
    ];
    const body = new ReadableStream({
      pull(c) {
        const l = lines[sent++];
        if (l === undefined) c.close();
        else c.enqueue(new TextEncoder().encode(`${l}\n`));
      },
    });
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(body)));
    const r = await readNetflix('BR');
    expect(r.week).toBe('2026-12-20');
    expect(r.films).toEqual([
      { rank: 1, title: 'Rio 2', season: null, weeks: 3, before: 2, views: null },
      { rank: 2, title: 'Novo filme', season: null, weeks: 1, before: null, views: null },
    ]);
    expect(r.series).toMatchObject([{ rank: 1, title: 'Rauls', before: null }]);
    expect(sent).toBeLessThan(20);
  });

  it('the world: English and other languages together, by views', () => {
    const row = (category: string, rank: number, title: string, views: number) => ({
      week: '2026-12-20',
      category,
      rank,
      title,
      season: '',
      weeks: 1,
      views,
    });
    const r = netflixLists([
      row('Films (English)', 1, 'A', 24),
      row('Films (English)', 2, 'B', 5),
      row('Films (Non-English)', 1, 'C', 22),
      row('TV (English)', 1, 'D', 7),
    ]);
    expect(r.films.map((x) => `${x.rank} ${x.title}`)).toEqual(['1 A', '2 C', '3 B']);
    expect(r.series).toHaveLength(1);
  });
});
