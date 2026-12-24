import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminPage } from '@/components/admin/admin-page';
import { AuditPanel } from '@/components/admin/StreamerTools';
import { auditPage } from '@/server/audit/viewer';

export const metadata: Metadata = { title: 'Histórico' };

/** /admin/auditoria — moderators and the streamer (2026-11-08), passkey ≤ 10 min. */
export default async function AuditoriaPage() {
  const p = await adminPage('/admin/auditoria');
  if ('gate' in p) return p.gate;
  return (
    <AdminShell
      active="auditoria"
      lead="Tudo o que a equipe fez no painel, em ordem. Ninguém consegue apagar nem mudar uma linha."
      {...p.shell}
    >
      <AuditPanel initial={JSON.parse(JSON.stringify(await auditPage({})))} />
    </AdminShell>
  );
}
