import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { personalPage } from '@/components/personal/personal-page';
import { Routine } from '@/components/personal/Routine';

export const metadata: Metadata = { title: 'Rotina' };

/** /admin/rotina — tasks, notes and habits (2026-12-24). Only the owner's records. */
export default async function RotinaPage() {
  const p = await personalPage('rotina', ['task', 'habit', 'note']);
  if ('gate' in p) return p.gate;
  return (
    <AdminShell active="rotina" {...p.shell}>
      <Routine
        now={p.now}
        areas={p.areas}
        prefs={p.prefs}
        tasks={p.records.task}
        habits={p.records.habit}
        notes={p.records.note}
      />
    </AdminShell>
  );
}
