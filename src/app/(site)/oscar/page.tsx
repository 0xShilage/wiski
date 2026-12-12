import type { Metadata } from 'next';
import { Img } from '@/components/Img';
import { SoonCountdown } from '@/components/live/SoonCountdown';
import type { OscarCategory } from '@/lib/oscars';
import { oscarsAt } from '@/server/site/oscars';

export const metadata: Metadata = {
  title: 'Oscar',
  description: 'Contagem regressiva para o Oscar e as categorias com os indicados.',
};

const ceremonyFmt = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});
const hourFmt = new Intl.DateTimeFormat('pt-BR', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});
const dayFmt = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC', // a calendar day
});

/** "20h" or "20h30" */
function hourLabel(d: Date): string {
  const [h, m] = hourFmt.format(d).split(':');
  return m === '00' ? `${h}h` : `${h}h${m}`;
}

/**
 * /oscar (2026-12-12): Iara's Oscar page. A full-width hero with the statuette and a countdown to
 * the ceremony, then the board: one card per category, like the reference slide Iara sent (black
 * cards with a thin gold edge, the statuette, the category in capitals), with the contenders under
 * it. The board comes from Admin › Oscar (server/site/oscars.ts).
 */
export default async function OscarPage() {
  const { board, now } = await oscarsAt();
  const at = new Date(board.ceremonyAt);
  const started = now >= at.getTime();
  const nominationsDay = dayFmt.format(new Date(`${board.nominationsOn}T12:00:00Z`));
  const anyNominees = board.categories.some((c) => c.nominees.length);

  return (
    <div className="wf-oscars">
      <section className="wf-oscars__hero" aria-labelledby="oscar-titulo">
        <Img
          src="/oscars/hero.webp"
          alt=""
          fill
          priority
          sizes="(max-width: 760px) 300vw, 100vw"
          className="wf-oscars__hero-img"
        />
        <div className="wf-oscars__hero-shade" aria-hidden="true" />
        <div className="wf-page wf-oscars__hero-body">
          <h1 id="oscar-titulo" className="wf-oscars__title">
            Oscar {at.getUTCFullYear()}
          </h1>
          <p className="wf-oscars__when">
            {board.edition}ª cerimônia ·{' '}
            <time dateTime={board.ceremonyAt}>
              {ceremonyFmt.format(at)}, às {hourLabel(at)}
            </time>{' '}
            (horário de Brasília)
          </p>
          {started ? (
            <p className="wf-oscars__done">A cerimônia já começou. Confira os vencedores abaixo.</p>
          ) : (
            <SoonCountdown target={board.ceremonyAt} serverNow={now} />
          )}
          {!anyNominees ? (
            <p className="wf-oscars__next">Os indicados saem em {nominationsDay}.</p>
          ) : null}
        </div>
      </section>

      <section className="wf-oscars__board" aria-labelledby="oscar-categorias">
        <div className="wf-page">
          <h2 id="oscar-categorias" className="wf-oscars__board-title">
            Categorias
          </h2>
          <p className="wf-oscars__board-lead">
            A Academia premia o melhor do cinema do ano: histórias, direção, atuações e os ofícios
            que fazem cada filme. Aqui estão todas as categorias e quem disputa cada uma.
          </p>
          <ul className="wf-oscars__grid">
            {board.categories.map((c) => (
              <CategoryCard key={c.key} c={c} nominationsDay={nominationsDay} />
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

function CategoryCard({ c, nominationsDay }: { c: OscarCategory; nominationsDay: string }) {
  const id = `oscar-${c.key}`;
  return (
    <li className="wf-oscars__card" aria-labelledby={id}>
      <Img
        src="/oscars/estatueta-dourada.webp"
        alt=""
        width={205}
        height={480}
        sizes="96px"
        className="wf-oscars__statue"
      />
      <h3 id={id} className="wf-oscars__cat">
        {c.name}
      </h3>
      {c.note ? <p className="wf-oscars__note">{c.note}</p> : null}
      {c.nominees.length ? (
        <ul className="wf-oscars__nominees">
          {c.nominees.map((n, i) => (
            <li key={`${i}:${n.name}`} className={n.winner ? 'is-winner' : undefined}>
              <span className="wf-oscars__nominee">{n.name}</span>
              {n.work ? <span className="wf-oscars__work">{n.work}</span> : null}
              {n.winner ? <span className="wf-oscars__won">Vencedor</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="wf-oscars__empty">Indicados em {nominationsDay}</p>
      )}
    </li>
  );
}
