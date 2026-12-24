import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { Money } from '@/components/personal/Money';
import { personalPage } from '@/components/personal/personal-page';

export const metadata: Metadata = { title: 'Finanças pessoais' };

/** /admin/financas — your own budget, bills and savings (2026-12-24). Stored encrypted. */
export default async function FinancasPage() {
  const p = await personalPage('financas', ['category', 'expense', 'bill', 'income', 'saving']);
  if ('gate' in p) return p.gate;
  return (
    <AdminShell active="financas" {...p.shell}>
      <Money now={p.now} prefs={p.prefs} records={p.records} />
    </AdminShell>
  );
}
