import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { Platforms } from '@/components/social/Platforms';
import { socialPage } from '@/components/social/social-page';
import { calendarConnected } from '@/server/personal/google-calendar';

export const metadata: Metadata = { title: 'Plataformas' };

/** /admin/plataformas — what works on each network, from the posts' own numbers (2026-12-24). */
export default async function PlataformasPage() {
  const p = await socialPage('plataformas', ['account', 'metric', 'post']);
  if ('gate' in p) return p.gate;
  return (
    <AdminShell active="plataformas" {...p.shell}>
      <Platforms
        now={p.now}
        prefs={p.prefs}
        records={p.records}
        google={await calendarConnected(p.ctx.user.id)}
      />
    </AdminShell>
  );
}
