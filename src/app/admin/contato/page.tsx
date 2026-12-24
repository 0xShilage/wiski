import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminPage } from '@/components/admin/admin-page';
import { InboxPanel } from '@/components/admin/InboxPanel';
import { listContact } from '@/server/contact/contact';
import { readSocial } from '@/server/social/store';

export const metadata: Metadata = { title: 'Mensagens' };

/** /admin/contato — moderators and the streamer (2026-11-08), passkey ≤ 10 min. */
export default async function ContatoPage() {
  const p = await adminPage('/admin/contato');
  if ('gate' in p) return p.gate;
  const [page, { reply }] = await Promise.all([listContact({}), readSocial(['reply'])]);
  return (
    <AdminShell
      active="contato"
      lead="Mensagens do formulário de contato. Elas se apagam sozinhas depois de 12 meses (LGPD)."
      {...p.shell}
    >
      <InboxPanel initial={JSON.parse(JSON.stringify(page))} replies={reply} />
    </AdminShell>
  );
}
