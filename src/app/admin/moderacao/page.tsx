import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminPage } from '@/components/admin/admin-page';
import { ModerationQueue } from '@/components/admin/ModerationQueue';
import { moderationQueue } from '@/server/reviews/moderation';
import { staffRole } from '@/lib/roles';

export const metadata: Metadata = { title: 'Avaliações' };

/** /admin/moderacao — review moderation queue (MODERATOR+, passkey ≤ 10 min). */
export default async function ModeracaoPage() {
  const p = await adminPage('/admin/moderacao');
  if ('gate' in p) return p.gate;
  const queue = await moderationQueue();
  return (
    <AdminShell
      active="moderacao"
      lead="Avaliações escondidas sozinhas (mais de 2 links ou 3 denúncias) e avaliações com denúncias abertas. Remover de vez é só para o streamer."
      {...p.shell}
    >
      <ModerationQueue initial={queue} role={staffRole(p.ctx.user.role)} />
    </AdminShell>
  );
}
