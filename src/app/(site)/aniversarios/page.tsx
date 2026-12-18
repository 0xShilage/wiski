import type { Metadata } from 'next';
import Link from 'next/link';
import { Avatar } from '@/components/Avatar';
import { NameBadgeMark } from '@/components/community/NameBadge';
import { birthdayLabel, MONTHS_PT } from '@/lib/birthdays';
import { upcomingBirthdays, type PublicBirthday } from '@/server/community/birthdays';

export const metadata: Metadata = {
  title: 'Aniversários',
  description: 'Os próximos aniversários da comunidade da Wiski.',
};
export const dynamic = 'force-dynamic';

/**
 * /aniversarios (2026-12-18): the community's next birthdays, set by the team. Today's first, then
 * month by month from now; day and month only.
 */
export default async function BirthdaysPage() {
  const all = await upcomingBirthdays();
  const today = all.filter((b) => b.inDays === 0);
  const rest = all.filter((b) => b.inDays > 0);
  const months: { month: number; people: PublicBirthday[] }[] = [];
  for (const b of rest) {
    const last = months.at(-1);
    if (last && last.month === b.month) last.people.push(b);
    else months.push({ month: b.month, people: [b] });
  }
  return (
    <div className="wf-page wf-bday">
      <h1 className="wf-h1">Aniversários</h1>
      <p className="wf-lead">
        Os próximos aniversários da comunidade. Só o dia e o mês, nunca o ano.
      </p>

      {today.length ? (
        <section className="wf-bday__today" aria-labelledby="bday-hoje">
          <h2 id="bday-hoje" className="wf-h2">
            Hoje
          </h2>
          <ul className="wf-bday__list">
            {today.map((b) => (
              <Person key={b.username} b={b} big />
            ))}
          </ul>
        </section>
      ) : null}

      {months.map((m) => (
        <section key={m.month} className="wf-bday__month" aria-labelledby={`bday-${m.month}`}>
          <h2 id={`bday-${m.month}`} className="wf-h2 wf-bday__month-title">
            {MONTHS_PT[m.month - 1]}
          </h2>
          <ul className="wf-bday__list">
            {m.people.map((b) => (
              <Person key={b.username} b={b} />
            ))}
          </ul>
        </section>
      ))}

      {!all.length ? <p className="wf-muted">Nenhum aniversário marcado ainda.</p> : null}
    </div>
  );
}

function Person({ b, big = false }: { b: PublicBirthday; big?: boolean }) {
  return (
    <li className={big ? 'wf-bday__person is-today' : 'wf-bday__person'}>
      <Avatar avatarKey={b.avatarKey} size={big ? 64 : 40} alt="" />
      <Link href={`/u/${b.username}`} prefetch={false} className="wf-bday__name">
        <span className="wf-named">
          <NameBadgeMark badge={b.badge} />@{b.username}
        </span>
      </Link>
      <span className="wf-bday__date">
        {birthdayLabel(b.month, b.day)}
        {!big && b.inDays === 1 ? <span className="wf-muted"> · amanhã</span> : null}
      </span>
    </li>
  );
}
