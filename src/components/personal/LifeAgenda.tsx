'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { IconChevronLeft, IconChevronRight } from '@/components/ui/icons';
import { ColorBar, NoticeLine, useColors } from '@/components/panel/Colors';
import { EditDialog, F } from '@/components/panel/EditDialog';
import { useNotice, usePrefs, useRecords } from '@/components/panel/records';
import type { ColorDimension, ColorId } from '@/lib/panel/colors';
import {
  addDays,
  addMonths,
  cap,
  dayMonth,
  isWeekend,
  longDay,
  minutesOf,
  monthGrid,
  monthKeyOf,
  monthName,
  timeNow,
  weekday,
  WEEKDAYS,
  weekOf,
} from '@/lib/panel/days';
import { adminFetch } from '@/lib/passkey-client';
import type { GoogleEventView } from '@/lib/personal/google';
import { placeDay, rowOf, timeAt } from '@/lib/personal/grid';
import { billsOf, occurrences } from '@/lib/personal/logic';
import type {
  Area,
  PersonalData,
  PersonalPrefs,
  PersonalRecordView,
  Repeat,
} from '@/lib/personal/schema';
import { isPostCopy } from '@/lib/social/logic';
import type { SocialData, SocialRecord } from '@/lib/social/schema';
import { PostDialog, type PostDraft } from '../social/PostDialog';
import { AgendaTasks } from './AgendaTasks';
import { useGoogle } from './google-events';

/** Something of the site on the calendar (a live, a post): shown, and changed in its own page. */
export type SiteEvent = {
  key: string;
  title: string;
  day: string;
  start: string | null;
  end: string | null;
  href: string;
};

type Item = {
  key: string;
  title: string;
  day: string;
  start: string | null;
  end: string | null;
  tags: Record<string, string | null>;
  color: ColorId | null;
  open:
    | { kind: 'own'; id: string }
    | { kind: 'post'; id: string }
    | { kind: 'google'; event: GoogleEventView }
    | { href: string };
};

type Draft = {
  title: string;
  allDay: boolean;
  day: string;
  start: string;
  end: string;
  /** an area's id, or a Google calendar's ("g0") */
  where: string;
  priority: PersonalData<'event'>['priority'];
  repeat: PersonalData<'event'>['repeat'];
  until: string;
  note: string;
  id?: string;
  google?: GoogleEventView;
  /** deleting a Google event that repeats takes every day of it */
  every?: boolean;
};

const newDraft = (day: string, where: string, start = '14:00'): Draft => ({
  title: '',
  allDay: false,
  day,
  start,
  end: '',
  where,
  priority: 'media',
  repeat: 'nunca',
  until: '',
  note: '',
});

const PRIORITY = [
  { id: 'alta', label: 'Alta', color: 'coral' },
  { id: 'media', label: 'Média', color: 'lavanda' },
  { id: 'baixa', label: 'Baixa', color: 'azul' },
] as const;
const GOOGLE_COLORS: ColorId[] = ['agua', 'lima', 'coral', 'claro', 'azul', 'rosa'];
const byTime = (a: Item, b: Item) => (a.start ?? '').localeCompare(b.start ?? '');
/** the posts' line among the calendars; an area's own id never starts with "_" */
const POSTS = '_posts';
const GOOGLE_SAYS: Record<string, { ok: boolean; text: string }> = {
  ligado: { ok: true, text: 'Google Calendário ligado.' },
  cancelado: { ok: false, text: 'Você cancelou no Google. Nada foi ligado.' },
  expirado: { ok: false, text: 'O pedido ao Google expirou. Tente de novo.' },
  incompleto: {
    ok: false,
    text: 'Faltou marcar uma das permissões no Google. Ligue de novo e deixe as duas marcadas.',
  },
  falha: { ok: false, text: 'O Google não liberou agora. Tente de novo em instantes.' },
};

