import type { Metadata } from 'next';
import Link from 'next/link';
import { Avatar } from '@/components/Avatar';
import { NameBadgeMark } from '@/components/community/NameBadge';
import { Img } from '@/components/Img';
import { SoonCountdown } from '@/components/live/SoonCountdown';
import { OscarBoard, type OscarViewer } from '@/components/oscars/OscarBoard';
import { getCurrentSession } from '@/server/auth/current';
import { isGoogleLoginConfigured } from '@/server/env';
import { myOscarGuesses, oscarRanking, type OscarRanking } from '@/server/oscars/guesses';
import { oscarsAt } from '@/server/site/oscars';

export const metadata: Metadata = {
  title: 'Oscar',
  description:
    'Contagem regressiva para o Oscar, as categorias com os indicados, os palpites e o ranking.',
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
  const [{ board, now }, ctx] = await Promise.all([oscarsAt(), getCurrentSession()]);
  const viewer: OscarViewer = !ctx
    ? 'guest'
    : !ctx.user.username
      ? 'onboarding'
      : ctx.user.status !== 'ACTIVE'
        ? 'suspended'
        : 'ready';
  const me = viewer === 'ready' ? ctx!.user.id : null;
  const [guesses, ranking] = await Promise.all([
    me ? myOscarGuesses(me, board.edition) : {},
    oscarRanking(board, me),
  ]);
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
          <OscarBoard
            categories={board.categories}
            nominationsDay={nominationsDay}
            viewer={viewer}
            open={!started}
            initialGuesses={guesses}
            signInHref={
              isGoogleLoginConfigured()
                ? `/api/auth/google/start?returnTo=${encodeURIComponent('/oscar')}`
                : null
            }
          />
        </div>
      </section>

      <RankingSection r={ranking} total={board.categories.length} />
    </div>
  );
}

const people = (n: number) => (n === 1 ? '1 pessoa já palpitou' : `${n} pessoas já palpitaram`);

/** "Ranking dos palpites" (2026-12-13): one point per right guess; equal scores share a place. */
function RankingSection({ r, total }: { r: OscarRanking; total: number }) {
  return (
    <section className="wf-oscars__ranking" aria-labelledby="oscar-ranking">
      <div className="wf-page">
        <h2 id="oscar-ranking" className="wf-oscars__board-title">
          Ranking dos palpites
        </h2>
        {!r.decided ? (
          <p className="wf-oscars__board-lead">
            O ranking aparece quando o primeiro vencedor for anunciado. Cada acerto vale 1 ponto.{' '}
            {r.participants ? `${people(r.participants)}.` : ''}
          </p>
        ) : (
          <>
            <p className="wf-oscars__board-lead">
              {r.decided} de {total} categorias anunciadas. Cada acerto vale 1 ponto.{' '}
              {people(r.participants)}.
            </p>
            {r.me ? (
              <p className="wf-oscars__me">
                Você: {r.me.correct} {r.me.correct === 1 ? 'acerto' : 'acertos'}
                {r.me.position ? ` · ${r.me.position}º lugar` : ''}
              </p>
            ) : null}
            {r.rows.length ? (
              <ol className="wf-oscars__rank">
                {r.rows.map((row) => (
                  <li
                    key={row.username}
                    className={row.position <= 3 ? `is-top is-top-${row.position}` : undefined}
                  >
                    <span className="wf-oscars__rank-pos">
                      {row.position}
                      <span className="sr-only">º lugar</span>
                    </span>
                    <Avatar avatarKey={row.avatarKey} size={40} alt="" />
                    <Link
                      href={`/u/${row.username}`}
                      className="wf-oscars__rank-name"
                      prefetch={false}
                    >
                      <span className="wf-named">
                        <NameBadgeMark badge={row.badge} />@{row.username}
                      </span>
                    </Link>
                    <span className="wf-oscars__rank-value">
                      {row.value} {row.value === 1 ? 'acerto' : 'acertos'}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="wf-oscars__empty">Ninguém acertou ainda.</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
