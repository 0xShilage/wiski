'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ColorBar, Dot, Empty, NoticeLine, Tickets, useColors } from '@/components/panel/Colors';
import { useNotice, usePrefs } from '@/components/panel/records';
import { FeedStamp, RefreshButton, useFeeds } from '@/components/social/feed-bits';
import type { FeedView, NetflixRow } from '@/lib/feeds/types';
import { addDays, dayMonth } from '@/lib/panel/days';
import { adminFetch } from '@/lib/passkey-client';
import type { PersonalPrefs } from '@/lib/personal/schema';
import { short } from '@/lib/social/logic';
import type { OnSite } from '@/server/admin/trending';

type Move = 'novo' | 'subiu' | 'caiu' | 'voltou' | 'igual';
const MOVES = [
  { id: 'novo', label: 'Novo', color: 'ambar' },
  { id: 'subiu', label: 'Subiu', color: 'verde' },
  { id: 'caiu', label: 'Caiu', color: 'coral' },
  { id: 'voltou', label: 'Voltou', color: 'azul' },
  { id: 'igual', label: 'Igual', color: 'claro' },
] as const;
const moveOf = (r: NetflixRow): Move =>
  r.before === null
    ? r.weeks > 1
      ? 'voltou'
      : 'novo'
    : r.before > r.rank
      ? 'subiu'
      : r.before < r.rank
        ? 'caiu'
        : 'igual';
const ROW = 34;
const y = (rank: number) => 17 + (rank - 1) * ROW;

type Row = {
  title: string;
  /** what the draft and the match use, without the season */
  name: string;
  sub: string;
  rank: number;
  move: Move | null;
  before: number | null;
  data: string;
  tv: boolean;
  url: string | null;
};

