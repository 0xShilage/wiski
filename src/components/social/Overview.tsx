'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Blocks, useEditing } from '@/components/panel/Blocks';
import { Bar, Row } from '@/components/panel/bits';
import { ColorBar, Empty, NoticeLine, Tickets, useColors } from '@/components/panel/Colors';
import { EditDialog, F } from '@/components/panel/EditDialog';
import { useNotice, usePrefs, useRecords } from '@/components/panel/records';
import { cap, dayMonth, diffDays, fullDay, nearDay, WEEKDAYS } from '@/lib/panel/days';
import type { PersonalPrefs } from '@/lib/personal/schema';
import { byWeekday, late, published, rhythm, short, totals } from '@/lib/social/logic';
import { NETWORKS, networkLabel, type NetworkId } from '@/lib/social/options';
import type { SocialData, SocialRecord } from '@/lib/social/schema';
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
  metrics: initialMetrics,
  posts,
  ideas,
  lives,
}: {
  now: string;
  prefs: PersonalPrefs;
  metrics: SocialRecord<'metric'>[];
  posts: SocialRecord<'post'>[];
  ideas: number;
  lives: LiveNote[];
}) {
  const { page, setPage } = usePrefs(initialPrefs, 'redes');
  const { notice, say, fail } = useNotice();
  const metrics = useRecords<SocialData<'metric'>>('social/metric', initialMetrics, fail);
  const { editing, button } = useEditing();
  const [period, setPeriod] = useState<number>(28);
  const [typing, setTyping] = useState<{
    day: string;
    values: Record<NetworkId, { followers: string; views: string }>;
  } | null>(null);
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

  const t = totals(metrics.list, now, period);
  const lastDay = t.networks.reduce<string | null>(
    (d, n) => (n.day && (!d || n.day > d) ? n.day : d),
    null,
  );
  const views = t.networks.filter((n) => n.network !== 'twitch' && n.views !== null);
  const out = published(posts).filter((p) => p.data.day && diffDays(p.data.day, now) <= period);
  const days = byWeekday(posts);
  const best = days.reduce((b, d, i) => ((d.views ?? -1) > (days[b]?.views ?? -1) ? i : b), 1);
  const counted = days.some((d) => d.views !== null);
  const beat = rhythm(posts, now);
  const soon = late(posts, now);
  const old = lastDay ? diffDays(lastDay, now) : null;
  const top = [...out]
    .filter((p) => p.data.views !== null)
    .sort((a, b) => b.data.views! - a.data.views!)[0];
  const tags = (n: (typeof t.networks)[number]) => ({
    rede: n.network,
    ritmo: !n.gained ? 'igual' : n.gained > 0 ? 'sobe' : 'cai',
  });
  const biggest = Math.max(1, ...t.networks.map((n) => n.followers ?? 0));

  const open = () => {
    const values = Object.fromEntries(
      NETWORKS.map((n) => [n.id, { followers: '', views: '' }]),
    ) as Record<NetworkId, { followers: string; views: string }>;
    setTyping({ day: now, values });
  };
  const num = (s: string) => {
    const x = s.replace(/[.\s]/g, '');
    return x === '' ? null : /^\d{1,10}$/.test(x) ? Number(x) : undefined;
  };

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
          title: `Fazer a parte 2 de “${top.data.title}”`,
          sub: `Foi o post mais visto do período, ${short(top.data.views!)} views`,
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
          {button}
          <button type="button" className="wf-btn wf-btn--neon wf-btn--sm" onClick={open}>
            Digitar os números
          </button>
        </div>
      </div>
      <ColorBar colors={colors} />
      <NoticeLine notice={notice} />
      {old === null || old > 7 ? (
        <p className="wf-empty">
          {old === null
            ? 'Nenhum número ainda. Uma vez por semana, copie os seguidores de cada aplicativo e o resto aparece aqui.'
            : `Os últimos números são de ${dayMonth(lastDay!)}. Vale digitar os desta semana.`}
        </p>
      ) : null}
      <Tickets
        items={[
          {
            label: 'Seguidores',
            value: t.followers === null ? '–' : short(t.followers),
            note: 'Nas quatro redes',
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
            value: views.length ? short(views.reduce((s, n) => s + n.views!, 0)) : '–',
            note: lastDay ? `Digitados em ${dayMonth(lastDay)}` : 'Sem números',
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
                metrics={metrics.list}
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
                  return (
                    <li key={n.network}>
                      <ul className="wf-lines">
                        <Row
                          colors={colors}
                          item={item}
                          name={networkLabel(n.network)}
                          sub={
                            n.gained === null
                              ? 'Falta um número antigo para comparar'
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
              <Empty>Marque posts como publicados e digite as views de cada um.</Empty>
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
      {typing ? (
        <EditDialog
          title="Números de cada rede"
          onClose={() => setTyping(null)}
          onSave={async () => {
            const rows: { network: NetworkId; followers: number; views: number | null }[] = [];
            for (const n of NETWORKS) {
              const v = typing.values[n.id];
              const followers = num(v.followers);
              const seen = num(v.views);
              if (followers === undefined || seen === undefined) {
                return `Em ${n.label}, escreva só algarismos.`;
              }
              if (followers === null) {
                if (seen !== null) return `Em ${n.label}, faltaram os seguidores.`;
                continue;
              }
              rows.push({ network: n.id, followers, views: seen });
            }
            if (!rows.length) return 'Preencha pelo menos uma rede.';
            if (!typing.day || typing.day > now) return 'Escolha um dia até hoje.';
            for (const r of rows) if (!(await metrics.add({ ...r, day: typing.day }))) return false;
            say('Números guardados.');
            return true;
          }}
        >
          <F label="Dia">
            <input
              className="wf-input"
              type="date"
              max={now}
              value={typing.day}
              onChange={(e) => setTyping({ ...typing, day: e.target.value })}
            />
          </F>
          <p className="wf-muted text-sm">
            Deixe em branco o que não tiver. As views são as dos últimos 7 dias.
          </p>
          {NETWORKS.map((n) => {
            const v = typing.values[n.id];
            const set = (patch: Partial<typeof v>) =>
              setTyping({ ...typing, values: { ...typing.values, [n.id]: { ...v, ...patch } } });
            return (
              <div key={n.id} className="wf-f is-wide wf-pair">
                <F label={`${n.label}: seguidores`}>
                  <input
                    className="wf-input"
                    inputMode="numeric"
                    maxLength={13}
                    value={v.followers}
                    onChange={(e) => set({ followers: e.target.value })}
                  />
                </F>
                <F label={n.id === 'twitch' ? 'Pessoas ao mesmo tempo, em média' : 'Views'}>
                  <input
                    className="wf-input"
                    inputMode="numeric"
                    maxLength={13}
                    value={v.views}
                    onChange={(e) => set({ views: e.target.value })}
                  />
                </F>
              </div>
            );
          })}
        </EditDialog>
      ) : null}
    </>
  );
}
