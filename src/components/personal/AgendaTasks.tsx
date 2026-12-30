'use client';

import Link from 'next/link';
import { useState } from 'react';
import { QuickAdd, Row } from '@/components/panel/bits';
import { Empty, type Colors } from '@/components/panel/Colors';
import type { Records } from '@/components/panel/records';
import { byDue, taskShown } from '@/lib/personal/logic';
import type { Area, PersonalData } from '@/lib/personal/schema';
import { TaskDialog, taskNote } from './TaskDialog';

const SHOWN = 8;

/** The Agenda's tasks, under Google Calendário (2026-12-30): the same ones as Rotina's. */
export function AgendaTasks({
  tasks,
  areas,
  colors,
  now,
}: {
  tasks: Records<PersonalData<'task'>>;
  areas: Area[];
  colors: Colors;
  now: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const list = byDue(tasks.list.filter((t) => taskShown(t.data, now)));
  const task = tasks.list.find((t) => t.id === open);
  return (
    <section className="wf-block" aria-labelledby="ag-tarefas">
      <div className="wf-block__head">
        <h2 id="ag-tarefas">Tarefas</h2>
        <Link href="/admin/rotina">Ver em Rotina</Link>
      </div>
      <QuickAdd
        label="Nova tarefa para hoje"
        placeholder="Para hoje"
        max={160}
        onAdd={async (title) => !!(await tasks.add({ title, area: areas[0]!.id, due: now }))}
      />
      {list.length ? (
        <ul className="wf-lines wf-lines--tight">
          {list.slice(0, SHOWN).map((t) => (
            <Row
              key={t.id}
              colors={colors}
              item={{ color: t.data.color, tags: { area: t.data.area, prioridade: 'media' } }}
              name={t.data.title}
              sub={taskNote(t.data, now, areas)}
              done={!!t.data.done}
              onTick={() => void tasks.change(t.id, { done: t.data.done ? null : now })}
              onPaint={(color) => void tasks.change(t.id, { color })}
              onOpen={() => setOpen(t.id)}
            />
          ))}
        </ul>
      ) : (
        <Empty>Nenhuma tarefa aberta.</Empty>
      )}
      {list.length > SHOWN ? (
        <p className="wf-muted text-sm">
          {list.length - SHOWN === 1 ? 'Mais 1' : `Mais ${list.length - SHOWN}`} em Rotina.
        </p>
      ) : null}
      {task ? (
        <TaskDialog
          task={task}
          tasks={tasks}
          areas={areas}
          now={now}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </section>
  );
}