/** Site › Análises: films and series on the rise, in Brazil and in the world (2026-12-24). */
export function TrendsBoard({
  prefs: initialPrefs,
  feeds: initial,
  known: initialKnown,
}: {
  prefs: PersonalPrefs;
  feeds: {
    'netflix:BR': FeedView<'netflix:BR'>;
    'netflix:MUNDO': FeedView<'netflix:MUNDO'>;
    'wiki:pt': FeedView<'wiki:pt'>;
    'wiki:en': FeedView<'wiki:en'>;
  };
  known: Record<string, OnSite>;
}) {
  const { page, setPage } = usePrefs(initialPrefs, 'tendencias');
  const { notice, say, fail } = useNotice();
  const { feeds, busy, refresh } = useFeeds(initial, fail);
  const [world, setWorld] = useState(false);
  const [list, setList] = useState<'filmes' | 'series' | 'lidos'>('filmes');
  const [known, setKnown] = useState(initialKnown);
  const [making, setMaking] = useState<string | null>(null);
  const colors = useColors(
    [
      { id: 'movimento', label: 'Movimento', values: [...MOVES] },
      {
        id: 'site',
        label: 'No site',
        values: [
          { id: 'tem', label: 'Já está no Catálogo', color: 'lavanda' },
          { id: 'falta', label: 'Falta', color: 'claro' },
        ],
      },
    ],
    page,
    setPage,
  );
  const netflix = world ? feeds['netflix:MUNDO'] : feeds['netflix:BR'];
  const wiki = world ? feeds['wiki:en'] : feeds['wiki:pt'];
  const view = list === 'lidos' ? wiki : netflix;

  const fromNetflix = (rows: NetflixRow[], tv: boolean): Row[] =>
    rows.map((r) => {
      const move = moveOf(r);
      const by = r.before ? Math.abs(r.before - r.rank) : 0;
      return {
        title: r.title,
        name: r.title,
        sub: [
          r.season && r.season !== r.title ? r.season.replace(`${r.title}: `, '') : null,
          r.views ? `${short(r.views)} views` : null,
          r.weeks === 1 ? '1ª semana' : `${r.weeks} semanas no top 10`,
        ]
          .filter(Boolean)
          .join(', '),
        rank: r.rank,
        move,
        before: r.before,
        data: `${MOVES.find((m) => m.id === move)!.label}${by ? ` ${by}` : ''}`,
        tv,
        url: null,
      };
    });
  const rows: Row[] =
    list === 'lidos'
      ? (wiki.data?.items ?? [])
          .filter((i) => i.media)
          .slice(0, 20)
          .map((i, n) => ({
            title: i.title,
            name: i.title.replace(
              / \((?:filme|série|minissérie|film|TV series|miniseries)[^)]*\)$/i,
              '',
            ),
            sub: i.media === 'filme' ? 'Filme' : 'Série',
            rank: n + 1,
            move: null,
            before: null,
            data: short(i.views),
            tv: i.media === 'serie',
            url: i.url,
          }))
      : list === 'filmes'
        ? fromNetflix(netflix.data?.films ?? [], false)
        : fromNetflix(netflix.data?.series ?? [], true);
  const everything = netflix.data ? [...netflix.data.films, ...netflix.data.series] : [];
  const climb = everything
    .filter((r) => moveOf(r) === 'subiu')
    .sort((a, b) => b.before! - b.rank - (a.before! - a.rank))[0];
  const first = netflix.data?.films[0];
  const have = everything.filter((r) => known[r.title]).length;
  const read = (wiki.data?.items ?? []).filter((i) => i.media);
  const item = (r: Row) => ({
    key: `titulo:${r.title}`,
    tags: { movimento: r.move ?? 'igual', site: known[r.title] ? 'tem' : 'falta' },
  });
  const corOf = (r: Row) => colors.colorOf(item(r));

  async function draft(r: Row) {
    setMaking(r.title);
    const res = await adminFetch<{ result: { itemId: string; title: string } }>(
      '/api/v1/admin/catalog/quick-add',
      { method: 'POST', body: { kind: r.tv ? 'SERIES' : 'MOVIE', title: r.name } },
    );
    setMaking(null);
    if (!res.ok && res.problem.code !== 'ALREADY_IN_CATALOG') {
      fail(res.problem.detail);
      return;
    }
    const tipo = r.tv ? 'series' : 'filmes';
    const made = res.ok ? res.data.result : null;
    setKnown({
      ...known,
      [r.title]: {
        title: made?.title ?? r.name,
        status: 'DRAFT',
        href: `/admin/catalogo?tipo=${tipo}${made ? `&item=${made.itemId}` : ''}`,
      },
    });
    say(made ? `Rascunho criado: ${made.title}.` : 'Esse título já está no Catálogo.');
  }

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
          <FeedStamp view={view} />
          <RefreshButton
            busy={busy}
            onClick={() =>
              void refresh(world ? ['netflix:MUNDO', 'wiki:en'] : ['netflix:BR', 'wiki:pt'])
            }
          />
        </div>
      </div>
      <ColorBar colors={colors} />
      <NoticeLine notice={notice} />
      <Tickets
        items={[
          {
            label: 'Novos na Netflix',
            value: netflix.data
              ? String(everything.filter((r) => moveOf(r) === 'novo').length)
              : '–',
            note: 'Estreantes no top 10 da semana',
            color: 'ambar',
          },
          world
            ? {
                label: 'Filme nº 1 da semana',
                value: first?.views ? short(first.views) : '–',
                note: first ? `Views de ${first.title}` : 'Sem dados',
                color: 'verde',
              }
            : {
                label: 'Maior subida',
                value: climb ? `+${climb.before! - climb.rank}` : '–',
                note: climb?.title ?? 'Ninguém subiu nesta semana',
                color: 'verde',
              },
          {
            label: 'Lidos na Wikipédia',
            value: wiki.data ? String(read.length) : '–',
            note: 'Filmes e séries entre os 150 mais lidos',
            color: 'rosa',
          },
          {
            label: 'No seu Catálogo',
            value: netflix.data ? String(have) : '–',
            note: `Dos ${everything.length || 20} do top 10`,
            color: 'lavanda',
          },
        ]}
      />
      <div className="wf-split2">
        <section className="wf-block" aria-labelledby="an-lista">
          <div className="wf-block__head">
            <h2 id="an-lista">
              {list === 'filmes'
                ? 'Filmes mais vistos na Netflix'
                : list === 'series'
                  ? 'Séries mais vistas na Netflix'
                  : 'Mais lidos na Wikipédia'}
            </h2>
            <div className="wf-pick" role="group" aria-label="Lista">
              {(
                [
                  ['filmes', 'Filmes'],
                  ['series', 'Séries'],
                  ['lidos', 'Wikipédia'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={list === id}
                  onClick={() => setList(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {rows.length ? (
            <div className="wf-tablebox" tabIndex={0} role="region" aria-label="Ranking">
              <table className="wf-table2">
                <thead>
                  <tr>
                    <th scope="col">Lugar</th>
                    <th scope="col">Título</th>
                    <th scope="col">{list === 'lidos' ? 'Leituras' : 'Na semana'}</th>
                    <th scope="col">No seu site</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const has = known[r.title];
                    return (
                      <tr key={r.title + r.sub}>
                        <td>{r.rank}</td>
                        <th scope="row">
                          <span>
                            <Dot colors={colors} item={item(r)} name={r.title} />
                            <span className="wf-lines__name">
                              {r.url ? (
                                <a href={r.url} target="_blank" rel="noopener noreferrer">
                                  {r.title}
                                </a>
                              ) : (
                                r.title
                              )}
                              <small>{r.sub}</small>
                            </span>
                          </span>
                        </th>
                        <td>{r.data}</td>
                        <td>
                          {has ? (
                            <Link href={has.href} prefetch={false}>
                              {has.status === 'DRAFT' ? 'Abrir o rascunho' : 'Já está no site'}
                            </Link>
                          ) : (
                            <button
                              type="button"
                              className="wf-btn wf-btn--ghost wf-btn--sm"
                              disabled={making !== null}
                              onClick={() => void draft(r)}
                            >
                              {making === r.title ? 'Criando…' : 'Criar rascunho'}
                              <span className="sr-only">: {r.title}</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>
              {view.data
                ? 'Nenhum filme ou série entre os mais lidos de ontem.'
                : 'Esta lista ainda não chegou. O painel busca sozinho, ou use “Buscar agora”.'}
            </Empty>
          )}
          <p className="wf-muted text-sm">
            {list === 'lidos' ? (
              <>
                Páginas lidas {wiki.data ? `em ${dayMonth(wiki.data.day)}` : 'no dia'} na Wikipédia
                em {world ? 'inglês' : 'português'}.
              </>
            ) : (
              <>
                Netflix Top 10, {world ? 'mundo' : 'Brasil'}
                {netflix.data
                  ? `, de ${dayMonth(addDays(netflix.data.week, -6))} a ${dayMonth(netflix.data.week)}`
                  : ''}
                {world ? '. Inglês e outras línguas juntos, pela ordem das views' : ''}.{' '}
                <a
                  href={`https://www.netflix.com/tudum/top10${world ? '' : '/brazil'}${list === 'series' ? '/tv' : ''}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Ver a fonte
                </a>
              </>
            )}
          </p>
        </section>
        <div className="wf-stack">
          {list !== 'lidos' && rows.length ? (
            <section className="wf-block" aria-labelledby="an-semana">
              <div className="wf-block__head">
                <h2 id="an-semana">De uma semana para a outra</h2>
              </div>
              <p className="wf-muted text-sm">
                À esquerda, o lugar na semana anterior. Sem linha: estava fora do top 10.
              </p>
              <svg
                className="wf-bump"
                viewBox={`0 0 420 ${ROW * 10}`}
                role="img"
                aria-label={rows
                  .map((r) => `${r.title}: ${r.before ?? 'fora'} para ${r.rank}`)
                  .join('; ')}
              >
                {rows.map((r) => (
                  <g key={r.title + r.sub} data-cor={corOf(r)}>
                    <text x="0" y={y(r.rank) + 5} className="wf-bump__n">
                      {r.rank}
                    </text>
                    {r.before ? (
                      <path
                        d={`M30 ${y(r.before)} C90 ${y(r.before)} 90 ${y(r.rank)} 150 ${y(r.rank)}`}
                      />
                    ) : null}
                    <circle cx="156" cy={y(r.rank)} r="6" />
                    <text x="172" y={y(r.rank) + 5}>
                      {r.title.length > 30 ? `${r.title.slice(0, 28)}…` : r.title}
                    </text>
                  </g>
                ))}
              </svg>
            </section>
          ) : null}
          <section className="wf-block">
            <div className="wf-block__head">
              <h2>De onde vêm os dados</h2>
            </div>
            <ul className="wf-lines">
              <li>
                <span className="wf-lines__name">
                  Netflix Top 10
                  <small>Ranking oficial do Brasil e do mundo, toda terça</small>
                </span>
              </li>
              <li>
                <span className="wf-lines__name">
                  Wikipédia
                  <small>Páginas mais lidas do dia anterior</small>
                </span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
