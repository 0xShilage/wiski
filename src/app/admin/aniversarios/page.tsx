import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminPage } from '@/components/admin/admin-page';
import { BirthdaysPanel } from '@/components/admin/BirthdaysPanel';
import { adminBirthdays } from '@/server/community/birthdays';

export const metadata: Metadata = { title: 'Aniversários' };

/** /admin/aniversarios — viewers' birthdays, set by the team (2026-12-18). */
export default async function BirthdaysAdminPage() {
  const p = await adminPage('/admin/aniversarios');
  if ('gate' in p) return p.gate;
  return (
    <AdminShell
      active="aniversarios"
      title="Aniversários"
      lead="Os aniversários que aparecem na aba Aniversários do site. Só vocês marcam: o público não escolhe o próprio."
      {...p.shell}
    >
      <BirthdaysPanel initial={await adminBirthdays()} />
    </AdminShell>
  );
}
