import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { Ideas } from '@/components/social/Ideas';
import { socialPage } from '@/components/social/social-page';
import { siteIdeas } from '@/server/social/site-ideas';

export const metadata: Metadata = { title: 'Ideias de posts' };

/** /admin/ideias — the bank of ideas, and the ones the site itself gives (2026-12-24). */
export default async function IdeiasPage() {
  const p = await socialPage('ideias', ['idea']);
  if ('gate' in p) return p.gate;
  return (
    <AdminShell active="ideias" {...p.shell}>
      <Ideas prefs={p.prefs} ideas={p.records.idea} fromSite={await siteIdeas()} />
    </AdminShell>
  );
}
