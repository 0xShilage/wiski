'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Blocks, useEditing } from '@/components/panel/Blocks';
import { Bar, QuickAdd, Row } from '@/components/panel/bits';
import { ColorBar, Empty, NoticeLine, useColors } from '@/components/panel/Colors';
import { EditDialog, F } from '@/components/panel/EditDialog';
import { brl } from '@/components/panel/money';
import { useNotice, usePrefs, useRecords } from '@/components/panel/records';
import { IconCheck, IconClose } from '@/components/ui/icons';
import { cap, longDay, nearDay } from '@/lib/panel/days';
import { CITIES } from '@/lib/personal/cities';
import {
  byDue,
  habitWeek,
  occurrences,
  readQuick,
  taskGroup,
  taskShown,
  toggleDay,
  upcomingBills,
} from '@/lib/personal/logic';
import type { Area, PersonalData, PersonalPrefs, PersonalRecordView } from '@/lib/personal/schema';
import type { Weather } from '@/server/personal/weather';
import { AreasButton, areaDim, areaLabel } from './areas';
import type { SiteEvent } from './LifeAgenda';

const GROUP = {
  hoje: 'Hoje',
  semana: 'Esta semana',
  depois: 'Depois',
} as const;
const LINK_GROUP = { ver: 'Para ver depois', musica: 'Música', util: 'Atalhos' } as const;

