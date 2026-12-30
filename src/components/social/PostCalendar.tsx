'use client';

import Link from 'next/link';
import { useState } from 'react';
import { IconChevronLeft, IconChevronRight } from '@/components/ui/icons';
import { Bar } from '@/components/panel/bits';
import { ColorBar, Dot, Empty, NoticeLine, Tickets, useColors } from '@/components/panel/Colors';
import { useNotice, usePrefs, useRecords } from '@/components/panel/records';
import {
  addMonthKey,
  longDay,
  monthGrid,
  monthKeyOf,
  monthName,
  nearDay,
  weekday,
  WEEKDAYS,
  weekOf,
  cap,
} from '@/lib/panel/days';
import { occurrences } from '@/lib/personal/logic';
import type { Area, PersonalPrefs, PersonalRecordView } from '@/lib/personal/schema';
import { isPostCopy, late, nextStage } from '@/lib/social/logic';
import {
  FORMATS,
  formatLabel,
  NETWORKS,
  networkLabel,
  STAGES,
  stageLabel,
} from '@/lib/social/options';
import type { SocialItemView } from '@/lib/social/numbers';
import type { SocialData, SocialRecord } from '@/lib/social/schema';
import { useGoogle } from '../personal/google-events';
import { PostDialog, type PostDraft } from './PostDialog';

type Post = SocialRecord<'post'>;
/** kept in this page's settings when the person's own agenda is left out */
const MINE = 'minha-agenda';
const VIEWS = [
  ['mes', 'Mês'],
  ['etapas', 'Etapas'],
  ['lista', 'Lista'],
] as const;

