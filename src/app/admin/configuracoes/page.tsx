import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminPage } from '@/components/admin/admin-page';
import { SiteSettings } from '@/components/admin/SiteSettings';
import { hasStreamerPowers } from '@/lib/roles';
import { teamAccess } from '@/server/admin/access';
import { siteHealth } from '@/server/admin/health';
import { getSettings } from '@/server/admin/settings';

export const metadata: Metadata = { title: 'Ajustes' };

/** /admin/configuracoes — moderators and the streamer (2026-11-08), passkey ≤ 10 min. */
export default async function ConfiguracoesPage() {
  const p = await adminPage('/admin/configuracoes');
  if ('gate' in p) return p.gate;
  const [settings, health, team] = await Promise.all([
    getSettings(),
    siteHealth(),
    hasStreamerPowers(p.ctx.user.role) ? teamAccess() : null,
  ]);
  return (
    <AdminShell active="configuracoes" {...p.shell}>
      <SiteSettings settings={settings} health={health} team={team} />
    </AdminShell>
  );
}