export function LifeDay({
  now,
  hour,
  name,
  areas: initialAreas,
  prefs: initialPrefs,
  records,
  site,
  weather,
}: {
  now: string;
  hour: number;
  name: string | null;
  areas: Area[];
  prefs: PersonalPrefs;
  records: {
    event: PersonalRecordView<'event'>[];
    task: PersonalRecordView<'task'>[];
    bill: PersonalRecordView<'bill'>[];
    habit: PersonalRecordView<'habit'>[];
    link: PersonalRecordView<'link'>[];
  };
  site: SiteEvent[];
  weather: Weather | null;
}) {
  const router = useRouter();
  const { prefs, page, setPage, setNow } = usePrefs(initialPrefs, 'vida');
  const [areas, setAreas] = useState(initialAreas);
  const { notice, say, fail } = useNotice();
  const tasks = useRecords<PersonalData<'task'>>('personal/task', records.task, fail);
  const events = useRecords<PersonalData<'event'>>('personal/event', records.event, fail);
  const bills = useRecords<PersonalData<'bill'>>('personal/bill', records.bill, fail);
  const habits = useRecords<PersonalData<'habit'>>('personal/habit', records.habit, fail);
  const links = useRecords<PersonalData<'link'>>('personal/link', records.link, fail);
  const expenses = useRecords<PersonalData<'expense'>>('personal/expense', [], fail);
  const { editing, button } = useEditing();
  const [adding, setAdding] = useState<{
    title: string;
    url: string;
    group: keyof typeof LINK_GROUP;
  }>();

  const colors = useColors(
    [
      areaDim(areas),
      {
        id: 'prazo',
        label: 'Prazo',
        values: Object.entries(GROUP).map(([id, label]) => ({ id, label })),
      },
    ],
    page,
    setPage,
  );

  const today = occurrences(events.list, now, now);
  const siteToday = site.filter((s) => s.day === now);
  const shown = byDue(tasks.list)
    .filter((t) => taskShown(t.data, now) && taskGroup(t.data, now) !== 'depois')
    .slice(0, 8);
  const open = tasks.list.filter((t) => !t.data.done && taskGroup(t.data, now) === 'hoje').length;
  const due = upcomingBills(bills.list, now, 14);
  const next = due[0];
  const doneHabits = habits.list.filter((h) => h.data.days.includes(now)).length;
  const painted = [...tasks.list, ...events.list, ...bills.list, ...habits.list].filter(
    (r) => r.data.color,
  ).length;
  const city = CITIES.find((c) => c.id === prefs.city);

  async function quick(text: string) {
    const q = readQuick(text, now);
    if (!q) return false;
    if (q.kind === 'expense') {
      const ok = await expenses.add({ title: q.title, cents: q.cents, day: now });
      if (ok) say(`Guardado em Gastos: ${q.title}, ${brl(q.cents)}.`);
      return !!ok;
    }
    if (q.kind === 'event') {
      const ok = await events.add({
        title: q.title,
        day: q.day,
        start: q.start,
        area: areas[0]!.id,
      });
      if (ok) say(`Guardado na Agenda: ${nearDay(q.day, now)}, ${q.start}.`);
      return !!ok;
    }
    const ok = await tasks.add({ title: q.title, due: q.due, area: areas[0]!.id });
    if (ok)
      say(q.due ? `Guardado em Tarefas, para ${nearDay(q.due, now)}.` : 'Guardado em Tarefas.');
    return !!ok;
  }

  const agenda = [
    ...today.map((e) => ({ kind: 'own' as const, key: e.id, start: e.data.start, e })),
    ...siteToday.map((e) => ({ kind: 'site' as const, key: e.key, start: e.start, e })),
  ].sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));

  return (
    <>
      <div className="wf-letreiro">
        <p>
          {hour < 5 || hour >= 18 ? 'Boa noite' : hour < 12 ? 'Bom dia' : 'Boa tarde'}
          {name ? `, ${name}` : ''}
        </p>
        <span>{cap(longDay(now))}</span>
        <div className="wf-letreiro__end">
          <AreasButton areas={areas} setNow={setNow} onSaved={setAreas} />
          {button}
        </div>
      </div>
      <ColorBar
        colors={colors}
        painted={painted}
        onClear={() => {
          for (const rec of [tasks, events, bills, habits] as {
            list: { id: string; data: { color: unknown } }[];
            change: (id: string, p: { color: null }) => Promise<boolean>;
          }[]) {
            for (const r of rec.list) if (r.data.color) void rec.change(r.id, { color: null });
          }
        }}
      />
      <NoticeLine notice={notice} />
      <Blocks
        editing={editing}
        prefs={page}
        setPage={setPage}
        blocks={[
          {
            id: 'resumo',
            title: 'Resumo do dia',
            wide: true,
            body: (
              <>
                <p className="wf-block__big">
                  {agenda.length === 0
                    ? 'Nada marcado para hoje.'
                    : agenda.length === 1
                      ? '1 compromisso hoje.'
                      : `${agenda.length} compromissos hoje.`}{' '}
                  {open === 0
                    ? 'Nenhuma tarefa para hoje está aberta.'
                    : open === 1
                      ? 'Falta 1 tarefa.'
                      : `Faltam ${open} tarefas.`}{' '}
                  {next ? (
                    <>
                      {next.bill.data.title} {next.late ? 'venceu' : 'vence'}{' '}
                      {nearDay(next.due, now)}, <b>{brl(next.bill.data.cents)}</b>.
                    </>
                  ) : (
                    'Nenhuma conta nos próximos 14 dias.'
                  )}
                </p>
                <div className="wf-block__acts">
                  <Link href="/admin/vida-agenda" className="wf-btn wf-btn--neon wf-btn--sm">
                    Abrir a agenda
                  </Link>
                  <Link href="/admin/financas" className="wf-btn wf-btn--ghost wf-btn--sm">
                    Ver as contas
                  </Link>
                </div>
              </>
            ),
          },
          {
            id: 'nota',
            title: 'Anotar rápido',
            body: (
              <>
                <QuickAdd
                  label="Anotar rápido"
                  placeholder="Dentista quinta 14h"
                  max={160}
                  arrow
                  onAdd={quick}
                />
                <p className="wf-muted text-sm">
                  Com hora vira compromisso, com valor (Padaria 18,50) vira gasto. O resto vira
                  tarefa.
                </p>
              </>
            ),
          },
          {
            id: 'tarefas',
            title: 'Tarefas',
            extra: <Link href="/admin/rotina">Ver todas</Link>,
            body: shown.length ? (
              <ul className="wf-lines">
                {shown.map((t) => (
                  <Row
                    key={t.id}
                    colors={colors}
                    item={{
                      color: t.data.color,
                      tags: { area: t.data.area, prazo: taskGroup(t.data, now) },
                    }}
                    name={t.data.title}
                    sub={`${areaLabel(areas, t.data.area)}, ${t.data.due! < now ? 'atrasada, era ' : ''}${nearDay(t.data.due!, now)}`}
                    done={!!t.data.done}
                    onTick={() => void tasks.change(t.id, { done: t.data.done ? null : now })}
                    onPaint={(color) => void tasks.change(t.id, { color })}
                  />
                ))}
              </ul>
            ) : (
              <Empty>Nenhuma tarefa com data para esta semana.</Empty>
            ),
          },
          {
            id: 'agenda',
            title: 'Agenda de hoje',
            extra: <Link href="/admin/vida-agenda">Ver a semana</Link>,
            body: agenda.length ? (
              <ul className="wf-dayslots">
                {agenda.map((a) => (
                  <li key={a.key}>
                    <span>{a.start ?? 'dia todo'}</span>
                    {a.kind === 'site' ? (
                      <Link
                        href={a.e.href}
                        prefetch={false}
                        className="wf-ev"
                        data-cor={colors.colorOf({ tags: { area: 'wiski', prazo: 'hoje' } })}
                      >
                        <b>{a.e.title}</b>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className="wf-ev"
                        data-cor={colors.colorOf({
                          color: a.e.data.color,
                          tags: { area: a.e.data.area, prazo: 'hoje' },
                        })}
                        onClick={() => {
                          if (colors.manual) {
                            void events.change(a.e.id, {
                              color: a.e.data.color === colors.tint ? null : colors.tint,
                            });
                          } else router.push('/admin/vida-agenda');
                        }}
                      >
                        <b>{a.e.data.title}</b> {areaLabel(areas, a.e.data.area)}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Dia livre.</Empty>
            ),
          },
          {
            id: 'contas',
            title: 'Contas a vencer',
            extra: <Link href="/admin/financas">Finanças</Link>,
            body: due.length ? (
              <ul className="wf-lines">
                {due.slice(0, 5).map((b) => (
                  <Row
                    key={`${b.bill.id}${b.due}`}
                    colors={colors}
                    item={{
                      color: b.bill.data.color,
                      tags: { area: 'contas', prazo: b.late ? 'hoje' : 'semana' },
                    }}
                    name={b.bill.data.title}
                    sub={`${b.late ? 'Venceu' : 'Vence'} ${nearDay(b.due, now)}`}
                    done={false}
                    onTick={() =>
                      void bills.change(b.bill.id, {
                        paid: [...b.bill.data.paid, b.due.slice(0, 7)],
                      })
                    }
                    onPaint={(color) => void bills.change(b.bill.id, { color })}
                  >
                    <b>{brl(b.bill.data.cents)}</b>
                  </Row>
                ))}
              </ul>
            ) : (
              <Empty>Nada vence nos próximos 14 dias.</Empty>
            ),
          },
          {
            id: 'habitos',
            title: 'Hábitos de hoje',
            extra: habits.list.length ? (
              <span>
                {doneHabits} de {habits.list.length}
              </span>
            ) : null,
            body: habits.list.length ? (
              <>
                <ul className="wf-habits">
                  {habits.list.map((h) => {
                    const on = h.data.days.includes(now);
                    return (
                      <li key={h.id}>
                        <button
                          type="button"
                          aria-pressed={on}
                          data-cor={colors.colorOf({
                            color: h.data.color,
                            tags: { area: h.data.area, prazo: 'hoje' },
                          })}
                          onClick={() => {
                            if (colors.manual) {
                              void habits.change(h.id, {
                                color: h.data.color === colors.tint ? null : colors.tint,
                              });
                            } else {
                              void habits.change(h.id, { days: toggleDay(h.data.days, now) });
                            }
                          }}
                        >
                          {on ? <IconCheck className="wf-ico" /> : null}
                          {h.data.title}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <Bar
                  value={habits.list.reduce(
                    (s, h) => s + Math.min(habitWeek(h.data, now).count, h.data.goal),
                    0,
                  )}
                  max={habits.list.reduce((s, h) => s + h.data.goal, 0)}
                  color="lavanda"
                  label="Meta da semana, todos os hábitos"
                />
              </>
            ) : (
              <Empty>
                Nenhum hábito ainda. <Link href="/admin/rotina">Criar em Rotina</Link>
              </Empty>
            ),
          },
          {
            id: 'clima',
            title: 'Clima',
            body: (
              <WeatherBlock
                city={city ?? null}
                weather={weather}
                onPick={async (id) => {
                  if (await setNow({ city: id })) router.refresh();
                  else fail('Não deu para salvar a cidade.');
                }}
              />
            ),
          },
          {
            id: 'links',
            title: 'Para depois',
            extra: (
              <button
                type="button"
                className="wf-linkbtn"
                onClick={() => setAdding({ title: '', url: 'https://', group: 'ver' })}
              >
                Guardar link
              </button>
            ),
            body: links.list.length ? (
              <div className="wf-links2">
                {(['ver', 'musica', 'util'] as const).map((g) => {
                  const of = links.list.filter((l) => l.data.group === g);
                  return of.length ? (
                    <section key={g}>
                      <h3>{LINK_GROUP[g]}</h3>
                      <ul>
                        {of.map((l) => (
                          <li key={l.id}>
                            <a href={l.data.url} target="_blank" rel="noopener noreferrer">
                              {l.data.title}
                            </a>
                            <button
                              type="button"
                              className="wf-icobtn"
                              aria-label={`Tirar ${l.data.title}`}
                              onClick={() => void links.remove(l.id)}
                            >
                              <IconClose className="wf-ico" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ) : null;
                })}
              </div>
            ) : (
              <Empty>Guarde aqui vídeos, playlists e páginas para abrir com um toque.</Empty>
            ),
          },
        ]}
      />
      {adding ? (
        <EditDialog
          title="Guardar link"
          save="Guardar"
          onClose={() => setAdding(undefined)}
          onSave={async () => {
            if (!adding.title.trim()) return 'Dê um nome ao link.';
            if (!/^https:\/\/[^/\s]+\.[^/\s]+/.test(adding.url)) {
              return 'O endereço precisa começar com https://';
            }
            return !!(await links.add(adding));
          }}
        >
          <F label="Nome" wide>
            <input
              className="wf-input"
              autoFocus
              maxLength={80}
              value={adding.title}
              onChange={(e) => setAdding({ ...adding, title: e.target.value })}
            />
          </F>
          <F label="Endereço" wide>
            <input
              className="wf-input"
              type="url"
              maxLength={500}
              value={adding.url}
              onChange={(e) => setAdding({ ...adding, url: e.target.value })}
            />
          </F>
          <F label="Onde mostrar">
            <select
              className="wf-input"
              value={adding.group}
              onChange={(e) =>
                setAdding({ ...adding, group: e.target.value as keyof typeof LINK_GROUP })
              }
            >
              {Object.entries(LINK_GROUP).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </F>
        </EditDialog>
      ) : null}
    </>
  );
}

function WeatherBlock({
  city,
  weather,
  onPick,
}: {
  city: { id: string; label: string } | null;
  weather: Weather | null;
  onPick: (id: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(!city);
  const [pick, setPick] = useState(city?.id ?? '');
  const [ok, setOk] = useState(!!city);
  if (!open && city) {
    return (
      <>
        {weather ? (
          <div className="wf-clima">
            <b>{weather.now}°</b>
            <p>
              {city.label}
              <br />
              {weather.label}, de {weather.min}° a {weather.max}°
            </p>
          </div>
        ) : (
          <Empty>Sem previsão agora. Tente mais tarde.</Empty>
        )}
        <p className="wf-muted text-sm">
          Dados do{' '}
          <a href="https://www.met.no/en" target="_blank" rel="noopener noreferrer">
            MET Norway
          </a>
          , CC BY 4.0.{' '}
          <button type="button" className="wf-linkbtn" onClick={() => setOpen(true)}>
            Trocar cidade
          </button>
        </p>
      </>
    );
  }
  return (
    <form
      className="wf-climaform"
      onSubmit={(e) => {
        e.preventDefault();
        if (!pick || !ok) return;
        void onPick(pick).then(() => setOpen(false));
      }}
    >
      <F label="Cidade" wide>
        <select className="wf-input" value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Escolha</option>
          {CITIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </F>
      <label className="wf-f--check">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
        <span>
          Aceito os{' '}
          <a href="https://api.met.no/doc/TermsOfService" target="_blank" rel="noopener noreferrer">
            termos do MET Norway
          </a>
          , que faz a previsão. Ele recebe só a cidade.
        </span>
      </label>
      <button type="submit" className="wf-btn wf-btn--ghost wf-btn--sm">
        Mostrar o clima
      </button>
      {!pick || !ok ? (
        <p className="wf-muted text-sm">Escolha a cidade e aceite os termos para continuar.</p>
      ) : null}
    </form>
  );
}
