'use client';

import { useState } from 'react';
import { IconCheck, IconClose } from '@/components/ui/icons';
import { Bar } from '@/components/panel/bits';
import { ColorBar, Dot, Empty, NoticeLine, Tickets, useColors } from '@/components/panel/Colors';
import { EditDialog, F } from '@/components/panel/EditDialog';
import { useNotice, usePrefs, useRecords } from '@/components/panel/records';
import { cap, nearDay, weekday } from '@/lib/panel/days';
import type { PersonalPrefs } from '@/lib/personal/schema';
import { networkNow, short } from '@/lib/social/logic';
import { CONNECT_SAYS, type SocialItemView, type SocialNumbers } from '@/lib/social/numbers';
import {
  ITEM_FORMATS,
  itemFormatLabel,
  NETWORKS,
  networkWith,
  type NetworkId,
} from '@/lib/social/options';
import type { SocialData, SocialRecord } from '@/lib/social/schema';
import { Connection } from './Connection';

const DAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const mean = (l: SocialItemView[]) => l.reduce((s, p) => s + p.views!, 0) / l.length;
/** What does better and what does worse than the network's own average (2 posts or more each). */
function compare(items: SocialItemView[], act: 'Postar' | 'Fazer live') {
  const counted = items.filter((p) => p.views !== null);
  if (counted.length < 4) return null;
  const all = mean(counted);
  if (!all) return null;
  const groups = [
    ...ITEM_FORMATS.map((f) => ({
      label: f.label,
      list: counted.filter((p) => p.format === f.id),
    })),
    ...DAYS.map((d, i) => ({
      label: `${act} ${i === 0 || i === 6 ? 'no' : 'na'} ${d}`,
      list: counted.filter((p) => weekday(p.day) === i),
    })),
    { label: 'Com gancho escrito', list: counted.filter((p) => p.hook) },
  ]
    .filter((g) => g.list.length > 1 && g.list.length < counted.length)
    .map((g) => ({ ...g, ratio: mean(g.list) / all }))
    .sort((a, b) => b.ratio - a.ratio);
  return {
    good: groups.filter((g) => g.ratio >= 1.15).slice(0, 4),
    bad: groups
      .filter((g) => g.ratio <= 0.85)
      .reverse()
      .slice(0, 4),
  };
}

