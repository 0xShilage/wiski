import 'server-only';
import { dayOf, daysBetween, monthDays, type Month, type MonthEvent } from '@/lib/admin/month';
import { DAY_OFF_LABEL } from '@/lib/live/days-off';
import { db } from '../db';
import { sessionsWithEntries } from '../live/schedule';
import { readSocial } from '../social/store';

const timeFmt = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * Agenda › Mês (2026-12-24): the lives, the days without one, the deadlines of the campaigns and
 * the season releases of a month (whole weeks). Read-only; each one links to where it is changed.
 */
export async function monthEvents(month: Month): Promise<MonthEvent[]> {
  const days = monthDays(month);
  const from = days[0]!.day;
  const to = days.at(-1)!.day;
  // São Paulo is UTC-3 all year; a day more on each side, then cut by calendar day
  const start = new Date(Date.parse(`${from}T00:00:00Z`) - 86_400_000);
  const end = new Date(Date.parse(`${to}T00:00:00Z`) + 2 * 86_400_000);
  const dates = { gte: new Date(`${from}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) };
  const [sessions, offs, campaigns, releases, { post: posts }] = await Promise.all([
    sessionsWithEntries({ from: start, to: end, statuses: ['PLANNED', 'LIVE', 'DONE'], take: 80 }),
    db().liveDayOff.findMany({
      where: { startsOn: { lte: dates.lte }, endsOn: { gte: dates.gte } },
      orderBy: { startsOn: 'asc' },
      take: 60,
    }),
    db().campaign.findMany({
      where: {
        status: { in: ['OPEN', 'PAUSED'] },
        deadlineAt: { gte: start, lte: end },
        item: { status: 'ACTIVE' },
      },
      orderBy: { deadlineAt: 'asc' },
      take: 80,
      select: { id: true, deadlineAt: true, item: { select: { title: true } } },
    }),
    db().seasonRelease.findMany({
      where: { releaseDate: dates, yearOnly: false },
      orderBy: { releaseDate: 'asc' },
      take: 80,
      select: { id: true, title: true, seasonLabel: true, releaseDate: true },
    }),
    readSocial(['post']),
  ]);

  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const out: MonthEvent[] = [
    ...sessions.map((s) => {
      const titles = s.entries.map((e) => e.item?.title ?? e.segment?.label ?? 'Evento');
      return {
        key: `live:${s.id}`,
        kind: 'live' as const,
        day: dayOf(s.startsAt),
        time: timeFmt.format(s.startsAt),
        title: titles.length ? `Live: ${[...new Set(titles)].join(', ')}` : 'Live sem títulos',
        href: '/admin/agenda',
      };
    }),
    ...offs.flatMap((o) =>
      daysBetween(iso(o.startsOn), iso(o.endsOn), from, to).map((day) => ({
        key: `folga:${o.id}:${day}`,
        kind: 'folga' as const,
        day,
        title: DAY_OFF_LABEL[o.reason],
        href: '/admin/agenda',
      })),
    ),
    ...campaigns.map((c) => ({
      key: `prazo:${c.id}`,
      kind: 'prazo' as const,
      day: dayOf(c.deadlineAt),
      title: `Prazo: ${c.item.title}`,
      href: '/admin/vaquinhas',
    })),
    ...releases.map((r) => ({
      key: `estreia:${r.id}`,
      kind: 'estreia' as const,
      day: iso(r.releaseDate),
      title: `Estreia: ${r.title}, ${r.seasonLabel}`,
      href: '/admin/estreias',
    })),
    // "Redes sociais" › Calendário: the posts with a day
    ...posts.flatMap((p) =>
      p.data.day
        ? [
            {
              key: `post:${p.id}`,
              kind: 'post' as const,
              day: p.data.day,
              ...(p.data.time ? { time: p.data.time } : {}),
              title: `Post: ${p.data.title}`,
              href: '/admin/calendario',
            },
          ]
        : [],
    ),
  ];
  return out.filter((e) => e.day >= from && e.day <= to);
}