export function LifeAgenda({
  now,
  time,
  areas,
  prefs: initialPrefs,
  events: initialEvents,
  bills,
  site,
  tasks: initialTasks,
  posts: initialPosts,
  google,
  said,
  create,
  day,
}: {
  now: string;
  time: string;
  areas: Area[];
  prefs: PersonalPrefs;
  events: PersonalRecordView<'event'>[];
  bills: PersonalRecordView<'bill'>[];
  site: SiteEvent[];
  tasks: PersonalRecordView<'task'>[];
  /** the posts of "Redes sociais"; null for who doesn't see that area */
  posts: SocialRecord<'post'>[] | null;
  google: { configured: boolean; connected: boolean };
  /** what the way back from Google says */
  said: string | null;
  /** "Criar › Compromisso" opens the form */
  create: boolean;
  /** the day to open on (from another calendar) */
  day: string | null;
}) {
  const { prefs, page, setPage, set } = usePrefs(initialPrefs, 'agenda');
  const { notice, say, fail, clear } = useNotice();
  const events = useRecords<PersonalData<'event'>>('personal/event', initialEvents, fail);
  const tasks = useRecords<PersonalData<'task'>>('personal/task', initialTasks, fail);
  const posts = useRecords<SocialData<'post'>>('social/post', initialPosts ?? [], fail);
  const cal = prefs.calendar ?? {};
  const view = cal.view ?? 'semana';
  const weekends = cal.weekends ?? true;
  const sunday = cal.sunday ?? false;
  const startHour = cal.startHour ?? 7;
  const height = cal.height ?? 'm';
  const hidden = cal.hiddenAreas ?? [];
  const setCal = (patch: NonNullable<PersonalPrefs['calendar']>) =>
    set({ calendar: { ...cal, ...patch } });

  const [at, setAt] = useState(day ?? now);
  const [draft, setDraft] = useState<Draft | null>(create ? newDraft(now, areas[0]!.id) : null);
  const [clockNow, setClock] = useState(time);
  const [post, setPost] = useState<PostDraft | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setClock(timeNow()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const days =
    view === 'dia'
      ? [at]
      : (view === 'mes' ? monthGrid(at, sunday) : weekOf(at, sunday)).filter(
          (d) => weekends || !isWeekend(d),
        );
  const from = days[0]!;
  const to = days.at(-1)!;

  const gcal = useGoogle({ connected: google.connected, from, to, fail });
  const calendars = gcal.calendars.map((c, i) => ({
    ref: `g${i}`,
    ...c,
    color: GOOGLE_COLORS[i % GOOGLE_COLORS.length]!,
  }));
  const dims: ColorDimension[] = [
    {
      id: 'area',
      label: 'Calendário',
      values: [
        ...areas,
        ...(initialPosts ? [{ id: POSTS, label: 'Redes sociais', color: 'coral' as const }] : []),
        ...calendars.map((c) => ({ id: c.ref, label: c.label, color: c.color })),
      ],
    },
    { id: 'prioridade', label: 'Prioridade', values: [...PRIORITY] },
  ];
  const colors = useColors(dims, page, setPage);

  const listItems = (): Item[] => {
    const own: Item[] = occurrences(events.list, from, to).map((e) => ({
      key: `${e.id}:${e.on}`,
      title: e.data.title,
      day: e.on,
      start: e.data.start,
      end: e.data.end,
      color: e.data.color,
      tags: { area: e.data.area, prioridade: e.data.priority },
      open: { kind: 'own', id: e.id },
    }));
    const months = [...new Set([monthKeyOf(from), monthKeyOf(to), monthKeyOf(at)])];
    const due: Item[] = months
      .flatMap((m) => billsOf(bills, m, now))
      .filter((b) => b.due >= from && b.due <= to)
      .map((b) => ({
        key: `bill:${b.bill.id}:${b.due}`,
        title: b.paid ? `${b.bill.data.title} (pago)` : b.bill.data.title,
        day: b.due,
        start: null,
        end: null,
        color: null,
        tags: { area: 'contas', prioridade: b.paid ? 'baixa' : 'alta' },
        open: { href: '/admin/financas' },
      }));
    const wiski: Item[] = site
      .filter((s) => s.day >= from && s.day <= to)
      .map((s) => ({
        ...s,
        color: null,
        tags: { area: 'wiski', prioridade: 'alta' },
        open: { href: s.href },
      }));
    const social: Item[] = posts.list
      .filter((p) => p.data.day && p.data.day >= from && p.data.day <= to)
      .map((p) => ({
        key: `post:${p.id}`,
        title: `Post: ${p.data.title}`,
        day: p.data.day!,
        start: p.data.time,
        end: null,
        color: null,
        tags: { area: POSTS, prioridade: 'media' },
        open: { kind: 'post', id: p.id },
      }));
    const theirs: Item[] = gcal.events
      .filter((e) => e.day >= from && e.day <= to && !isPostCopy(e, posts.list))
      .map((e) => ({
        key: `g:${e.calendarId}:${e.id}:${e.day}`,
        title: e.title,
        day: e.day,
        start: e.start,
        end: e.end,
        color: null,
        tags: {
          area: `g${gcal.calendars.findIndex((c) => c.id === e.calendarId)}`,
          prioridade: 'media',
        },
        open: { kind: 'google', event: e },
      }));
    return [...own, ...theirs, ...social, ...wiski, ...due].filter(
      (i) => !hidden.includes(i.tags.area!),
    );
  };
  const items = listItems();

  const move = (n: number) =>
    setAt(
      view === 'mes'
        ? addMonths(`${monthKeyOf(at)}-01`, n)
        : addDays(at, view === 'dia' ? n : 7 * n),
    );
  const title =
    view === 'mes'
      ? monthName(at)
      : view === 'dia'
        ? cap(longDay(at))
        : monthKeyOf(from) === monthKeyOf(to)
          ? `${Number(from.slice(8))} a ${dayMonth(to)}`
          : `${dayMonth(from)} a ${dayMonth(to)}`;

  const blank = (day: string, start?: string): Draft =>
    newDraft(day, calendars[0]?.ref ?? areas[0]!.id, start);

  function open(i: Item) {
    if ('href' in i.open) return;
    if (i.open.kind === 'post') {
      const p = posts.list.find((x) => x.id === (i.open as { id: string }).id);
      if (p) setPost({ id: p.id, ...p.data });
      return;
    }
    if (i.open.kind === 'google') {
      const e = i.open.event;
      setDraft({
        ...blank(e.day),
        title: e.title,
        allDay: !e.start,
        start: e.start ?? '14:00',
        end: e.end ?? '',
        where: i.tags.area!,
        google: e,
      });
      return;
    }
    const id = i.open.id;
    const e = events.list.find((x) => x.id === id);
    if (!e) return;
    setDraft({
      ...e.data,
      id,
      allDay: !e.data.start,
      start: e.data.start ?? '14:00',
      end: e.data.end ?? '',
      where: e.data.area,
      until: e.data.until ?? '',
    });
  }

  async function saveDraft(d: Draft): Promise<boolean | string> {
    clear();
    if (!d.title.trim()) return 'Dê um nome ao compromisso.';
    if (!d.day) return 'Escolha o dia.';
    if (!d.allDay && !d.start) return 'Escolha a hora, ou marque “O dia todo”.';
    const start = d.allDay ? null : d.start;
    const end = d.allDay || !d.end ? null : d.end;
    if (start && end && minutesOf(end) <= minutesOf(start)) {
      return 'O fim precisa ser depois do começo.';
    }
    const until = d.repeat === 'nunca' || !d.until ? null : d.until;
    if (until && until < d.day) return 'O último dia precisa ser depois do primeiro.';
    const target = calendars.find((c) => c.ref === d.where);
    if (target) {
      const r = await adminFetch('/api/v1/admin/personal-calendar', {
        method: d.google ? 'PATCH' : 'POST',
        body: {
          calendarId: d.google?.calendarId ?? target.id,
          ...(d.google ? { eventId: d.google.id } : {}),
          title: d.title,
          day: d.day,
          start,
          end,
          ...(d.google ? {} : { note: d.note, repeat: d.repeat, until }),
        },
      });
      if (!r.ok) return r.problem.errors?.[0]?.message ?? r.problem.detail;
      gcal.reload();
      say(d.google ? 'Mudou no Google também.' : 'Marcado no Google Calendário.');
      return true;
    }
    const data: Partial<PersonalData<'event'>> = {
      title: d.title,
      day: d.day,
      start,
      end,
      area: d.where,
      priority: d.priority,
      repeat: d.repeat,
      until,
      note: d.note,
    };
    const ok = d.id ? await events.change(d.id, data) : !!(await events.add(data));
    if (ok) {
      setAt(d.day);
      say(d.id ? 'Compromisso salvo.' : 'Marcado.');
    }
    return ok;
  }

  async function deleteDraft(d: Draft): Promise<boolean> {
    if (d.google) {
      const r = await adminFetch('/api/v1/admin/personal-calendar', {
        method: 'DELETE',
        body: {
          calendarId: d.google.calendarId,
          eventId: (d.every && d.google.series) || d.google.id,
        },
      });
      if (!r.ok) return false;
      gcal.reload();
      return true;
    }
    return d.id ? events.remove(d.id) : false;
  }

  const chip = (i: Item, withTime: boolean) => {
    const label = (
      <>
        {withTime && i.start ? <b>{i.start} </b> : null}
        {i.title}
      </>
    );
    const cor = colors.colorOf(i);
    if ('href' in i.open) {
      return (
        <Link href={i.open.href} prefetch={false} className="wf-ev" data-cor={cor} title={i.title}>
          {label}
        </Link>
      );
    }
    const own = i.open.kind === 'own' ? i.open.id : null;
    return (
      <button
        type="button"
        className="wf-ev"
        data-cor={cor}
        title={i.title}
        onClick={() => {
          if (colors.manual && own) {
            void events.change(own, { color: i.color === colors.tint ? null : colors.tint });
          } else open(i);
        }}
      >
        {label}
      </button>
    );
  };

  const painted = events.list.filter((e) => e.data.color);
  const inGoogle = !!draft && calendars.some((c) => c.ref === draft.where);
  const hours = Array.from(
    { length: Math.ceil((24 - startHour) / 2) },
    (_, i) => startHour + i * 2,
  );
  const nowRow = rowOf(clockNow, startHour);

  return (
    <>
      <div className="wf-bar">
        <div className="wf-month__nav">
          <button type="button" aria-label="Antes" onClick={() => move(-1)}>
            <IconChevronLeft className="wf-ico" />
          </button>
          <h2 aria-live="polite">{title}</h2>
          <button type="button" aria-label="Depois" onClick={() => move(1)}>
            <IconChevronRight className="wf-ico" />
          </button>
          {days.includes(now) ? null : (
            <button type="button" className="wf-month__today" onClick={() => setAt(now)}>
              Hoje
            </button>
          )}
        </div>
        <div className="wf-bar__end">
          <div className="wf-pick" role="group" aria-label="Ver por">
            {(['dia', 'semana', 'mes'] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setCal({ view: v })}
              >
                {v === 'dia' ? 'Dia' : v === 'semana' ? 'Semana' : 'Mês'}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="wf-btn wf-btn--neon wf-btn--sm"
            onClick={() => setDraft(blank(view === 'mes' ? now : at))}
          >
            Marcar compromisso
          </button>
        </div>
      </div>
      <ColorBar
        colors={colors}
        painted={painted.length}
        onClear={() => painted.forEach((e) => void events.change(e.id, { color: null }))}
      />
      <NoticeLine notice={notice ?? (said ? (GOOGLE_SAYS[said] ?? null) : null)} />

      <div className="wf-life">
        {view === 'dia' ? null : (
          // a phone's week and month: the days as a list (the grids are hidden there)
          <ol className="wf-dlist">
            {days
              .filter((d) => view === 'semana' || monthKeyOf(d) === monthKeyOf(at))
              .map((d) => ({ d, list: items.filter((i) => i.day === d).sort(byTime) }))
              .filter((x) => view === 'semana' || x.list.length)
              .map(({ d, list }) => (
                <li key={d} aria-current={d === now ? 'date' : undefined}>
                  <h3>
                    {cap(longDay(d))}
                    <button
                      type="button"
                      className="wf-linkbtn"
                      aria-label={`Marcar em ${longDay(d)}`}
                      onClick={() => setDraft(blank(d))}
                    >
                      Marcar
                    </button>
                  </h3>
                  {list.length ? (
                    <ul>
                      {list.map((i) => (
                        <li key={i.key}>{chip(i, true)}</li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            {view === 'mes' && !items.some((i) => monthKeyOf(i.day) === monthKeyOf(at)) ? (
              <li>Nada marcado neste mês.</li>
            ) : null}
          </ol>
        )}
        {view === 'mes' ? (
          <div className="wf-month wf-month--life" data-days={weekends ? 7 : 5}>
            <div className="wf-month__week" aria-hidden="true">
              {days.slice(0, weekends ? 7 : 5).map((d) => (
                <span key={d}>{WEEKDAYS[weekday(d)]}</span>
              ))}
            </div>
            <ol className="wf-month__grid">
              {days.map((d) => {
                const list = items.filter((i) => i.day === d).sort(byTime);
                const out = monthKeyOf(d) !== monthKeyOf(at);
                return (
                  <li
                    key={d}
                    className={`wf-month__day${out ? ' is-out' : ''}${list.length ? '' : ' is-empty'}`}
                    aria-current={d === now ? 'date' : undefined}
                  >
                    <button
                      type="button"
                      className="wf-month__open"
                      aria-label={`Abrir ${longDay(d)}`}
                      onClick={() => {
                        setAt(d);
                        setCal({ view: 'dia' });
                      }}
                    >
                      {Number(d.slice(8))}
                    </button>
                    <ul>
                      {list.slice(0, 3).map((i) => (
                        <li key={i.key}>{chip(i, true)}</li>
                      ))}
                      {list.length > 3 ? (
                        <li className="wf-month__more">mais {list.length - 3}</li>
                      ) : null}
                    </ul>
                  </li>
                );
              })}
            </ol>
          </div>
        ) : (
          <div className="wf-week" data-days={days.length} data-h={height} data-from={startHour}>
            <div className="wf-week__corner" aria-hidden="true" />
            {days.map((d) => (
              <div key={d} className="wf-week__head" aria-current={d === now ? 'date' : undefined}>
                <span>{d === now ? 'Hoje' : WEEKDAYS[weekday(d)]}</span>
                <b>{Number(d.slice(8))}</b>
              </div>
            ))}
            <div className="wf-week__allname" aria-hidden="true">
              dia todo
            </div>
            {days.map((d) => (
              <ul key={d} className="wf-week__all" aria-label={`${longDay(d)}, o dia todo`}>
                {items
                  .filter((i) => i.day === d && !i.start)
                  .map((i) => (
                    <li key={i.key}>{chip(i, false)}</li>
                  ))}
              </ul>
            ))}
            <div className="wf-week__hours" aria-hidden="true">
              {hours.map((h) => (
                <span key={h} className={`wf-r${(h - startHour) * 4 + 1}`}>
                  {h} h
                </span>
              ))}
            </div>
            {days.map((d) => {
              const placed = placeDay(
                items.filter((i): i is Item & { start: string } => i.day === d && !!i.start),
                startHour,
              );
              return (
                // the empty space is a shortcut; "Marcar compromisso" does the same by keyboard
                <ul
                  key={d}
                  className={d === now ? 'wf-week__day is-today' : 'wf-week__day'}
                  aria-label={longDay(d)}
                  onClick={(e) => {
                    if (e.target !== e.currentTarget) return;
                    const box = e.currentTarget.getBoundingClientRect();
                    setDraft(blank(d, timeAt((e.clientY - box.top) / box.height, startHour)));
                  }}
                >
                  {placed.map((p) => (
                    <li
                      key={p.item.key}
                      className={`wf-r${p.row} wf-s${p.span}`}
                      data-lane={p.lane}
                      data-lanes={p.lanes}
                    >
                      {chip(p.item, p.span >= 3)}
                    </li>
                  ))}
                  {d === now && nowRow ? (
                    <li className={`wf-week__now wf-r${nowRow}`} aria-hidden="true" />
                  ) : null}
                </ul>
              );
            })}
          </div>
        )}

        <aside className="wf-life__side">
          <section className="wf-block">
            <div className="wf-block__head">
              <h2>Google Calendário</h2>
            </div>
            {gcal.connected ? (
              <>
                <p className="wf-muted text-sm" aria-live="polite">
                  {gcal.loading
                    ? 'Lendo os seus calendários…'
                    : 'Ligado. O que você marca em um calendário do Google aparece no celular, e o que marca no celular aparece aqui.'}
                </p>
                <button
                  type="button"
                  className="wf-btn wf-btn--ghost wf-btn--sm"
                  onClick={() =>
                    void adminFetch('/api/v1/admin/personal-calendar/connection', {
                      method: 'DELETE',
                    }).then((r) => {
                      if (r.ok) {
                        gcal.off();
                        say('Google Calendário desligado. Nada foi apagado do Google.');
                      } else fail(r.problem.detail);
                    })
                  }
                >
                  Desligar
                </button>
              </>
            ) : (
              <>
                <p className="wf-muted text-sm">
                  Ainda não ligado. Ao ligar, os seus calendários entram com nome e cor. Só você vê,
                  e nada do Google fica guardado no site.
                </p>
                {google.configured ? (
                  <a
                    href="/api/auth/google/calendar/start"
                    className="wf-btn wf-btn--neon wf-btn--sm"
                  >
                    Ligar a minha conta
                  </a>
                ) : (
                  <p className="wf-empty">O login do Google não está configurado neste servidor.</p>
                )}
              </>
            )}
          </section>
          <AgendaTasks tasks={tasks} areas={areas} colors={colors} now={now} />
          <section className="wf-block">
            <div className="wf-block__head">
              <h2>Personalizar</h2>
            </div>
            <fieldset className="wf-checks">
              <legend>Mostrar</legend>
              {[
                ...areas.map((a) => ({ ref: a.id, label: a.label })),
                ...(initialPosts ? [{ ref: POSTS, label: 'Redes sociais' }] : []),
                ...calendars,
              ].map((a) => (
                <label key={a.ref}>
                  <input
                    type="checkbox"
                    checked={!hidden.includes(a.ref)}
                    onChange={(e) =>
                      setCal({
                        hiddenAreas: e.target.checked
                          ? hidden.filter((x) => x !== a.ref)
                          : [...hidden, a.ref],
                      })
                    }
                  />
                  {a.label}
                </label>
              ))}
              <label>
                <input
                  type="checkbox"
                  checked={weekends}
                  onChange={(e) => setCal({ weekends: e.target.checked })}
                />
                Fim de semana
              </label>
            </fieldset>
            <div className="wf-opt">
              <span>O dia começa às {startHour} h</span>
              <span>
                <button
                  type="button"
                  aria-label="Começar mais cedo"
                  disabled={startHour <= 0}
                  onClick={() => setCal({ startHour: startHour - 1 })}
                >
                  −
                </button>
                <button
                  type="button"
                  aria-label="Começar mais tarde"
                  disabled={startHour >= 14}
                  onClick={() => setCal({ startHour: startHour + 1 })}
                >
                  +
                </button>
              </span>
            </div>
            <div className="wf-opt">
              <span>A semana começa</span>
              <div className="wf-pick" role="group" aria-label="A semana começa">
                <button
                  type="button"
                  aria-pressed={!sunday}
                  onClick={() => setCal({ sunday: false })}
                >
                  Seg
                </button>
                <button
                  type="button"
                  aria-pressed={sunday}
                  onClick={() => setCal({ sunday: true })}
                >
                  Dom
                </button>
              </div>
            </div>
            <div className="wf-opt">
              <span>Altura</span>
              <div className="wf-pick" role="group" aria-label="Altura das horas">
                {(['p', 'm', 'g'] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={height === h}
                    onClick={() => setCal({ height: h })}
                  >
                    {h.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </aside>
      </div>

      {draft ? (
        <EditDialog
          title={draft.id || draft.google ? 'Compromisso' : 'Marcar compromisso'}
          save={draft.id || draft.google ? 'Salvar' : 'Marcar'}
          onSave={() => saveDraft(draft)}
          onDelete={draft.id || draft.google ? () => deleteDraft(draft) : undefined}
          onClose={() => setDraft(null)}
        >
          <F label="Nome" wide>
            <input
              className="wf-input"
              value={draft.title}
              maxLength={120}
              autoFocus
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </F>
          <F label="Dia">
            <input
              className="wf-input"
              type="date"
              value={draft.day}
              onChange={(e) => setDraft({ ...draft, day: e.target.value })}
            />
          </F>
          <label className="wf-f wf-f--check">
            <input
              type="checkbox"
              checked={draft.allDay}
              onChange={(e) => setDraft({ ...draft, allDay: e.target.checked })}
            />
            O dia todo
          </label>
          {draft.allDay ? null : (
            <>
              <F label="Começa">
                <input
                  className="wf-input"
                  type="time"
                  value={draft.start}
                  onChange={(e) => setDraft({ ...draft, start: e.target.value })}
                />
              </F>
              <F label="Termina (opcional)">
                <input
                  className="wf-input"
                  type="time"
                  value={draft.end}
                  onChange={(e) => setDraft({ ...draft, end: e.target.value })}
                />
              </F>
            </>
          )}
          {draft.google ? null : (
            <F label={calendars.length ? 'Calendário ou área' : 'Área'}>
              <select
                className="wf-input"
                value={draft.where}
                onChange={(e) => {
                  if (e.target.value !== POSTS) {
                    setDraft({ ...draft, where: e.target.value });
                    return;
                  }
                  // a post has its own window: it opens with what was already filled
                  setDraft(null);
                  setPost({
                    title: draft.title,
                    day: draft.day,
                    time: draft.allDay ? null : draft.start,
                  });
                }}
              >
                {calendars.length && !draft.id ? (
                  <optgroup label="No Google">
                    {calendars.map((c) => (
                      <option key={c.ref} value={c.ref}>
                        {c.label}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                <optgroup label="Só no painel">
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </optgroup>
                {initialPosts && !draft.id ? (
                  <optgroup label="Com a equipe">
                    <option value={POSTS}>Post, em Redes sociais</option>
                  </optgroup>
                ) : null}
              </select>
            </F>
          )}
          {draft.google ? null : (
            <>
              <F label="Repetir">
                <select
                  className="wf-input"
                  value={draft.repeat}
                  onChange={(e) => setDraft({ ...draft, repeat: e.target.value as Repeat })}
                >
                  <option value="nunca">Não repete</option>
                  <option value="dia">Todo dia</option>
                  <option value="semana">Toda semana</option>
                  <option value="mes">Todo mês</option>
                  <option value="ano">Todo ano</option>
                </select>
              </F>
              {draft.repeat === 'nunca' ? null : (
                <F label="Repetir até o dia">
                  <input
                    className="wf-input"
                    type="date"
                    min={draft.day}
                    value={draft.until}
                    onChange={(e) => setDraft({ ...draft, until: e.target.value })}
                  />
                </F>
              )}
              {inGoogle ? null : (
                <F label="Prioridade">
                  <select
                    className="wf-input"
                    value={draft.priority}
                    onChange={(e) =>
                      setDraft({ ...draft, priority: e.target.value as Draft['priority'] })
                    }
                  >
                    {PRIORITY.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                </F>
              )}
              {draft.repeat === 'nunca' ? null : (
                <p className="wf-f is-wide wf-muted text-sm">
                  {draft.until ? 'O último dia também conta.' : 'Sem um último dia, repete sempre.'}
                  {draft.id ? ' Mudar ou apagar vale para todos os dias.' : ''}
                </p>
              )}
            </>
          )}
          {draft.google?.series ? (
            <>
              <p className="wf-f is-wide wf-muted text-sm">
                Este compromisso se repete no Google. A mudança vale só para este dia.
              </p>
              <label className="wf-f--check is-wide">
                <input
                  type="checkbox"
                  checked={!!draft.every}
                  onChange={(e) => setDraft({ ...draft, every: e.target.checked })}
                />
                Ao apagar, tirar todos os dias da repetição
              </label>
            </>
          ) : null}
          {draft.google ? null : (
            <F label="Anotação (opcional)" wide>
              <textarea
                className="wf-input"
                rows={2}
                maxLength={600}
                value={draft.note}
                onChange={(e) => setDraft({ ...draft, note: e.target.value })}
              />
            </F>
          )}
        </EditDialog>
      ) : null}
      {post ? (
        <PostDialog
          draft={post}
          posts={posts}
          google={gcal.connected}
          say={(text) => {
            say(text);
            gcal.reload();
          }}
          onClose={() => setPost(null)}
        />
      ) : null}
    </>
  );
}
