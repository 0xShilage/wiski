import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { LifeAgenda } from '@/components/personal/LifeAgenda';
import { personalPage } from '@/components/personal/personal-page';
import { monthKeyOf, timeNow } from '@/lib/panel/days';
import { day } from '@/lib/panel/fields';
import { calendarConfigured, calendarConnected } from '@/server/personal/google-calendar';
import { siteEvents } from '@/server/personal/site-events';
import { readSocial } from '@/server/social/store';

export const metadata: Metadata = { title: 'Agenda pessoal' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** /admin/vida-agenda — your own calendar, with Google Calendário (2026-12-24). */
export default async function VidaAgendaPage({ searchParams }: Props) {
  const p = await personalPage('vida-agenda', ['event', 'bill', 'task']);
  if ('gate' in p) return p.gate;
  // who doesn't see "Redes sociais" doesn't see its posts here either
  const team = !p.shell.hidden.includes('calendario');
  const [site, social, connected, query] = await Promise.all([
    siteEvents(monthKeyOf(p.now), ['live']),
    team ? readSocial(['post']) : null,
    calendarConnected(p.ctx.user.id),
    searchParams,
  ]);
  return (
    <AdminShell active="vida-agenda" {...p.shell}>
      <LifeAgenda
        now={p.now}
        time={timeNow()}
        areas={p.areas}
        prefs={p.prefs}
        events={p.records.event}
        bills={p.records.bill}
        site={site}
        tasks={p.records.task}
        posts={social?.post ?? null}
        google={{ configured: calendarConfigured(), connected }}
        said={typeof query.google === 'string' ? query.google : null}
        create={query.novo === '1'}
        day={day.safeParse(query.dia).data ?? null}
      />
    </AdminShell>
  );
}
