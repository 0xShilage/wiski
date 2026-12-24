'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Blocks, useEditing } from '@/components/panel/Blocks';
import { Bar, Row } from '@/components/panel/bits';
import { ColorBar, Empty, Tickets, useColors } from '@/components/panel/Colors';
import { usePrefs } from '@/components/panel/records';
import { cap, dayMonth, diffDays, fullDay, nearDay, WEEKDAYS } from '@/lib/panel/days';
import type { PersonalPrefs } from '@/lib/personal/schema';
import { byWeekday, late, outPosts, rhythm, short, totals } from '@/lib/social/logic';
import type { SocialNumbers } from '@/lib/social/numbers';
import { NETWORKS, networkLabel } from '@/lib/social/options';
import type { SocialRecord } from '@/lib/social/schema';
import { readAt } from './Connection';
import { FollowersChart } from './FollowersChart';

const PERIODS = [
  [7, '7 dias'],
  [28, '4 semanas'],
  [90, '3 meses'],
] as const;

export type LiveNote = { id: string; day: string; title: string; minutes: number | null };

export function Overview({
  now,
  prefs: initialPrefs,
  numbers,
  posts,
  ideas,
  lives,
}: {
  now: string;
  prefs: PersonalPrefs;
  numbers: SocialNumbers;
  posts: SocialRecord<'post'>[];
  ideas: number;
  lives: LiveNote[];
}) {
  const { page, setPage } = usePrefs(initialPrefs, 'redes');
  const { editing, button } = useEditing();
  const [period, setPeriod] = useState<number>(28);
  const colors = useColors(
    [
      { id: 'rede', label: 'Rede', values: [...NETWORKS] },
      {
        id: 'ritmo',
        label: 'Crescimento',
        values: [
          { id: 'sobe', label: 'Subindo', color: 'verde' },
          { id: 'cai', label: 'Caindo', color: 'coral' },
          { id: 'igual', label: 'Parado ou sem dados', color: 'claro' },
        ],
      },
    ],
    page,
    setPage,
  );

  const t = totals(numbers.days, now, period);
  const all = outPosts(numbers.items, posts);
  const out = all.filter((p) => diffDays(p.day, now) <= period);
  const on = numbers.accounts.filter((a) => a.at);
  const last = on.reduce<string | null>((x, a) => (x && x > a.at! ? x : a.at), null);
  const again = numbers.accounts.filter((a) => a.state === 'renovar' || a.state === 'recusada');
  const days = byWeekday(all);
  const best = days.reduce((b, d, i) => ((d.views ?? -1) > (days[b]?.views ?? -1) ? i : b), 1);
  const counted = days.some((d) => d.views !== null);
  const beat = rhythm(all, now);
  const soon = late(posts, now);
  const top = [...out].filter((p) => p.views !== null).sort((a, b) => b.views! - a.views!)[0];
  const tags = (n: (typeof t.networks)[number]) => ({
    rede: n.network,
    ritmo: !n.gained ? 'igual' : n.gained > 0 ? 'sobe' : 'cai',
  });
  const biggest = Math.max(1, ...t.networks.map((n) => n.followers ?? 0));

  const todo = [
    soon[0]
      ? {
          title: `Terminar “${soon[0].data.title}”`,
          sub: `É para ${nearDay(soon[0].data.day!, now)}`,
          href: `/admin/criar-post?post=${soon[0].id}`,
          go: 'Abrir',
        }
      : null,
    counted
      ? {
          title: `Postar ${best === 0 || best === 6 ? 'no' : 'na'} ${['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][best]}`,
          sub: `É o dia com mais views por post, ${short(days[best]!.views!)} em média`,
          href: '/admin/calendario',
          go: 'Marcar',
        }
      : null,
    top
      ? {
          title: `Fazer a parte 2 de “${top.title}”`,
          sub: `Foi o post mais visto do período, ${short(top.views!)} views`,
          href: '/admin/criar-post',
          go: 'Criar',
        }
      : null,
    ideas
      ? {
          title: ideas === 1 ? '1 ideia esperando' : `${ideas} ideias esperando`,
          sub: 'No Banco de ideias',
          href: '/admin/ideias',
          go: 'Ver',
        }
      : null,
  ].filter((x) => x !== null);

  return (
    <>
      <div className="wf-bar">
        <div className="wf-pick" role="group" aria-label="Período">
          {PERIODS.map(([d, label]) => (
            <button key={d} type="button" aria-pressed={period === d} onClick={() => setPeriod(d)}>
              {label}
            </button>
          ))}
        </div>
        <div className="wf-bar__end">
          {last ? <span className="wf-muted text-sm">{readAt(last, now)}</span> : null}
          {button}
        </div>
      </div>
      <ColorBar colors={colors} />
      {on.length ? null : (
        <p className="wf-empty">
          Conecte cada rede uma vez em <Link href="/admin/plataformas">Plataformas</Link> e os
          números passam a chegar sozinhos.
        </p>
      )}
      {again.map((a) => (
        <p key={a.network} className="wf-empty">
          {networkLabel(a.network)} parou de mandar números.{' '}
          <Link href={`/admin/plataformas?rede=${a.network}`}>Conectar de novo</Link>
        </p>
      ))}
      <Tickets
        items={[
          {
            label: 'Seguidores',
            value: t.followers === null ? '–' : short(t.followers),
            note: `Em ${t.networks.filter((n) => n.followers !== null).length || 'nenhuma'} ${
              t.networks.filter((n) => n.followers !== null).length > 1 ? 'redes' : 'rede'
            }`,
            color: 'lavanda',
          },
          {
            label: 'Chegaram',
            value:
              t.gained === null ? '–' : `${t.gained >= 0 ? '+' : '-'}${short(Math.abs(t.gained))}`,
            note: PERIODS.find(([d]) => d === period)![1],
            color: 'verde',
          },
          {
            label: 'Views na semana',
            value: t.week === null ? '–' : short(t.week),
            note: 'Os 7 dias mais novos',
            color: 'rosa',
          },
          {
            label: 'Posts no período',
            value: String(out.length),
            note: soon.length ? `${soon.length} para terminar` : 'Nada atrasado',
            color: 'ambar',
          },
        ]}
      />
      <Blocks
        editing={editing}
        prefs={page}
        setPage={setPage}
        blocks={[
          {
            id: 'linha',
            title: 'Seguidores por rede',
            wide: true,
            body: (
              <FollowersChart
                numbers={numbers.days}
                now={now}
                days={Math.max(period, 28)}
                colorOf={(n) =>
                  colors.colorOf({
                    key: n,
                    tags: tags(t.networks.find((x) => x.network === n)!),
                  })
                }
              />
            ),
          },
          {
            id: 'publico',
            title: 'Público por rede',
            extra: <Link href="/admin/plataformas">Abrir</Link>,
            body: (
              <ul className="wf-goals">
                {t.networks.map((n) => {
                  const item = { key: n.network, tags: tags(n) };
                  const state = numbers.accounts.find((a) => a.network === n.network)!.state;
                  return (
                    <li key={n.network}>
                      <ul className="wf-lines">
                        <Row
                          colors={colors}
                          item={item}
                          name={networkLabel(n.network)}
                          sub={
                            n.gained === null
                              ? state === 'desligada' || state === 'sem-app'
                                ? 'Não conectada'
                                : 'Contando a partir de agora'
                              : `${n.gained >= 0 ? '+' : '-'}${short(Math.abs(n.gained))} no período`
                          }
                        >
                          <b>{n.followers === null ? 'sem dados' : short(n.followers)}</b>
                        </Row>
                      </ul>
                      <Bar
                        value={n.followers ?? 0}
                        max={biggest}
                        color={colors.colorOf(item)}
                        label={`${networkLabel(n.network)}: ${n.followers ?? 0} seguidores`}
                      />
                    </li>
                  );
                })}
              </ul>
            ),
          },
          {
            id: 'fazer',
            title: 'O que fazer agora',
            body: todo.length ? (
              <ul className="wf-lines">
                {todo.map((x) => (
                  <li key={x.title}>
                    <span className="wf-lines__name">
                      {x.title}
                      <small>{x.sub}</small>
                    </span>
                    <Link href={x.href} className="wf-btn wf-btn--ghost wf-btn--sm">
                      {x.go}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>
                Nada atrasado. <Link href="/admin/ideias">Procurar uma ideia</Link>
              </Empty>
            ),
          },
          {
            id: 'dia',
            title: 'Melhor dia para postar',
            body: counted ? (
              <>
                <p>Média de views por post, dos que têm número.</p>
                <ul className="wf-share">
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <li key={d}>
                      <span>{WEEKDAYS[d]}</span>
                      <Bar
                        value={days[d]!.views ?? 0}
                        max={days[best]!.views ?? 1}
                        color={d === best ? 'ambar' : 'lavanda'}
                        label={`${WEEKDAYS[d]}: ${days[d]!.views ?? 0} views por post`}
                      />
                      <span>{days[d]!.posts}</span>
                      <b>{days[d]!.views === null ? '–' : short(days[d]!.views)}</b>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <Empty>Aparece quando os posts das redes conectadas tiverem views.</Empty>
            ),
          },
          {
            id: 'ritmo',
            title: 'Constância',
            body: (
              <>
                <p>
                  {beat.reduce((s, d) => s + d.posts, 0)} posts em 4 semanas, em{' '}
                  {beat.filter((d) => d.posts).length} dias.
                </p>
                <ul className="wf-beat">
                  {beat.map((d) => (
                    <li
                      key={d.day}
                      className={d.posts ? 'is-on' : d.future ? 'is-future' : undefined}
                      title={`${cap(dayMonth(d.day))}: ${d.posts} ${d.posts === 1 ? 'post' : 'posts'}`}
                    >
                      <span className="sr-only">
                        {dayMonth(d.day)}: {d.posts}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ),
          },
          {
            id: 'lives',
            title: 'Lives na Twitch',
            extra: <Link href="/admin/agenda">Agenda</Link>,
            body: lives.length ? (
              <ul className="wf-lines">
                {lives.map((l) => (
                  <li key={l.id}>
                    <span className="wf-lines__name">
                      {l.title}
                      <small>{cap(fullDay(l.day))}</small>
                    </span>
                    {l.minutes ? `${Math.floor(l.minutes / 60)} h ${l.minutes % 60} min` : null}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Nenhuma live nas últimas quatro semanas.</Empty>
            ),
          },
        ]}
      />
    </>
  );
}
