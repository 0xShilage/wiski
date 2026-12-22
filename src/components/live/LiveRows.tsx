import Link from 'next/link';
import { MediaPicture } from '@/components/media/MediaPicture';
import { IconStar } from '@/components/ui/icons';
import { KIND_PATH } from '@/lib/catalog/kinds';
import { dateLabel, dayLabel, hourLabel } from '@/lib/live/next-live';
import type { CronogramaDay } from '@/server/live/public';
import { aboutTitle } from './NextLiveBlock';

export type LiveRow = CronogramaDay['sessions'][number];

/** Lives as rows (Programação, 2026-12-22): the day and time on the left, its titles on the right. */
export function LiveRows({
  rows,
  now,
  past = false,
}: {
  rows: LiveRow[];
  now: Date;
  past?: boolean;
}) {
  return (
    <ol className={past ? 'wf-lives is-past' : 'wf-lives'}>
      {rows.map((s) => {
        const at = new Date(s.startsAt);
        return (
          <li key={s.id} className="wf-lives__row">
            <p className="wf-lives__when">
              <time dateTime={s.startsAt}>
                <b>{past ? dateLabel(at) : dayLabel(at, now)}</b>
                <span>{hourLabel(at)}</span>
              </time>
              {s.live ? <span className="wf-lives__on">Ao vivo agora</span> : null}
              {s.note ? <span className="wf-lives__note">{s.note}</span> : null}
            </p>
            {s.titles.length ? (
              <ul className="wf-lives__titles">
                {s.titles.map((t, n) => {
                  const body = (
                    <>
                      <span className="wf-lives__poster" aria-hidden="true">
                        {t.poster ? (
                          <MediaPicture picture={t.poster} alt="" sizes="56px" />
                        ) : (
                          <IconStar className="wf-ico" />
                        )}
                      </span>
                      <span className="wf-lives__text">
                        <b>{t.title}</b>
                        <span>
                          {!past && t.done ? 'Já passou · ' : ''}
                          {aboutTitle(t)}
                        </span>
                      </span>
                    </>
                  );
                  return (
                    <li key={`${n}:${t.kind}:${t.slug ?? t.title}`}>
                      {t.slug && t.kind !== 'EVENT' ? (
                        <Link href={`/${KIND_PATH[t.kind]}/${t.slug}`} prefetch={false}>
                          {body}
                        </Link>
                      ) : (
                        <span className="wf-lives__event">{body}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="wf-lives__none">Os títulos ainda não foram escolhidos.</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
