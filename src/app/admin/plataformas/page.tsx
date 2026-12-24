import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { Platforms } from '@/components/social/Platforms';
import { socialPage } from '@/components/social/social-page';
import { CONNECT_SAYS } from '@/lib/social/numbers';
import { NETWORKS } from '@/lib/social/options';
import { meetsAccess } from '@/server/rbac';
import { readNumbers } from '@/server/social/numbers';

export const metadata: Metadata = { title: 'Plataformas' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** /admin/plataformas — each network's connection, its numbers and what works on it (2026-12-24). */
export default async function PlataformasPage({ searchParams }: Props) {
  const p = await socialPage('plataformas', ['goal']);
  if ('gate' in p) return p.gate;
  const [numbers, { rede, conectar }] = await Promise.all([readNumbers(), searchParams]);
  return (
    <AdminShell active="plataformas" {...p.shell}>
      <Platforms
        now={p.now}
        prefs={p.prefs}
        goals={p.records.goal}
        numbers={numbers}
        canConnect={meetsAccess(p.ctx.user.role, 'streamer')}
        network={NETWORKS.find((n) => n.id === rede)?.id ?? 'instagram'}
        said={
          typeof conectar === 'string' && Object.hasOwn(CONNECT_SAYS, conectar) ? conectar : null
        }
      />
    </AdminShell>
  );
}
