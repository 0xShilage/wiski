import type { Metadata } from 'next';
import Link from 'next/link';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminPage } from '@/components/admin/admin-page';
import { IconChevronLeft, IconChevronRight } from '@/components/ui/icons';
import {
  dayOf,
  monthDays,
  monthKey,
  monthLabel,
  monthOf,
  parseMonth,
  shiftMonth,
  type MonthEventKind,
} from '@/lib/admin/month';
import { monthEvents } from '@/server/admin/month';

export const metadata: Metadata = { title: 'Agenda do mês' };

const WEEK = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const LEGEND: { kind: MonthEventKind; label: string }[] = [
  { kind: 'live', label: 'Lives' },
  { kind: 'folga', label: 'Dias sem live' },
  { kind: 'prazo', label: 'Prazos de vaquinha' },
  { kind: 'estreia', label: 'Estreias' },
  { kind: 'post', label: 'Posts' },
];
const longDay = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** /admin/agenda-mes?mes=2026-12 — the month at a glance (2026-12-24). On a phone, a list of days. */
export default async function AgendaMesPage({ searchParams }: Props) {
  const p = await adminPage('/admin/agenda-mes');
  if ('gate' in p) return p.gate;
  const today = dayOf(new Date());
  const month = parseMonth((await searchParams).mes) ?? monthOf(today);
  const events = await monthEvents(month);
  const days = monthDays(month).map((d) => ({
    ...d,
    events: events.filter((e) => e.day === d.day),
  }));
  const empty = !days.some((d) => d.inMonth && d.events.length);
  const link = (by: number) => `/admin/agenda-mes?mes=${monthKey(shiftMonth(month, by))}`;
  return (
    <AdminShell active="agenda-mes" {...p.shell}>
      <div className="wf-month__bar">
        <div className="wf-month__nav">
          <Link href={link(-1)} prefetch={false} aria-label="Mês anterior">
            <IconChevronLeft className="wf-ico" />
          </Link>
          <h2 aria-live="polite">{monthLabel(month)}</h2>
          <Link href={link(1)} prefetch={false} aria-label="Próximo mês">
            <IconChevronRight className="wf-ico" />
          </Link>
          {monthKey(month) === monthKey(monthOf(today)) ? null : (
            <Link href="/admin/agenda-mes" prefetch={false} className="wf-month__today">
              Hoje
            </Link>
          )}
        </div>
        <ul className="wf-month__legend" aria-label="Cores">
          {LEGEND.map((l) => (
            <li key={l.kind} data-kind={l.kind}>
              {l.label}
            </li>
          ))}
        </ul>
      </div>
      <div className="wf-month">
        <div className="wf-month__week" aria-hidden="true">
          {WEEK.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <ol className="wf-month__grid">
          {days.map((d) => (
            <li
              key={d.day}
              className={`wf-month__day${d.inMonth ? '' : ' is-out'}${d.events.length ? '' : ' is-empty'}`}
              aria-current={d.day === today ? 'date' : undefined}
            >
              <span className="wf-month__n" aria-hidden="true">
                {d.number}
              </span>
              <span className="wf-month__long">
                {longDay.format(new Date(`${d.day}T12:00:00Z`))}
              </span>
              {d.events.length ? (
                <ul>
                  {d.events.map((e) => (
                    <li key={e.key}>
                      <Link
                        href={e.href}
                        prefetch={false}
                        data-kind={e.kind}
                        title={e.time ? `${e.time} ${e.title}` : e.title}
                      >
                        {e.time ? <b>{e.time} </b> : null}
                        {e.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ol>
        {empty ? <p className="wf-month__none">Nada marcado neste mês.</p> : null}
      </div>
    </AdminShell>
  );
}
