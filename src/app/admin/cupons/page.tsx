import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminPage } from '@/components/admin/admin-page';
import { GoalsPanel, VouchersPanel } from '@/components/admin/StreamerTools';
import { listVouchers } from '@/server/admin/vouchers';
import { listGoals } from '@/server/goals/goals';

export const metadata: Metadata = { title: 'Cupons e metas' };

/** /admin/cupons — coupons and the overlay's goals (moderators and the streamer, 2026-11-08). */
export default async function CuponsPage() {
  const p = await adminPage('/admin/cupons');
  if ('gate' in p) return p.gate;
  const [vouchers, goals] = await Promise.all([listVouchers(), listGoals()]);
  return (
    <AdminShell active="cupons" {...p.shell}>
      <section className="wf-apart" aria-labelledby="cupons-h">
        <h2 id="cupons-h">Cupons</h2>
        <p>Valem só para patrocínio de filmes. Criar e mudar pede para confirmar que é você.</p>
        <VouchersPanel initial={vouchers} />
      </section>
      <section className="wf-apart" id="metas" aria-labelledby="metas-h">
        <h2 id="metas-h">Metas</h2>
        <p>
          Aparecem no overlay e, se você quiser, no media kit. Em público, a arrecadação aparece só
          como porcentagem.
        </p>
        <GoalsPanel initial={goals} />
      </section>
    </AdminShell>
  );
}
