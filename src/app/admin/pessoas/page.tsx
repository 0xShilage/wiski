import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminPage } from '@/components/admin/admin-page';
import { PeopleBoard } from '@/components/admin/PeopleBoard';
import { listUsers } from '@/server/users/admin';
import { staffRole } from '@/lib/roles';

export const metadata: Metadata = { title: 'Pessoas' };

/** /admin/pessoas — accounts, suspensions; roles and VIP for the streamer (MODERATOR+, passkey). */
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PessoasPage({ searchParams }: Props) {
  const p = await adminPage('/admin/pessoas');
  if ('gate' in p) return p.gate;
  const role = staffRole(p.ctx.user.role);
  // ?q= (2026-12-19): the quick search opens a person here, already filtered
  const raw = (await searchParams).q;
  const q = typeof raw === 'string' ? raw.slice(0, 40) : '';
  const initial = await listUsers(role, q ? { q } : {});
  return (
    <AdminShell
      active="pessoas"
      title="Pessoas"
      lead="Suspensões de mais de 7 dias, sem prazo e VIP pedem login recente com o Google. Quem é da moderação, o streamer e os Desenvolvedores decidem; quem é Desenvolvedor, só o streamer. “Liberar pedidos” zera os limites de checkout de quem travou (5 pedidos por hora, cupom errado) sem mexer em nenhum pedido."
      {...p.shell}
    >
      <PeopleBoard initial={initial} role={role} initialQuery={q} />
    </AdminShell>
  );
}
