import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminPage } from '@/components/admin/admin-page';
import { OrdersBoard } from '@/components/admin/OrdersBoard';
import type { AdminOrderView } from '@/lib/admin/types';
import { listOrders, orderCounts } from '@/server/checkout/admin';
import { staffRole } from '@/lib/roles';

export const metadata: Metadata = { title: 'Pedidos' };

/** /admin/pedidos — orders, hiding a name or message, streamer exceptions (MODERATOR+, passkey). */
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PedidosPage({ searchParams }: Props) {
  const p = await adminPage('/admin/pedidos');
  if ('gate' in p) return p.gate;
  const role = staffRole(p.ctx.user.role);
  const counts = await orderCounts();
  const list = await listOrders(role, counts.attention ? { status: 'NEEDS_ATTENTION' } : {});
  return (
    <AdminShell
      active="pedidos"
      lead="Nomes e mensagens aparecem na hora, sem aprovação. Aqui você oculta o que não quiser na live. Pix pago depois do prazo ou com valor diferente pode ser aceito como venda; reembolsar é só com o streamer."
      {...p.shell}
    >
      <OrdersBoard
        initial={{ orders: list.orders as AdminOrderView[], next: list.next, counts }}
        role={role}
        manualOpen={(await searchParams).novo === '1'}
      />
    </AdminShell>
  );
}