export function PostCalendar({
  now,
  prefs: initialPrefs,
  posts: initial,
  items,
  events,
  areas,
  google,
}: {
  now: string;
  prefs: PersonalPrefs;
  posts: Post[];
  /** what the networks tell of the ones already up */
  items: SocialItemView[];
  /** the person's own appointments: only they get them */
  events: PersonalRecordView<'event'>[];
  areas: Area[];
  google: boolean;
}) {
  const { page, setPage } = usePrefs(initialPrefs, 'calendario');
  const { notice, say, fail } = useNotice();
  const posts = useRecords<SocialData<'post'>>('social/post', initial, fail);
  const [view, setView] = useState<(typeof VIEWS)[number][0]>('mes');
  const [month, setMonth] = useState(monthKeyOf(now));
  const [edit, setEdit] = useState<PostDraft | null>(null);
  const colors = useColors(
    [
      { id: 'etapa', label: 'Etapa', values: [...STAGES] },
      { id: 'rede', label: 'Rede', values: [...NETWORKS] },
      { id: 'formato', label: 'Formato', values: [...FORMATS] },
    ],
    page,
    setPage,
  );
  const item = (p: Post) => ({
    color: p.data.color,
    tags: { etapa: p.data.stage, rede: p.data.networks[0] ?? null, formato: p.data.format },
  });
  const paint = (p: Post) =>
    void posts.change(p.id, { color: p.data.color === colors.tint ? null : colors.tint });
  const press = (p: Post) => (colors.manual ? paint(p) : setEdit({ id: p.id, ...p.data }));

  const sorted = [...posts.list].sort(
    (a, b) =>
      (a.data.day ?? '9999').localeCompare(b.data.day ?? '9999') ||
      (a.data.time ?? '').localeCompare(b.data.time ?? ''),
  );
  const inMonth = sorted.filter((p) => p.data.day && monthKeyOf(p.data.day) === month);
  const week = weekOf(now);
  const thisWeek = sorted.filter(
    (p) => p.data.day && p.data.day >= week[0]! && p.data.day <= week[6]!,
  );
  const soon = late(posts.list, now);
  const painted = posts.list.filter((p) => p.data.color);
  const days = monthGrid(`${month}-01`);

  // the person's own agenda, between the posts: theirs alone, and changed in "Vida pessoal"
  const showMine = !(page.hidden ?? []).includes(MINE);
  const gcal = useGoogle({
    connected: google,
    from: days[0]!,
    to: days.at(-1)!,
    paused: !showMine || view !== 'mes',
    fail,
  });
  const mine = !showMine
    ? []
    : [
        ...occurrences(events, days[0]!, days.at(-1)!).map((e) => ({
          key: `${e.id}:${e.on}`,
          title: e.data.title,
          day: e.on,
          time: e.data.start,
          color: e.data.color ?? areas.find((a) => a.id === e.data.area)?.color ?? 'claro',
        })),
        ...gcal.events
          .filter((e) => !isPostCopy(e, posts.list))
          .map((e) => ({
            key: `g:${e.calendarId}:${e.id}:${e.day}`,
            title: e.title,
            day: e.day,
            time: e.start,
            color: 'claro' as const,
          })),
      ];
  /** a day of the month: the posts and the person's own, by the hour */
  const dayItems = (d: string) =>
    [
      ...sorted
        .filter((p) => p.data.day === d)
        .map((p) => ({ key: p.id, time: p.data.time, body: chip(p) })),
      ...mine
        .filter((m) => m.day === d)
        .map((m) => ({
          key: m.key,
          time: m.time,
          body: (
            <Link
              href={`/admin/vida-agenda?dia=${m.day}`}
              prefetch={false}
              className="wf-ev wf-ev--mine"
              data-cor={m.color}
              title={m.title}
            >
              {m.time ? <b>{m.time} </b> : null}
              {m.title}
              <span className="sr-only">, na sua agenda</span>
            </Link>
          ),
        })),
    ].sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
  const when = (p: Post) =>
    p.data.day ? `${nearDay(p.data.day, now)}${p.data.time ? `, ${p.data.time}` : ''}` : 'sem data';
  const chip = (p: Post) => (
    <button
      type="button"
      className="wf-ev"
      data-cor={colors.colorOf(item(p))}
      title={p.data.title}
      onClick={() => press(p)}
    >
      {p.data.time ? <b>{p.data.time} </b> : null}
      {p.data.title}
    </button>
  );
  const mix = FORMATS.map((f) => ({
    ...f,
    n: inMonth.filter((p) => p.data.format === f.id).length,
  })).filter((f) => f.n);

  return (
    <>
      <div className="wf-bar">
        <p className="wf-muted">Cada post, da ideia até ir ao ar.</p>
        <div className="wf-bar__end">
          <button
            type="button"
            className="wf-btn wf-btn--neon wf-btn--sm"
            onClick={() => setEdit({})}
          >
            Novo post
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
            label: 'Nesta semana',
            value: String(thisWeek.length),
            note: thisWeek.length === 1 ? 'post marcado' : 'posts marcados',
            color: 'rosa',
          },
          {
            label: 'Em produção',
            value: String(
              posts.list.filter((p) => ['gravar', 'editar', 'revisar'].includes(p.data.stage))
                .length,
            ),
            note: 'gravar, editar ou revisar',
            color: 'azul',
          },
          {
            label: 'Prontos',
            value: String(posts.list.filter((p) => p.data.stage === 'agendado').length),
            note: 'esperando o dia',
            color: 'lavanda',
          },
          {
            label: 'Publicados no mês',
            value: String(inMonth.filter((p) => p.data.stage === 'publicado').length),
            note: monthName(month),
            color: 'verde',
          },
        ]}
      />
      <section className="wf-block" aria-label="Posts">
        <div className="wf-bar">
          <div className="wf-pick" role="group" aria-label="Ver em">
            {VIEWS.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>
                {label}
              </button>
            ))}
          </div>
          {view === 'etapas' ? null : (
            <div className="wf-month__nav">
              <button
                type="button"
                aria-label="Mês anterior"
                onClick={() => setMonth(addMonthKey(month, -1))}
              >
                <IconChevronLeft className="wf-ico" />
              </button>
              <h2 aria-live="polite">{monthName(month)}</h2>
              <button
                type="button"
                aria-label="Próximo mês"
                onClick={() => setMonth(addMonthKey(month, 1))}
              >
                <IconChevronRight className="wf-ico" />
              </button>
            </div>
          )}
        </div>

        {view === 'mes' ? (
          <>
            <label className="wf-f--check">
              <input
                type="checkbox"
                checked={showMine}
                onChange={(e) =>
                  setPage({
                    hidden: [
                      ...(page.hidden ?? []).filter((x) => x !== MINE),
                      ...(e.target.checked ? [] : [MINE]),
                    ],
                  })
                }
              />
              Mostrar a minha agenda (só você vê)
            </label>
            <ol className="wf-dlist">
              {days
                .filter((d) => monthKeyOf(d) === month && dayItems(d).length)
                .map((d) => (
                  <li key={d} aria-current={d === now ? 'date' : undefined}>
                    <h3>{cap(longDay(d))}</h3>
                    <ul>
                      {dayItems(d).map((i) => (
                        <li key={i.key}>{i.body}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              {inMonth.length ? null : <li>Nenhum post neste mês.</li>}
            </ol>
            <div className="wf-month--life">
              <div className="wf-month__week" aria-hidden="true">
                {days.slice(0, 7).map((d) => (
                  <span key={d}>{WEEKDAYS[weekday(d)]}</span>
                ))}
              </div>
              <ol className="wf-month__grid">
                {days.map((d) => {
                  const list = dayItems(d);
                  return (
                    <li
                      key={d}
                      className={`wf-month__day${monthKeyOf(d) === month ? '' : ' is-out'}`}
                      aria-current={d === now ? 'date' : undefined}
                    >
                      <button
                        type="button"
                        className="wf-month__open"
                        aria-label={`Novo post em ${longDay(d)}`}
                        onClick={() => setEdit({ day: d })}
                      >
                        {Number(d.slice(8))}
                      </button>
                      <ul>
                        {list.map((i) => (
                          <li key={i.key}>{i.body}</li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ol>
            </div>
          </>
        ) : view === 'etapas' ? (
          <div className="wf-tasks wf-stages" tabIndex={0} role="region" aria-label="Etapas">
            <div className="wf-tasks__cols">
              {STAGES.map((s) => {
                const list = (s.id === 'publicado' ? [...sorted].reverse() : sorted)
                  .filter((p) => p.data.stage === s.id)
                  .slice(0, 30);
                return (
                  <section key={s.id} aria-label={s.label}>
                    <h3>
                      {s.label} <small>{list.length}</small>
                    </h3>
                    {list.length ? (
                      <ul>
                        {list.map((p) => {
                          const next = nextStage(p.data.stage);
                          return (
                            <li key={p.id} data-cor={colors.colorOf(item(p))}>
                              <button
                                type="button"
                                className="wf-tasks__name"
                                onClick={() => press(p)}
                              >
                                {p.data.title}
                                <small>
                                  {when(p)}, {formatLabel(p.data.format).toLowerCase()}
                                </small>
                              </button>
                              {next ? (
                                <button
                                  type="button"
                                  className="wf-tasks__pass"
                                  aria-label={`Passar para ${stageLabel(next)}: ${p.data.title}`}
                                  title={`Passar para ${stageLabel(next)}`}
                                  onClick={() => {
                                    // these two need a day: the window asks for it
                                    if (!p.data.day && ['agendado', 'publicado'].includes(next)) {
                                      setEdit({ id: p.id, ...p.data, stage: next });
                                    } else void posts.change(p.id, { stage: next });
                                  }}
                                >
                                  <IconChevronRight className="wf-ico" />
                                </button>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <Empty>Nada aqui.</Empty>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        ) : inMonth.length ? (
          <div className="wf-tablebox" tabIndex={0} role="region" aria-label="Lista de posts">
            <table className="wf-table2">
              <thead>
                <tr>
                  <th scope="col">Post</th>
                  <th scope="col">Etapa</th>
                  <th scope="col">Formato</th>
                  <th scope="col">Redes</th>
                  <th scope="col">Dia</th>
                </tr>
              </thead>
              <tbody>
                {inMonth.map((p) => (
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
                        </button>
                      </span>
                    </th>
                    <td>{stageLabel(p.data.stage)}</td>
                    <td>{formatLabel(p.data.format)}</td>
                    <td>{p.data.networks.map(networkLabel).join(', ') || 'Nenhuma'}</td>
                    <td>{when(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>Nenhum post neste mês.</Empty>
        )}
      </section>

      <div className="wf-blocks">
        <section className="wf-block is-wide">
          <div className="wf-block__head">
            <h2>Pedem atenção</h2>
          </div>
          {soon.length ? (
            <ul className="wf-lines">
              {soon.slice(0, 6).map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    className="wf-lines__name"
                    onClick={() => setEdit({ id: p.id, ...p.data })}
                  >
                    {p.data.title}
                    <small>
                      {p.data.day! < now ? 'Era para' : 'Sai'} {when(p)}, e ainda está em{' '}
                      {stageLabel(p.data.stage).toLowerCase()}
                    </small>
                  </button>
                  <Link
                    href={`/admin/criar-post?post=${p.id}`}
                    className="wf-btn wf-btn--ghost wf-btn--sm"
                  >
                    Escrever
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Tudo pronto para os próximos dias.</Empty>
          )}
        </section>
        <section className="wf-block">
          <div className="wf-block__head">
            <h2>Mistura do mês</h2>
          </div>
          {mix.length ? (
            <ul className="wf-share">
              {mix.map((f) => (
                <li key={f.id}>
                  <span>{f.label}</span>
                  <Bar
                    value={f.n}
                    max={inMonth.length}
                    color="lavanda"
                    label={`${f.label}: ${f.n} de ${inMonth.length}`}
                  />
                  <b>{f.n}</b>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Aparece quando houver posts no mês.</Empty>
          )}
        </section>
      </div>
      {edit ? (
        <PostDialog
          draft={edit}
          posts={posts}
          up={edit.id ? items.filter((i) => i.postId === edit.id) : []}
          google={google}
          say={say}
          onClose={() => setEdit(null)}
        />
      ) : null}
    </>
  );
}
