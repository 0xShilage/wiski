import Link from 'next/link';
import { MediaPicture } from '@/components/media/MediaPicture';
import { KIND_ONE, KIND_PATH } from '@/lib/catalog/kinds';
import { hourLabel, liveHeading } from '@/lib/live/next-live';
import { TWITCH_URL } from '@/lib/twitch';
import type { NextLive, PublicTitle } from '@/server/live/public';
import { StartsIn } from './StartsIn';

/** how many titles show before "e mais N" */
const SHOWN = 4;

/** "Filme · @lia · furou a fila", "Série · T1 · E1", "Na live" and an event's note */
export function aboutTitle(t: PublicTitle): string {
  return [
    t.kind === 'EVENT' ? 'Na live' : KIND_ONE[t.kind],
    t.part,
    t.kind === 'MOVIE' ? (t.sponsor ?? 'Anônimo') : t.note,
    t.jumped ? 'furou a fila' : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * The next live (2026-12-22): when it starts and what is on it. Right below the carousel on the
 * home page; `full` at the top of Programação, with every title and the rough time of each.
 */
export function NextLiveBlock({
  live,
  now,
  full = false,
}: {
  live: NextLive;
  now: Date;
  full?: boolean;
}) {
  const start = new Date(live.startsAt);
  const shown = full ? live.titles.length : SHOWN;
  // what still has to be watched comes first; on a long list the finished ones give way
  const titles = [...live.titles.filter((t) => !t.done), ...live.titles.filter((t) => t.done)];
  const more = titles.length - shown;
  return (
    <section className={full ? 'wf-next is-full' : 'wf-next'} aria-labelledby="proxima-live">
      <div className="wf-next__card">
        {live.backdrop ? (
          <div className="wf-next__art" aria-hidden="true">
            <MediaPicture picture={live.backdrop} alt="" sizes="100vw" />
          </div>
        ) : null}
        <div className="wf-next__when">
          <h2 id="proxima-live">{live.live ? 'Estamos ao vivo' : liveHeading(start, now)}</h2>
          {live.live ? (
            live.now ? (
              <p className="wf-next__in">Na tela: {live.now}</p>
            ) : null
          ) : (
            <StartsIn at={live.startsAt} now={now.getTime()} />
          )}
          {live.note ? <p className="wf-next__note">{live.note}</p> : null}
          <p className="wf-next__links">
            <a href={TWITCH_URL} target="_blank" rel="noopener noreferrer">
              Abrir na Twitch
            </a>
            {full ? null : <Link href="/programacao">Ver a programação</Link>}
          </p>
        </div>
        {titles.length ? (
          <ul className="wf-next__titles" aria-label="O que vai passar">
            {titles.slice(0, shown).map((t, n) => {
              const body = (
                <>
                  <span className="wf-next__poster" aria-hidden="true">
                    <MediaPicture picture={t.poster} alt="" sizes={full ? '118px' : '92px'} />
                  </span>
                  <span className="wf-next__text">
                    {full && t.at ? (
                      <time dateTime={t.at}>
                        {t.at === live.startsAt ? '' : 'Por volta das '}
                        {hourLabel(new Date(t.at))}
                      </time>
                    ) : null}
                    <b>{t.title}</b>
                    <span>
                      {t.done ? 'Já passou · ' : t.playing ? 'Na tela agora · ' : ''}
                      {aboutTitle(t)}
                    </span>
                  </span>
                </>
              );
              return (
                <li key={`${n}:${t.slug ?? t.title}`}>
                  {t.slug && t.kind !== 'EVENT' ? (
                    <Link href={`/${KIND_PATH[t.kind]}/${t.slug}`}>{body}</Link>
                  ) : (
                    <span className="wf-next__event">{body}</span>
                  )}
                </li>
              );
            })}
            {more > 0 ? <li className="wf-next__more">e mais {more}</li> : null}
          </ul>
        ) : live.live ? null : (
          <p className="wf-next__empty">Os títulos ainda não foram escolhidos.</p>
        )}
      </div>
    </section>
  );
}
