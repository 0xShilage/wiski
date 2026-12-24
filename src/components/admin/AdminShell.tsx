import type { ReactNode } from 'react';
import type { AdminCounts, AdminSection } from '@/lib/admin/nav';
import type { Role } from '@/generated/prisma/enums';
import { AdminNav } from './AdminNav';
import { AdminHead } from './AdminTabs';

/** Dashboard pages other than the catalogue board: the frame, the place's tabs, one column. */
export function AdminShell({
  active,
  lead,
  user,
  counts,
  hidden,
  viewOnly = false,
  children,
}: {
  active: AdminSection;
  lead?: string;
  user: { username: string | null; role: Role };
  counts: AdminCounts;
  hidden: AdminSection[];
  viewOnly?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="wf-admin wf-admin--two">
      <AdminNav active={active} counts={counts} hidden={hidden} user={user} />
      <section className="wf-mod" aria-labelledby="adm-title">
        <AdminHead active={active} counts={counts} hidden={hidden} headingId="adm-title" />
        {viewOnly ? (
          <p className="wf-warnbox">Aqui você só pode ver. Para mudar algo, fale com o Streamer.</p>
        ) : null}
        {lead ? <p className="wf-ahead__lead">{lead}</p> : null}
        {children}
      </section>
    </div>
  );
}
