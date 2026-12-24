'use client';

import { useState } from 'react';
import { IconCheck, IconClose } from '@/components/ui/icons';
import { Bar } from '@/components/panel/bits';
import { ColorBar, Dot, Empty, NoticeLine, Tickets, useColors } from '@/components/panel/Colors';
import { EditDialog, F } from '@/components/panel/EditDialog';
import { useNotice, usePrefs, useRecords } from '@/components/panel/records';
import { dayMonth, nearDay, weekday } from '@/lib/panel/days';
import type { PersonalPrefs } from '@/lib/personal/schema';
import { networkNow, published, short } from '@/lib/social/logic';
import { FORMATS, formatLabel, NETWORKS, networkLabel, type NetworkId } from '@/lib/social/options';
import type { SocialData, SocialRecord } from '@/lib/social/schema';
import { PostDialog, type PostDraft } from './PostDialog';

type Post = SocialRecord<'post'>;
const DAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** What does better and what does worse than the network's own average (2 posts or more each). */
function compare(posts: Post[]) {
  const counted = posts.filter((p) => p.data.views !== null);
  if (counted.length < 4) return null;
  const mean = (l: Post[]) => l.reduce((s, p) => s + p.data.views!, 0) / l.length;
  const all = mean(counted);
  if (!all) return null;
  const groups = [
    ...FORMATS.map((f) => ({
      label: f.label,
      list: counted.filter((p) => p.data.format === f.id),
    })),
    ...DAYS.map((d, i) => ({
      label: `Postar ${i === 0 || i === 6 ? 'no' : 'na'} ${d}`,
      list: counted.filter((p) => p.data.day && weekday(p.data.day) === i),
    })),
    {
      label: 'Com gancho escrito',
      list: counted.filter((p) => p.data.hook),
    },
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
  records,
  google,
}: {
  now: string;
  prefs: PersonalPrefs;
  records: {
    account: SocialRecord<'account'>[];
    metric: SocialRecord<'metric'>[];
    post: Post[];
  };
  google: boolean;
}) {
  const { page, setPage } = usePrefs(initialPrefs, 'plataformas');
  const { notice, say, fail } = useNotice();
  const accounts = useRecords<SocialData<'account'>>('social/account', records.account, fail);
  const posts = useRecords<SocialData<'post'>>('social/post', records.post, fail);
  const [net, setNet] = useState<NetworkId>('instagram');
  const [by, setBy] = useState<'views' | 'dia'>('views');
  const [account, setAccount] = useState<{ handle: string; url: string; goal: string } | null>(
    null,
  );
  const [edit, setEdit] = useState<PostDraft | null>(null);
  const colors = useColors(
    [
      { id: 'formato', label: 'Formato', values: [...FORMATS] },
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
  const n = networkNow(records.metric, net, now, 28);
  const acc = accounts.list.find((a) => a.data.network === net);
  const mine = published(posts.list).filter((p) => p.data.networks.includes(net));
  const counted = mine.filter((p) => p.data.views !== null);
  const mean = counted.length
    ? counted.reduce((s, p) => s + p.data.views!, 0) / counted.length
    : null;
  const list = [...mine].sort((a, b) =>
    by === 'views'
      ? (b.data.views ?? -1) - (a.data.views ?? -1)
      : (b.data.day ?? '').localeCompare(a.data.day ?? ''),
  );
  const item = (p: Post) => ({
    color: p.data.color,
    tags: {
      formato: p.data.format,
      resultado: p.data.views === null ? 'sem' : p.data.views >= (mean ?? 0) ? 'acima' : 'abaixo',
    },
  });
  const found = compare(mine);
  const painted = posts.list.filter((p) => p.data.color);
  const group = (
    title: string,
    rows: { label: string; ratio: number; list: Post[] }[],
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
                  média, em {g.list.length} posts
                </small>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>
          {found
            ? 'Nada se destaca ainda.'
            : 'Aparece com quatro posts publicados e com as views de cada um.'}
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
          {acc ? (
            <a
              href={acc.data.url}
              target="_blank"
              rel="noopener noreferrer"
              className="wf-btn wf-btn--ghost wf-btn--sm"
            >
              Abrir {acc.data.handle}
            </a>
          ) : null}
          <button
            type="button"
            className="wf-btn wf-btn--ghost wf-btn--sm"
            onClick={() =>
              setAccount({
                handle: acc?.data.handle ?? '',
                url: acc?.data.url ?? 'https://',
                goal: acc?.data.goal?.toString() ?? '',
              })
            }
          >
            {acc ? 'Conta e meta' : 'Cadastrar a conta'}
          </button>
        </div>
      </div>
      <ColorBar
        colors={colors}
        painted={painted.length}
        onClear={() => painted.forEach((p) => void posts.change(p.id, { color: null }))}
      />
      <NoticeLine notice={notice} />
      <Tickets
        items={[
          {
            label: 'Seguidores',
            value: n.followers === null ? '–' : short(n.followers),
            note: n.day ? `Em ${dayMonth(n.day)}` : 'Digite em Visão geral',
            color: 'lavanda',
          },
          {
            label: 'Em 4 semanas',
            value:
              n.gained === null ? '–' : `${n.gained >= 0 ? '+' : '-'}${short(Math.abs(n.gained))}`,
            note: 'Seguidores a mais',
            color: 'verde',
          },
          {
            label: 'Views por post',
            value: mean === null ? '–' : short(Math.round(mean)),
            note: `Média de ${counted.length} posts`,
            color: 'rosa',
          },
          {
            label: 'Posts publicados',
            value: String(mine.length),
            note: `Em ${networkLabel(net)}`,
            color: 'ambar',
          },
        ]}
      />
      {acc?.data.goal && n.followers !== null ? (
        <section className="wf-block">
          <div className="wf-block__head">
            <h2>Meta de seguidores</h2>
            <span>
              {n.followers.toLocaleString('pt-BR')} de {acc.data.goal.toLocaleString('pt-BR')}
            </span>
          </div>
          <Bar
            value={n.followers}
            max={acc.data.goal}
            color="lavanda"
            label={`Meta em ${networkLabel(net)}`}
          />
        </section>
      ) : null}
      <div className="wf-split2">
        <section className="wf-block">
          <div className="wf-block__head">
            <h2>Posts</h2>
            <div className="wf-pick" role="group" aria-label="Ordenar">
              <button type="button" aria-pressed={by === 'views'} onClick={() => setBy('views')}>
                Mais vistos
              </button>
              <button type="button" aria-pressed={by === 'dia'} onClick={() => setBy('dia')}>
                Mais novos
              </button>
            </div>
          </div>
          {list.length ? (
            <div className="wf-tablebox" tabIndex={0} role="region" aria-label="Posts publicados">
              <table className="wf-table2">
                <thead>
                  <tr>
                    <th scope="col">Post</th>
                    <th scope="col">Formato</th>
                    <th scope="col">Views</th>
                    <th scope="col">Interações</th>
                  </tr>
                </thead>
                <tbody>
                  {list.slice(0, 40).map((p) => {
                    const acts = (p.data.likes ?? 0) + (p.data.comments ?? 0);
                    return (
                      <tr key={p.id}>
                        <th scope="row">
                          <span>
                            <Dot
                              colors={colors}
                              item={item(p)}
                              name={p.data.title}
                              onPaint={(color) => void posts.change(p.id, { color })}
                            />
                            <button
                              type="button"
                              className="wf-lines__name"
                              onClick={() => setEdit({ id: p.id, ...p.data })}
                            >
                              {p.data.title}
                              <small>{p.data.day ? nearDay(p.data.day, now) : 'sem data'}</small>
                            </button>
                          </span>
                        </th>
                        <td>{formatLabel(p.data.format)}</td>
                        <td>{p.data.views === null ? 'digitar' : short(p.data.views)}</td>
                        <td>
                          {p.data.views && acts
                            ? `${((acts / p.data.views) * 100).toFixed(1).replace('.', ',')}%`
                            : '–'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>Nenhum post publicado nesta rede ainda.</Empty>
          )}
        </section>
        <div className="wf-stack">
          {group('O que funciona', found?.good ?? [], true)}
          {group('O que não funciona', found?.bad ?? [], false)}
        </div>
      </div>
      {account ? (
        <EditDialog
          title={`Conta no ${networkLabel(net)}`}
          onClose={() => setAccount(null)}
          onDelete={acc ? () => accounts.remove(acc.id) : undefined}
          onSave={async () => {
            if (!account.handle.trim()) return 'Escreva o nome da conta.';
            if (!/^https:\/\/\S+\.\S+/.test(account.url)) {
              return 'O endereço precisa começar com https://';
            }
            const goal = account.goal.replace(/[.\s]/g, '');
            if (goal && !/^\d{1,9}$/.test(goal)) return 'Na meta, escreva só algarismos.';
            const data = {
              network: net,
              handle: account.handle.trim(),
              url: account.url.trim(),
              goal: goal ? Number(goal) : null,
            };
            return acc ? accounts.change(acc.id, data) : !!(await accounts.add(data));
          }}
        >
          <F label="Nome da conta">
            <input
              className="wf-input"
              autoFocus
              placeholder="@"
              maxLength={60}
              value={account.handle}
              onChange={(e) => setAccount({ ...account, handle: e.target.value })}
            />
          </F>
          <F label="Meta de seguidores (opcional)">
            <input
              className="wf-input"
              inputMode="numeric"
              maxLength={12}
              value={account.goal}
              onChange={(e) => setAccount({ ...account, goal: e.target.value })}
            />
          </F>
          <F label="Endereço" wide>
            <input
              className="wf-input"
              type="url"
              maxLength={500}
              value={account.url}
              onChange={(e) => setAccount({ ...account, url: e.target.value })}
            />
          </F>
        </EditDialog>
      ) : null}
      {edit ? (
        <PostDialog
          draft={edit}
          posts={posts}
          google={google}
          say={say}
          onClose={() => setEdit(null)}
        />
      ) : null}
    </>
  );
}
