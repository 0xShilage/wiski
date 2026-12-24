import 'server-only';
import type { ReactNode } from 'react';
import { opsCounts } from '@/server/admin/counts';
import { adminNavState } from '@/server/admin/nav';
import type { SessionContext } from '@/server/auth/session';
import { accessPlaceOf, levelOf } from '@/lib/admin/access';
import { countsWithout, placeOf, type AdminSection } from '@/lib/admin/nav';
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
        hidden: AdminSection[];
        /** "Só vê": the page opens, and the server refuses every change */
        viewOnly: boolean;
      };
    }
> {
  const g = await adminGate(path);
  if ('gate' in g) return g;
  if (opts.streamer && !hasStreamerPowers(g.ctx.user.role)) notFound();
  const [all, { hidden, closed, access }] = await Promise.all([
    opsCounts(),
    adminNavState(g.ctx.user),
  ]);
  // "Quem pode o quê": a page this moderator may not open doesn't exist for them
  const section = path.replace(/^\/admin\//, '') as AdminSection;
  if (closed.includes(section)) notFound();
  const place = accessPlaceOf(placeOf(section).id);
  return {
    ctx: g.ctx,
    shell: {
      user: { username: g.ctx.user.username, role: g.ctx.user.role },
      counts: countsWithout(all, closed),
      hidden,
      viewOnly: place !== null && levelOf(access, place) === 'view',
    },
  };
}
