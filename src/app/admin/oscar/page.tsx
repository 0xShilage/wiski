import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminPage } from '@/components/admin/admin-page';
import { OscarsPanel } from '@/components/admin/OscarsPanel';
import { getOscars } from '@/server/site/oscars';

export const metadata: Metadata = { title: 'Oscar' };

/** /admin/oscar — the Oscar page's countdown and category board (2026-12-12). */
export default async function OscarAdminPage() {
  const p = await adminPage('/admin/oscar');
  if ('gate' in p) return p.gate;
  const view = await getOscars();
  return (
    <AdminShell
      active="oscar"
      title="Oscar"
      lead="A contagem regressiva e o quadro de categorias da página Oscar. As pré-listas da Academia saem em 15 de dezembro e os indicados em 21 de janeiro: cole aqui quando saírem."
      {...p.shell}
    >
      <OscarsPanel initial={view} />
    </AdminShell>
  );
}
