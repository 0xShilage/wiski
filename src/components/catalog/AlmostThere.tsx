import Link from 'next/link';
import { MediaPicture } from '@/components/media/MediaPicture';
import { type AlmostItem, litSeats, missing } from '@/lib/catalog/almost';
import { KIND_ONE, KIND_PATH } from '@/lib/catalog/kinds';
import { formatBRL } from '@/lib/catalog/pricing';

const brl = (cents: number) => formatBRL(cents).replace(/,00$/, '');
const href = (i: AlmostItem) => `/${KIND_PATH[i.kind]}/${i.slug}#contribuir`;

/** The vaquinha as a row of seats; the words next to it say the same. */
function Seats({ item, n }: { item: AlmostItem; n: number }) {
  const lit = litSeats(item.campaign, n);
  return (
    <span className="wf-almost__seats" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={i < lit ? 'is-lit' : undefined} />
      ))}
    </span>
  );
}

/**
 * "Falta pouco" (2026-12-22): the vaquinhas closest to their goal, movies, series, franchises and
 * animes together; the closest one large. Hidden while no vaquinha has money (lib/catalog/almost).
 */
export function AlmostThere({ items }: { items: AlmostItem[] }) {
  const [first, ...rest] = items;
  if (!first) return null;
  return (
    <section className="wf-almost" aria-labelledby="falta-pouco">
      <div className="wf-almost__head">
        <h2 id="falta-pouco">Falta pouco</h2>
        <p>Quando a sala enche, o título entra na Fila.</p>
      </div>
      <div className={rest.length ? 'wf-almost__grid' : 'wf-almost__grid is-single'}>
        <Link href={href(first)} className="wf-almost__first">
          <span className="wf-almost__art" aria-hidden="true">
            <MediaPicture
              picture={first.backdrop ?? first.poster}
              alt=""
              sizes="(min-width: 1000px) 55vw, 100vw"
            />
          </span>
          <span className="wf-almost__body">
            <span className="wf-almost__title">{first.title}</span>
            <Seats item={first} n={24} />
            <span className="wf-almost__foot">
              <span>
                {KIND_ONE[first.kind]} · <b>Faltam {brl(missing(first))}</b> de{' '}
                {brl(first.campaign.goalCents)}
              </span>
              <span className="wf-btn wf-btn--neon" aria-hidden="true">
                Encher a sala
              </span>
            </span>
          </span>
        </Link>
        {rest.length ? (
          <ul className="wf-almost__list">
            {rest.map((i) => (
              <li key={i.id}>
                <Link href={href(i)}>
                  <span className="wf-almost__poster" aria-hidden="true">
                    <MediaPicture picture={i.poster} alt="" sizes="60px" />
                  </span>
                  <span className="wf-almost__row">
                    <span className="wf-almost__line">
                      <b>{i.title}</b>
                      <span>faltam {brl(missing(i))}</span>
                    </span>
                    <Seats item={i} n={16} />
                    <span className="wf-almost__kind">{KIND_ONE[i.kind]}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