export function Platforms({
  now,
  prefs: initialPrefs,
  goals: initialGoals,
  numbers,
  canConnect,
  network,
  said,
}: {
  now: string;
  prefs: PersonalPrefs;
  goals: SocialRecord<'goal'>[];
  numbers: SocialNumbers;
  canConnect: boolean;
  /** open on this one */
  network: NetworkId;
  /** what came of a connection just tried (lib/social/numbers.ts CONNECT_SAYS) */
  said: string | null;
}) {
  const { page, setPage } = usePrefs(initialPrefs, 'plataformas');
  const { notice, fail } = useNotice();
  const goals = useRecords<SocialData<'goal'>>('social/goal', initialGoals, fail);
  const [net, setNet] = useState<NetworkId>(network);
  const [by, setBy] = useState<'views' | 'dia'>('views');
  const [goal, setGoal] = useState<string | null>(null);
  const colors = useColors(
    [
      { id: 'formato', label: 'Formato', values: [...ITEM_FORMATS] },
      {
        id: 'resultado',
        label: 'Resultado',
        values: [
          { id: 'acima', label: 'Acima da média', color: 'verde' },
          { id: 'abaixo', label: 'Abaixo da média', color: 'coral' },
          { id: 'sem', label: 'Sem número', color: 'claro' },
        ],
      },
    ],
    page,
    setPage,
  );
  const account = numbers.accounts.find((a) => a.network === net)!;
  const n = networkNow(numbers.days, net, now, 28);
  const target = goals.list.find((g) => g.data.network === net);
  const mine = numbers.items.filter((i) => i.network === net);
  const counted = mine.filter((i) => i.views !== null);
  const average = counted.length ? mean(counted) : null;
  const live = net === 'twitch';
  const list =
    by === 'views' ? [...mine].sort((a, b) => (b.views ?? -1) - (a.views ?? -1)) : [...mine];
  const item = (i: SocialItemView) => ({
    key: `${i.network}:${i.id}`,
    tags: {
      formato: i.format,
      resultado: i.views === null ? 'sem' : i.views >= (average ?? 0) ? 'acima' : 'abaixo',
    },
  });
  const found = compare(mine, live ? 'Fazer live' : 'Postar');
  const group = (
    title: string,
    rows: { label: string; ratio: number; list: SocialItemView[] }[],
    good: boolean,
  ) => (
    <section className="wf-block">
      <div className="wf-block__head">
        <h2>{title}</h2>
      </div>
      {rows.length ? (
        <ul className="wf-lines">
          {rows.map((g) => (
            <li key={g.label}>
              {good ? (
                <IconCheck className="wf-ico is-good" />
              ) : (
                <IconClose className="wf-ico is-bad" />
              )}
              <span className="wf-lines__name">
                {g.label}
                <small>
                  {Math.round(Math.abs(g.ratio - 1) * 100)}% {good ? 'mais' : 'menos'} views que a
                  média, em {g.list.length} {live ? 'lives' : 'posts'}
                </small>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>
          {found ? 'Nada se destaca ainda.' : 'Aparece com quatro posts com views nesta rede.'}
        </Empty>
      )}
    </section>
  );

  return (
    <>
      <div className="wf-bar">
        <div className="wf-pick" role="group" aria-label="Rede">
          {NETWORKS.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={net === x.id}
              onClick={() => setNet(x.id)}
            >
              {x.label}
            </button>
          ))}
        </div>
        <div className="wf-bar__end">
          {account.url ? (
            <a
              href={account.url}
              target="_blank"
              rel="noopener noreferrer"
              className="wf-btn wf-btn--ghost wf-btn--sm"
            >
              Abrir {account.handle}
            </a>
          ) : null}
          <button
            type="button"
            className="wf-btn wf-btn--ghost wf-btn--sm"
            onClick={() => setGoal(target?.data.goal.toString() ?? '')}
          >
            {target ? 'Mudar a meta' : 'Pôr uma meta'}
          </button>
        </div>
      </div>
      <ColorBar colors={colors} />
      <NoticeLine notice={notice ?? (said ? (CONNECT_SAYS[said] ?? null) : null)} />
      <Connection key={net} account={account} now={now} canConnect={canConnect} fail={fail} />
      <Tickets
        items={[
          {
            label: 'Seguidores',
            value: n.followers === null ? '–' : short(n.followers),
            note: cap(networkWith('no', net)),
            color: 'lavanda',
          },
          {
            label: 'Em 4 semanas',
            value:
              n.gained === null ? '–' : `${n.gained >= 0 ? '+' : '-'}${short(Math.abs(n.gained))}`,
            note: 'Seguidores a mais',
            color: 'verde',
          },
          live
            ? {
                label: 'Pessoas na live',
                value: n.viewers === null ? '–' : short(n.viewers),
                note:
                  n.peak === null ? 'Em média, ao mesmo tempo' : `Em média; pico ${short(n.peak)}`,
                color: 'rosa',
              }
            : {
                label: 'Views na semana',
                value: n.week === null ? '–' : short(n.week),
                note: net === 'youtube' ? 'O YouTube demora 3 dias' : 'Os 7 dias mais novos',
                color: 'rosa',
              },
          {
            label: live ? 'Views por gravação' : 'Views por post',
            value: average === null ? '–' : short(Math.round(average)),
            note: `Média de ${counted.length}`,
            color: 'ambar',
          },
        ]}
      />
      {target && n.followers !== null ? (
        <section className="wf-block">
          <div className="wf-block__head">
            <h2>Meta de seguidores</h2>
            <span>
              {n.followers.toLocaleString('pt-BR')} de {target.data.goal.toLocaleString('pt-BR')}
            </span>
          </div>
          <Bar
            value={n.followers}
            max={target.data.goal}
            color="lavanda"
            label={`Meta ${networkWith('no', net)}`}
          />
        </section>
      ) : null}
      <div className="wf-split2">
        <section className="wf-block">
          <div className="wf-block__head">
            <h2>{live ? 'Lives gravadas' : 'Posts'}</h2>
            <div className="wf-pick" role="group" aria-label="Ordenar">
              <button type="button" aria-pressed={by === 'views'} onClick={() => setBy('views')}>
                {live ? 'Mais vistas' : 'Mais vistos'}
              </button>
              <button type="button" aria-pressed={by === 'dia'} onClick={() => setBy('dia')}>
                {live ? 'Mais novas' : 'Mais novos'}
              </button>
            </div>
          </div>
          {list.length ? (
            <div className="wf-tablebox" tabIndex={0} role="region" aria-label="Posts publicados">
              <table className="wf-table2">
                <thead>
                  <tr>
                    <th scope="col">{live ? 'Live' : 'Post'}</th>
                    <th scope="col">Formato</th>
                    <th scope="col">Views</th>
                    <th scope="col">Interações</th>
                  </tr>
                </thead>
                <tbody>
                  {list.slice(0, 40).map((i) => {
                    const acts = (i.likes ?? 0) + (i.comments ?? 0) + (i.shares ?? 0);
                    return (
                      <tr key={i.id}>
                        <th scope="row">
                          <span>
                            <Dot colors={colors} item={item(i)} name={i.title} />
                            <a
                              href={i.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="wf-lines__name"
                            >
                              {i.title}
                              <small>
                                {nearDay(i.day, now)}
                                {i.views === null ? null : (
                                  <span className="sm:hidden">, {short(i.views)} views</span>
                                )}
                              </small>
                            </a>
                          </span>
                        </th>
                        <td>{itemFormatLabel(i.format)}</td>
                        <td>{i.views === null ? '–' : short(i.views)}</td>
                        <td>
                          {i.views && acts
                            ? `${((acts / i.views) * 100).toFixed(1).replace('.', ',')}%`
                            : '–'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>
              {account.state === 'ligada'
                ? 'Nada publicado nesta rede ainda.'
                : 'Aparecem aqui quando a rede estiver conectada.'}
            </Empty>
          )}
        </section>
        <div className="wf-stack">
          {group('O que funciona', found?.good ?? [], true)}
          {group('O que não funciona', found?.bad ?? [], false)}
        </div>
      </div>
      {goal !== null ? (
        <EditDialog
          title={`Meta ${networkWith('no', net)}`}
          onClose={() => setGoal(null)}
          onDelete={target ? () => goals.remove(target.id) : undefined}
          onSave={async () => {
            const wanted = goal.replace(/[.\s]/g, '');
            if (!/^[1-9]\d{0,8}$/.test(wanted)) return 'Escreva a meta só com algarismos.';
            const data = { network: net, goal: Number(wanted) };
            return target ? goals.change(target.id, data) : !!(await goals.add(data));
          }}
        >
          <F label="Seguidores que você quer ter">
            <input
              className="wf-input"
              autoFocus
              inputMode="numeric"
              maxLength={12}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
            />
          </F>
        </EditDialog>
      ) : null}
    </>
  );
}
