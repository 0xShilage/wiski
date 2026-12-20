import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  groupOf,
  labelOf,
  type AdminCounts,
  type AdminGroupId,
  type AdminSection,
} from '@/lib/admin/nav';
import type { Role } from '@/generated/prisma/enums';
import { AdminNav } from './AdminNav';

/** Dashboard pages other than the catalogue board: the menu + one content column. */
export function AdminShell({
  active,
  title,
  lead,
  user,
  catalog,
  counts,
  open,
  hidden,
  children,
}: {
  active: AdminSection;
  title: string;
  lead?: string;
  user: { username: string | null; role: Role };
  catalog: Record<'MOVIE' | 'SERIES' | 'FRANCHISE' | 'ANIME', number>;
  counts: AdminCounts;
  open: AdminGroupId[];
  hidden: AdminSection[];
  children: ReactNode;
}) {
  const group = groupOf(active);
  return (
    <div className="wf-admin wf-admin--two">
      <AdminNav
        active={active}
        counts={counts}
        catalog={catalog}
        open={open}
        hidden={hidden}
        user={user}
      />
      <section className="wf-mod" aria-labelledby="adm-title">
        <div>
          {active === 'hoje' ? null : (
            // the way back (2026-12-19): Hoje › group › this page
            <nav aria-label="Caminho" className="wf-crumbs">
              <ol>
                <li>
                  <Link href="/admin/hoje" prefetch={false}>
                    Hoje
                  </Link>
                </li>
                {group ? <li>{group.label}</li> : null}
                <li aria-current="page">{labelOf(active)}</li>
              </ol>
            </nav>
          )}
          <h1 className="wf-h1" id="adm-title">
            {title}
          </h1>
          {lead ? <p className="wf-muted mt-2 max-w-3xl">{lead}</p> : null}
        </div>
        {children}
      </section>
    </div>
  );
}
