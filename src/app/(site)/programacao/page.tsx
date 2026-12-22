import type { Metadata } from 'next';
import Link from 'next/link';
import { FlapBoard } from '@/components/live/FlapBoard';
import { LiveRows } from '@/components/live/LiveRows';
import { NextLiveBlock } from '@/components/live/NextLiveBlock';
import { MediaPicture } from '@/components/media/MediaPicture';
import { KIND_ONE, KIND_PATH } from '@/lib/catalog/kinds';
import { departures } from '@/lib/live/flapboard';
import { stillWaiting } from '@/lib/live/waiting';
import { cronogramaAt, type FilaEntry, nextLive, publicQueue } from '@/server/live/public';
import { publicReleases } from '@/server/releases/releases';

export const metadata: Metadata = {
  title: 'Programação',
  description:
    'O que vai passar nas próximas lives do Wiski, a fila dos títulos já pagos e as próximas temporadas.',
};

const releaseFmt = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC', // a calendar day
});

/** "Filme · 1998 · Fura-fila" and who paid, or how far a series already went */
function lines(it: FilaEntry): string[] {
  return [
    [KIND_ONE[it.kind], it.year, it.jumped ? 'Fura-fila' : null].filter(Boolean).join(' · '),
    it.lastPart
      ? `Já vimos até ${it.lastPart}`
      : it.kind === 'MOVIE' && it.sponsor
        ? `Patrocínio: ${it.sponsor}`
        : '',
  ].filter(Boolean);
}

/**
 * /programacao (2026-12-22): Cronograma and Fila in one page, from the redesign sketch. Everything
 * already paid, in the order it plays: the next live, the board, the lives after it, then the Fila
 * (only what has no live yet), and what was watched in the last two days. "Próximas temporadas"
 * sits beside the lives on wide screens.
 */
export default async function ProgramacaoPage() {
  const [{ now, days }, next, queue, releases] = await Promise.all([
    cronogramaAt(),
    nextLive(),
    publicQueue(),
    publicReleases(),
  ]);
  const at = new Date(now);
  const sessions = days.flatMap((d) => d.sessions);
  const board = departures(sessions);
  const later = sessions.filter((s) => !s.past && s.id !== next?.id);
  const past = sessions.filter((s) => s.past).reverse();
  const waiting = stillWaiting(queue, days);
  return (
    <div className="wf-page wf-prog">
      <header className="wf-prog__top">
        <h1 className="wf-h1">Programação</h1>
        <p>
          Tudo o que já foi pago, na ordem em que passa: primeiro o que tem dia e hora, depois a
          fila esperando uma data. Horário de Brasília.
        </p>
      </header>

      {next ? <NextLiveBlock live={next} now={at} full /> : null}

      {board.length ? (
        <section className="wf-prog__board" aria-labelledby="painel-sessoes">
          <h2 id="painel-sessoes" className="wf-prog__h2">
            Painel de sessões
          </h2>
          <FlapBoard rows={board} />
        </section>
      ) : null}

      <div className="wf-prog__cols">
        <section aria-labelledby="proximas-lives">
          <h2 id="proximas-lives" className="wf-prog__h2">
            Próximas lives
          </h2>
          {later.length ? (
            <LiveRows rows={later} now={at} />
          ) : (
            <p className="wf-prog__empty">
              {next
                ? 'Nenhuma outra live marcada por enquanto.'
                : 'Nenhuma live marcada por enquanto.'}
            </p>
          )}
        </section>
        <aside className="wf-prog__aside" aria-labelledby="proximas-temporadas">
          <h2 id="proximas-temporadas">Próximas temporadas</h2>
          {releases.length ? (
            <ul className="wf-rel">
              {releases.map((r) => {
                const body = (
                  <>
                    <span className="wf-rel__thumb" aria-hidden="true">
                      {r.poster ? <MediaPicture picture={r.poster} alt="" sizes="56px" /> : null}
                    </span>
                    <span className="wf-rel__info">
                      <span className="wf-rel__title">{r.title}</span>
                      <span className="wf-rel__season">{r.seasonLabel}</span>
                      <span className="wf-rel__meta">
                        {r.yearOnly ? (
                          <>
                            Previsão:{' '}
                            <time dateTime={r.releaseDate.slice(0, 4)}>
                              {r.releaseDate.slice(0, 4)}
                            </time>
                          </>
                        ) : (
                          <time dateTime={r.releaseDate}>
                            {releaseFmt.format(new Date(`${r.releaseDate}T12:00:00Z`))}
                          </time>
                        )}
                        {r.note ? ` · ${r.note}` : ''}
                      </span>
                    </span>
                    {r.released ? <span className="wf-pill wf-pill--ok">Estreou</span> : null}
                  </>
                );
                return (
                  <li key={r.id}>
                    {r.href ? (
                      <Link href={r.href} className="wf-rel__row">
                        {body}
                      </Link>
                    ) : (
                      <div className="wf-rel__row">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="wf-prog__empty">Nenhuma estreia anunciada por enquanto.</p>
          )}
        </aside>
      </div>

      <section className="wf-prog__fila" aria-labelledby="fila">
        <h2 id="fila" className="wf-prog__h2">
          Na fila, esperando uma data
        </h2>
        {waiting.length ? (
          <ol className="wf-waiting">
            {waiting.map((it, i) => (
              <li key={it.key}>
                <Link href={`/${KIND_PATH[it.kind]}/${it.slug}`} prefetch={false}>
                  <span className="wf-waiting__pic" aria-hidden="true">
                    <span className={i > 8 ? 'wf-waiting__n is-wide' : 'wf-waiting__n'}>
                      {i + 1}
                    </span>
                    <span className="wf-waiting__poster">
                      <MediaPicture
                        picture={it.poster}
                        alt=""
                        sizes="(max-width: 760px) 30vw, 140px"
                      />
                    </span>
                  </span>
                  <b>{it.title}</b>
                  {lines(it).map((l) => (
                    <span key={l}>{l}</span>
                  ))}
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <p className="wf-prog__empty">
            Nenhum título esperando data.{' '}
            <Link href="/" className="underline underline-offset-4">
              Encha uma sala
            </Link>{' '}
            para um título entrar aqui.
          </p>
        )}
      </section>

      {past.length ? (
        <section className="wf-prog__past" aria-labelledby="acabou-de-passar">
          <h2 id="acabou-de-passar" className="wf-prog__h2">
            Acabou de passar
          </h2>
          <LiveRows rows={past} now={at} past />
          <p>
            <Link href="/assistidos" className="wf-prog__link">
              Ver tudo o que passou e as avaliações
            </Link>
          </p>
        </section>
      ) : null}
    </div>
  );
}
