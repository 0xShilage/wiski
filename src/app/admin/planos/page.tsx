import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { personalPage } from '@/components/personal/personal-page';
import { Plans } from '@/components/personal/Plans';

export const metadata: Metadata = { title: 'Planos' };

/** /admin/planos — goals, lists, dates and the diary (2026-12-24). Only the owner's records. */
export default async function PlanosPage() {
  const p = await personalPage('planos', ['goal', 'list', 'date', 'document', 'diary']);
  if ('gate' in p) return p.gate;
  return (
    <AdminShell active="planos" {...p.shell}>
      <Plans now={p.now} areas={p.areas} prefs={p.prefs} records={p.records} />
    </AdminShell>
  );
}
