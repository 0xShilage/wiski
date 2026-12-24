import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminPage } from '@/components/admin/admin-page';
import { CampaignsBoard } from '@/components/admin/CampaignsBoard';
import { listCampaigns } from '@/server/admin/campaigns';

export const metadata: Metadata = { title: 'Vaquinhas' };

/** /admin/vaquinhas — every campaign in one list, the closest deadline first (2026-12-24). */
export default async function VaquinhasPage() {
  const p = await adminPage('/admin/vaquinhas');
  if ('gate' in p) return p.gate;
  return (
    <AdminShell active="vaquinhas" {...p.shell}>
      <CampaignsBoard campaigns={await listCampaigns()} />
    </AdminShell>
  );
}
