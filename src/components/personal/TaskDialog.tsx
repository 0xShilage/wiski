'use client';

import { useState } from 'react';
import { EditDialog, F } from '@/components/panel/EditDialog';
import type { Records } from '@/components/panel/records';
import { addDays, addMonths, longDay, nearDay } from '@/lib/panel/days';
import type { Area, PersonalData, PersonalRecordView } from '@/lib/personal/schema';
import { AreaSelect, areaLabel } from './areas';

type Task = PersonalData<'task'>;

/** "Casa, amanhã, pede energia": what goes under a task's name. */
export const taskNote = (t: Task, now: string, areas: Area[] | null, dated = true) =>
  [
    areas ? areaLabel(areas, t.area) : null,
    !dated
      ? null
      : t.due
        ? `${t.due < now && !t.done ? 'atrasada, era ' : ''}${nearDay(t.due, now)}`
        : 'sem data',
    t.energy ? 'pede energia' : null,
  ]
    .filter(Boolean)
    .join(', ');

/** A task's window, the same in Rotina and in the Agenda. */
export function TaskDialog({
  task,
  tasks,
  areas,
  now,
  onClose,
}: {
  task: PersonalRecordView<'task'>;
  tasks: Records<Task>;
  areas: Area[];
  now: string;
  onClose: () => void;
}) {
  const [d, setD] = useState({ ...task.data, due: task.data.due ?? '' });
  return (
    <EditDialog
      title="Tarefa"
      onClose={onClose}
      onDelete={() => tasks.remove(task.id)}
      onSave={async () => {
        if (!d.title.trim()) return 'Dê um nome à tarefa.';
        return tasks.change(task.id, {
          title: d.title.trim(),
          area: d.area,
          due: d.due || null,
          energy: d.energy,
        });
      }}
    >
      <F label="Nome" wide>
        <input
          className="wf-input"
          autoFocus
          maxLength={160}
          value={d.title}
          onChange={(e) => setD({ ...d, title: e.target.value })}
        />
      </F>
      <F label="Área">
        <AreaSelect areas={areas} value={d.area} onChange={(area) => setD({ ...d, area })} />
      </F>
      <F label="Para quando">
        <input
          className="wf-input"
          type="date"
          value={d.due}
          onChange={(e) => setD({ ...d, due: e.target.value })}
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
            title={due ? longDay(due) : undefined}
            aria-pressed={d.due === due}
            onClick={() => setD({ ...d, due })}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="wf-f--check">
        <input
          type="checkbox"
          checked={d.energy}
          onChange={(e) => setD({ ...d, energy: e.target.checked })}
        />
        Pede energia
      </label>
    </EditDialog>
  );
}
