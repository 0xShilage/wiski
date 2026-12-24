import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminPage } from '@/components/admin/admin-page';
import { HistoryPanel } from '@/components/admin/HistoryPanel';
import { auditPage, historyPeople } from '@/server/audit/viewer';

export const metadata: Metadata = { title: 'Histórico' };

/** /admin/auditoria — moderators and the streamer (2026-11-08), passkey ≤ 10 min. */
export default async function AuditoriaPage() {
  const p = await adminPage('/admin/auditoria');
  if ('gate' in p) return p.gate;
  const [page, people] = await Promise.all([auditPage({}), historyPeople()]);
  return (
    <AdminShell
      active="auditoria"
      lead="Tudo o que a equipe fez no painel, em ordem. Ninguém consegue apagar nem mudar uma linha."
      {...p.shell}
    >
      <HistoryPanel initial={JSON.parse(JSON.stringify(page))} people={people} />
    </AdminShell>
  );
}
