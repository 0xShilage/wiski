'use client';

import { useState } from 'react';
import { IconClose } from '@/components/ui/icons';
import { QuickAdd } from '@/components/panel/bits';
import { ColorBar, Dot, Empty, NoticeLine, useColors } from '@/components/panel/Colors';
import { useNotice, usePrefs, useRecords } from '@/components/panel/records';
import type { FeedView } from '@/lib/feeds/types';
import type { PersonalPrefs } from '@/lib/personal/schema';
import { short } from '@/lib/social/logic';
import type { SocialData, SocialRecord } from '@/lib/social/schema';
import { FeedStamp, RefreshButton, useFeeds } from './feed-bits';

const SUGGESTED = [
  'filmes',
  'series',
  'cinema',
  'truecrimebrasil',
  'casoreal',
  'react',
  'dicadefilme',
];
/** Where each app shows a hashtag. */
const TAG_LINKS = [
  ['TikTok', (t: string) => `https://www.tiktok.com/tag/${t}`],
  ['Instagram', (t: string) => `https://www.instagram.com/explore/tags/${t}/`],
  ['YouTube', (t: string) => `https://www.youtube.com/hashtag/${t}`],
] as const;

export function Trending({
  prefs: initialPrefs,
  tags: initialTags,
  feeds: initial,
}: {
  prefs: PersonalPrefs;
  tags: SocialRecord<'hashtag'>[];
  feeds: {
    'trends:BR': FeedView<'trends:BR'>;
    'trends:US': FeedView<'trends:US'>;
    'wiki:pt': FeedView<'wiki:pt'>;
    'wiki:en': FeedView<'wiki:en'>;
  };
}) {
  const { page, setPage } = usePrefs(initialPrefs, 'em-alta');
  const { notice, say, fail } = useNotice();
  const { feeds, busy, refresh } = useFeeds(initial, fail);
  const tags = useRecords<SocialData<'hashtag'>>('social/hashtag', initialTags, fail);
  const ideas = useRecords<SocialData<'idea'>>('social/idea', [], fail);
  const [world, setWorld] = useState(false);
  const [media, setMedia] = useState(true);
  const colors = useColors(
    [
      {
        id: 'assunto',
        label: 'Assunto',
        values: [
          { id: 'filme', label: 'Filme', color: 'lavanda' },
          { id: 'serie', label: 'Série', color: 'azul' },
          { id: 'outro', label: 'Outro assunto', color: 'claro' },
        ],
      },
      {
        id: 'onde',
        label: 'Onde',
        values: [
          { id: 'busca', label: 'Google', color: 'ambar' },
          { id: 'leitura', label: 'Wikipédia', color: 'agua' },
        ],
      },
    ],
    page,
    setPage,
  );
  const trends = world ? feeds['trends:US'] : feeds['trends:BR'];
  const wiki = world ? feeds['wiki:en'] : feeds['wiki:pt'];
  const read = (wiki.data?.items ?? []).filter((i) => !media || i.media).slice(0, 25);
  const kept = new Set(ideas.list.map((i) => i.data.title));
  const keep = (title: string, note: string) =>
    void ideas.add({ title: title.slice(0, 160), note }).then((ok) => {
      if (ok) say('Guardado no Banco de ideias.');
    });
  const keepButton = (title: string, note: string) =>
    kept.has(title.slice(0, 160)) ? (
      <span className="wf-muted text-sm">Guardado</span>
    ) : (
      <button
        type="button"
        className="wf-btn wf-btn--ghost wf-btn--sm"
        disabled={ideas.busy}
        onClick={() => keep(title, note)}
      >
        Virar ideia<span className="sr-only">: {title}</span>
      </button>
    );

  return (
    <>
      <div className="wf-bar">
        <div className="wf-pick" role="group" aria-label="Onde">
          <button type="button" aria-pressed={!world} onClick={() => setWorld(false)}>
            Brasil
          </button>
          <button type="button" aria-pressed={world} onClick={() => setWorld(true)}>
            Mundo
          </button>
        </div>
        <div className="wf-bar__end">
          <RefreshButton
            busy={busy}
            onClick={() =>
              void refresh(world ? ['trends:US', 'wiki:en'] : ['trends:BR', 'wiki:pt'])
            }
          />
        </div>
      </div>
      <ColorBar colors={colors} />
      <NoticeLine notice={notice} />
      <section className="wf-block" aria-labelledby="ea-tags">
        <div className="wf-block__head">
          <h2 id="ea-tags">Hashtags acompanhadas</h2>
          <span>{tags.list.length === 1 ? '1 guardada' : `${tags.list.length} guardadas`}</span>
        </div>
        {tags.list.length ? (
          <ul className="wf-taglist">
            {tags.list.map((t) => (
              <li key={t.id}>
                <b>#{t.data.title}</b>
                {TAG_LINKS.map(([name, url]) => (
                  <a
                    key={name}
                    href={url(encodeURIComponent(t.data.title.toLowerCase()))}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`#${t.data.title} no ${name}`}
                  >
                    {name}
                  </a>
                ))}
                <button
                  type="button"
                  className="wf-icobtn"
                  aria-label={`Parar de acompanhar #${t.data.title}`}
                  onClick={() => void tags.remove(t.id)}
                >
                  <IconClose className="wf-ico" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Guarde as que você usa e abra cada uma nos aplicativos com um toque.</Empty>
        )}
        <QuickAdd
          label="Nova hashtag"
          placeholder="#filmedasemana"
          button="Acompanhar"
          max={61}
          onAdd={async (title) => !!(await tags.add({ title }))}
        />
        <div className="wf-achips" role="group" aria-label="Sugestões">
          {SUGGESTED.filter((s) => !tags.list.some((t) => t.data.title.toLowerCase() === s)).map(
            (s) => (
              <button key={s} type="button" onClick={() => void tags.add({ title: s })}>
                #{s}
              </button>
            ),
          )}
        </div>
      </section>
      <div className="wf-split2">
        <section className="wf-block" aria-labelledby="ea-buscas">
          <div className="wf-block__head">
            <h2 id="ea-buscas">
              {world ? 'Buscas em alta nos Estados Unidos' : 'Buscas em alta no Brasil'}
            </h2>
            <FeedStamp view={trends} />
          </div>
          {trends.data?.items.length ? (
            <ul className="wf-lines">
              {trends.data.items.map((t) => (
                <li key={t.title}>
                  <Dot
                    colors={colors}
                    name={t.title}
                    item={{ key: `busca:${t.title}`, tags: { assunto: 'outro', onde: 'busca' } }}
                  />
                  <span className="wf-lines__name">
                    {t.title}
                    <small>
                      {t.traffic ? `${t.traffic} buscas. ` : ''}
                      {t.news[0] ? (
                        <a href={t.news[0].url} target="_blank" rel="noopener noreferrer">
                          {t.news[0].title}
                        </a>
                      ) : null}
                    </small>
                  </span>
                  {keepButton(t.title, 'Em alta no Google')}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>A lista do Google ainda não chegou. Use “Buscar agora”.</Empty>
          )}
          <p className="wf-muted text-sm">
            Fonte:{' '}
            <a
              href={`https://trends.google.com/trending?geo=${world ? 'US' : 'BR'}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Google Trends
            </a>
          </p>
        </section>
        <section className="wf-block" aria-labelledby="ea-lidos">
          <div className="wf-block__head">
            <h2 id="ea-lidos">Mais lidos na Wikipédia</h2>
            <div className="wf-pick" role="group" aria-label="Assunto">
              <button type="button" aria-pressed={media} onClick={() => setMedia(true)}>
                Filmes e séries
              </button>
              <button type="button" aria-pressed={!media} onClick={() => setMedia(false)}>
                Tudo
              </button>
            </div>
          </div>
          <FeedStamp view={wiki} />
          {read.length ? (
            <ul className="wf-lines">
              {read.map((w) => (
                <li key={w.url}>
                  <Dot
                    colors={colors}
                    name={w.title}
                    item={{
                      key: `lido:${w.title}`,
                      tags: { assunto: w.media ?? 'outro', onde: 'leitura' },
                    }}
                  />
                  <span className="wf-lines__name">
                    <a href={w.url} target="_blank" rel="noopener noreferrer">
                      {w.title}
                    </a>
                    <small>
                      {short(w.views)} leituras no dia
                      {w.media ? `, ${w.media === 'filme' ? 'filme' : 'série'}` : ''}
                    </small>
                  </span>
                  {keepButton(w.title, 'Entre os mais lidos da Wikipédia')}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>
              {wiki.data
                ? 'Nenhum filme ou série entre os mais lidos de ontem.'
                : 'A lista da Wikipédia ainda não chegou. Use “Buscar agora”.'}
            </Empty>
          )}
        </section>
      </div>
    </>
  );
}
