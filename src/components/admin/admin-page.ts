import 'server-only';
import type { ReactNode } from 'react';
import { opsCounts } from '@/server/admin/counts';
import { adminNavState } from '@/server/admin/nav';
import type { SessionContext } from '@/server/auth/session';
import { notFound } from 'next/navigation';
import { adminGate } from './AdminGate';
import { hasStreamerPowers } from '@/lib/roles';

/**
 * Everything an /admin page needs before rendering: the gate (role + passkey), and the menu's
 * numbers and the sections out of season. `streamer: true` pages answer 404 to moderators (the API does the same).
 */
export async function adminPage(
  path: string,
  opts: { streamer?: boolean } = {},
): Promise<
  | { gate: ReactNode }
  | {
      ctx: SessionContext;
      shell: {
        user: { username: string | null; role: SessionContext['user']['role'] };
        counts: Awaited<ReturnType<typeof opsCounts>>;
        hidden: Awaited<ReturnType<typeof adminNavState>>['hidden'];
      };
    }
> {
  const g = await adminGate(path);
  if ('gate' in g) return g;
  if (opts.streamer && !hasStreamerPowers(g.ctx.user.role)) notFound();
  const [counts, nav] = await Promise.all([opsCounts(), adminNavState()]);
  return {
    ctx: g.ctx,
    shell: {
      user: { username: g.ctx.user.username, role: g.ctx.user.role },
      counts,
      ...nav,
    },
  };
}
