import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { LifeDay } from '@/components/personal/LifeDay';
import { personalPage } from '@/components/personal/personal-page';
import { monthKeyOf, timeNow } from '@/lib/panel/days';
import { CITIES } from '@/lib/personal/cities';
import { siteEvents } from '@/server/personal/site-events';
import { weatherFor } from '@/server/personal/weather';

export const metadata: Metadata = { title: 'Meu dia' };

/** /admin/vida — "Vida pessoal": the day at a glance (2026-12-24). Only the owner's records. */
export default async function VidaPage() {
  const p = await personalPage('vida', ['event', 'task', 'bill', 'habit', 'link']);
  if ('gate' in p) return p.gate;
  const city = CITIES.find((c) => c.id === p.prefs.city);
  const [site, weather] = await Promise.all([
    siteEvents(
      monthKeyOf(p.now),
      p.shell.hidden.includes('calendario') ? ['live'] : ['live', 'post'],
    ),
    city ? weatherFor(city) : null,
  ]);
  return (
    <AdminShell active="vida" {...p.shell}>
      <LifeDay
        now={p.now}
        hour={Number(timeNow().slice(0, 2))}
        name={p.ctx.user.username}
        areas={p.areas}
        prefs={p.prefs}
        records={p.records}
        site={site}
        weather={weather}
      />
    </AdminShell>
  );
}
