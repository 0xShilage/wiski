'use client';

import { useState } from 'react';
import { IconCheck, IconChevronRight, IconMinus, IconPlus } from '@/components/ui/icons';
import { QuickAdd } from '@/components/panel/bits';
import { ColorBar, Dot, Empty, NoticeLine, useColors } from '@/components/panel/Colors';
import { EditDialog, F } from '@/components/panel/EditDialog';
import { useNotice, usePrefs, useRecords } from '@/components/panel/records';
import { addDays, addMonths, longDay, nearDay, weekday, WEEKDAYS, weekOf } from '@/lib/panel/days';
import { habitWeek, taskGroup, taskShown, toggleDay, type TaskGroup } from '@/lib/personal/logic';
import type { Area, PersonalData, PersonalPrefs, PersonalRecordView } from '@/lib/personal/schema';
import { AreaSelect, AreasButton, areaDim, areaLabel } from './areas';

const GROUPS: { id: TaskGroup; label: string }[] = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'semana', label: 'Esta semana' },
  { id: 'depois', label: 'Depois' },
];

type TaskEdit = { id: string; title: string; area: string; due: string; energy: boolean };
type HabitEdit = { id?: string; title: string; area: string; goal: number };

export function Routine({
  now,
  areas: initialAreas,
  prefs: initialPrefs,
  tasks: initialTasks,
  habits: initialHabits,
}: {
  now: string;
  areas: Area[];
  prefs: PersonalPrefs;
  tasks: PersonalRecordView<'task'>[];
  habits: PersonalRecordView<'habit'>[];
}) {
  const { page, setPage, setNow } = usePrefs(initialPrefs, 'rotina');
  const [areas, setAreas] = useState(initialAreas);
  const { notice, say, fail } = useNotice();
  const tasks = useRecords<PersonalData<'task'>>('personal/task', initialTasks, fail);
  const habits = useRecords<PersonalData<'habit'>>('personal/habit', initialHabits, fail);
  const [byArea, setByArea] = useState(false);
  const [task, setTask] = useState<TaskEdit | null>(null);
  const [habit, setHabit] = useState<HabitEdit | null>(null);
  const colors = useColors(
    [
      areaDim(areas),
      { id: 'prazo', label: 'Prazo', values: GROUPS },
      {
        id: 'energia',
        label: 'Energia',
        values: [
          { id: 'muita', label: 'Pede energia', color: 'coral' },
          { id: 'pouca', label: 'Leve', color: 'agua' },
        ],
      },
    ],
    page,
    setPage,
  );

  const shown = tasks.list.filter((t) => taskShown(t.data, now));
  const done = shown.filter((t) => t.data.done).length;
  const columns = byArea
    ? [
        ...areas,
        ...(shown.some((t) => !areas.some((a) => a.id === t.data.area))
          ? [{ id: '', label: 'Sem área' }]
          : []),
      ].map((a) => ({
        ...a,
        list: shown.filter((t) =>
          a.id ? t.data.area === a.id : !areas.some((x) => x.id === t.data.area),
        ),
      }))
    : GROUPS.map((g) => ({ ...g, list: shown.filter((t) => taskGroup(t.data, now) === g.id) }));

  /** the next column over: another deadline, or another area */
  function pass(t: PersonalRecordView<'task'>) {
    if (byArea) {
      const i = areas.findIndex((a) => a.id === t.data.area);
      void tasks.change(t.id, { area: areas[(i + 1) % areas.length]!.id });
      return;
    }
    const g = taskGroup(t.data, now);
    const sunday = weekOf(now)[6]!;
    void tasks.change(t.id, {
      due: g === 'hoje' ? (sunday > now ? sunday : null) : g === 'semana' ? null : now,
    });
  }
  const passName = (t: PersonalRecordView<'task'>) => {
    if (byArea) {
      const i = areas.findIndex((a) => a.id === t.data.area);
      return `Passar para ${areas[(i + 1) % areas.length]!.label}`;
    }
    const g = taskGroup(t.data, now);
    const next = g === 'hoje' ? (weekday(now) === 0 ? 2 : 1) : g === 'semana' ? 2 : 0;
    return `Passar para ${GROUPS[next]!.label}`;
  };

  const week = weekOf(now);
  const painted = [
    ...tasks.list.map((r) => ({ r, rec: tasks })),
    ...habits.list.map((r) => ({ r, rec: habits })),
  ].filter((x) => x.r.data.color);

  return (
    <>
      <div className="wf-bar">
        <div className="wf-pick" role="group" aria-label="Agrupar tarefas">
          <button type="button" aria-pressed={!byArea} onClick={() => setByArea(false)}>
            Por quando
          </button>
          <button type="button" aria-pressed={byArea} onClick={() => setByArea(true)}>
            Por área
          </button>
        </div>
        <div className="wf-bar__end">
          <AreasButton areas={areas} setNow={setNow} onSaved={setAreas} />
        </div>
      </div>
      <ColorBar
        colors={colors}
        painted={painted.length}
        onClear={() => painted.forEach((x) => void x.rec.change(x.r.id, { color: null }))}
      />
      <NoticeLine notice={notice} />

      <section className="wf-tasks" aria-labelledby="ro-tarefas">
        <div className="wf-block__head">
          <h2 id="ro-tarefas">Tarefas</h2>
          {shown.length ? (
            <span>
              {done} de {shown.length} feitas
            </span>
          ) : null}
        </div>
        <QuickAdd
          label="Nova tarefa"
          placeholder="Levar o casaco para lavar"
          button="Adicionar"
          max={160}
          onAdd={async (title) =>
            !!(await tasks.add({ title, area: areas[0]!.id, due: byArea ? null : now }))
          }
        />
        <div className="wf-tasks__cols">
          {columns.map((c) => (
            <section key={c.id} aria-label={c.label}>
              <h3>
                {c.label} <small>{c.list.length}</small>
              </h3>
              {c.list.length ? (
                <ul>
                  {c.list.map((t) => (
                    <li
                      key={t.id}
                      className={t.data.done ? 'is-done' : undefined}
                      data-cor={colors.colorOf({
                        color: t.data.color,
                        tags: {
                          area: t.data.area,
                          prazo: taskGroup(t.data, now),
                          energia: t.data.energy ? 'muita' : 'pouca',
                        },
                      })}
                    >
                      <input
                        type="checkbox"
                        className="wf-tick"
                        aria-label={t.data.title}
                        checked={!!t.data.done}
                        onChange={() => void tasks.change(t.id, { done: t.data.done ? null : now })}
                      />
                      <button
                        type="button"
                        className="wf-tasks__name"
                        onClick={() => {
                          if (colors.manual) {
                            void tasks.change(t.id, {
                              color: t.data.color === colors.tint ? null : colors.tint,
                            });
                          } else {
                            setTask({
                              id: t.id,
                              title: t.data.title,
                              area: t.data.area,
                              due: t.data.due ?? '',
                              energy: t.data.energy,
                            });
                          }
                        }}
                      >
                        {t.data.title}
                        <small>
                          {[
                            byArea ? null : areaLabel(areas, t.data.area),
                            t.data.due
                              ? `${t.data.due < now && !t.data.done ? 'atrasada, era ' : ''}${nearDay(t.data.due, now)}`
                              : 'sem data',
                            t.data.energy ? 'pede energia' : null,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </small>
                      </button>
                      <button
                        type="button"
                        className="wf-tasks__pass"
                        aria-label={`${passName(t)}: ${t.data.title}`}
                        title={passName(t)}
                        onClick={() => pass(t)}
                      >
                        <IconChevronRight className="wf-ico" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Nada aqui.</Empty>
              )}
            </section>
          ))}
        </div>
      </section>

      <section className="wf-block" aria-labelledby="ro-habitos">
        <div className="wf-block__head">
          <h2 id="ro-habitos">Hábitos da semana</h2>
          <button
            type="button"
            className="wf-btn wf-btn--ghost wf-btn--sm"
            onClick={() => setHabit({ title: '', area: areas[0]!.id, goal: 3 })}
          >
            Novo hábito
          </button>
        </div>
        {habits.list.length ? (
          <div className="wf-htable" tabIndex={0} role="region" aria-label="Tabela dos hábitos">
            <table>
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">Hábito</span>
                  </th>
                  {week.map((d) => (
                    <th key={d} scope="col" aria-current={d === now ? 'date' : undefined}>
                      {d === now ? 'Hoje' : WEEKDAYS[weekday(d)]}
                    </th>
                  ))}
                  <th scope="col">Meta da semana</th>
                </tr>
              </thead>
              <tbody>
                {habits.list.map((h) => {
                  const w = habitWeek(h.data, now);
                  const item = {
                    color: h.data.color,
                    tags: { area: h.data.area, prazo: 'semana', energia: 'pouca' },
                  };
                  const cor = colors.colorOf(item);
                  return (
                    <tr key={h.id}>
                      <th scope="row">
                        <span>
                          <Dot
                            colors={colors}
                            item={item}
                            name={h.data.title}
                            onPaint={(color) => void habits.change(h.id, { color })}
                          />
                          <button
                            type="button"
                            className="wf-lines__name"
                            onClick={() =>
                              setHabit({
                                id: h.id,
                                title: h.data.title,
                                area: h.data.area,
                                goal: h.data.goal,
                              })
                            }
                          >
                            {h.data.title}
                          </button>
                        </span>
                      </th>
                      {week.map((d, i) => (
                        <td key={d}>
                          <button
                            type="button"
                            className="wf-htable__day"
                            data-cor={cor}
                            aria-pressed={w.done[i]}
                            aria-label={`${h.data.title}, ${longDay(d)}`}
                            disabled={d > now}
                            onClick={() =>
                              void habits.change(h.id, { days: toggleDay(h.data.days, d) })
                            }
                          >
                            {w.done[i] ? <IconCheck className="wf-ico" /> : null}
                          </button>
                        </td>
                      ))}
                      <td>
                        <span className="wf-lines__steps">
                          <button
                            type="button"
                            aria-label={`Diminuir a meta de ${h.data.title}`}
                            disabled={h.data.goal <= 1}
                            onClick={() => void habits.change(h.id, { goal: h.data.goal - 1 })}
                          >
                            <IconMinus className="wf-ico" />
                          </button>
                          <span>
                            {w.count} de {h.data.goal}
                          </span>
                          <button
                            type="button"
                            aria-label={`Aumentar a meta de ${h.data.title}`}
                            disabled={h.data.goal >= 7}
                            onClick={() => void habits.change(h.id, { goal: h.data.goal + 1 })}
                          >
                            <IconPlus className="wf-ico" />
                          </button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>Beber água, treinar, ler: crie um hábito e marque os dias.</Empty>
        )}
      </section>

      {task ? (
        <EditDialog
          title="Tarefa"
          onClose={() => setTask(null)}
          onDelete={() => tasks.remove(task.id)}
          onSave={async () => {
            if (!task.title.trim()) return 'Dê um nome à tarefa.';
            return tasks.change(task.id, {
              title: task.title.trim(),
              area: task.area,
              due: task.due || null,
              energy: task.energy,
            });
          }}
        >
          <F label="Nome" wide>
            <input
              className="wf-input"
              autoFocus
              maxLength={160}
              value={task.title}
              onChange={(e) => setTask({ ...task, title: e.target.value })}
            />
          </F>
          <F label="Área">
            <AreaSelect
              areas={areas}
              value={task.area}
              onChange={(area) => setTask({ ...task, area })}
            />
          </F>
          <F label="Para quando">
            <input
              className="wf-input"
              type="date"
              value={task.due}
              onChange={(e) => setTask({ ...task, due: e.target.value })}
            />
          </F>
          <div className="wf-f is-wide wf-achips" role="group" aria-label="Atalhos de data">
            {(
              [
                ['Hoje', now],
                ['Amanhã', addDays(now, 1)],
                ['Daqui a um mês', addMonths(now, 1)],
                ['Sem data', ''],
              ] as const
            ).map(([label, due]) => (
              <button
                key={label}
                type="button"
                aria-pressed={task.due === due}
                onClick={() => setTask({ ...task, due })}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="wf-f--check">
            <input
              type="checkbox"
              checked={task.energy}
              onChange={(e) => setTask({ ...task, energy: e.target.checked })}
            />
            Pede energia
          </label>
        </EditDialog>
      ) : null}
      {habit ? (
        <EditDialog
          title={habit.id ? 'Hábito' : 'Novo hábito'}
          onClose={() => setHabit(null)}
          onDelete={habit.id ? () => habits.remove(habit.id!) : undefined}
          onSave={async () => {
            const title = habit.title.trim();
            if (!title) return 'Dê um nome ao hábito.';
            const data = { title, area: habit.area, goal: habit.goal };
            if (habit.id) return habits.change(habit.id, data);
            const ok = await habits.add({ ...data, days: [] });
            if (ok) say('Hábito criado.');
            return !!ok;
          }}
        >
          <F label="Nome" wide>
            <input
              className="wf-input"
              autoFocus
              maxLength={80}
              value={habit.title}
              onChange={(e) => setHabit({ ...habit, title: e.target.value })}
            />
          </F>
          <F label="Área">
            <AreaSelect
              areas={areas}
              value={habit.area}
              onChange={(area) => setHabit({ ...habit, area })}
            />
          </F>
          <F label="Vezes por semana">
            <select
              className="wf-input"
              value={habit.goal}
              onChange={(e) => setHabit({ ...habit, goal: Number(e.target.value) })}
            >
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n === 7 ? 'Todo dia' : n}
                </option>
              ))}
            </select>
          </F>
        </EditDialog>
      ) : null}
    </>
  );
}
