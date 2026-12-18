'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { MediaPicture } from '@/components/media/MediaPicture';
import { type DarkSeason, type Era, FAMILIES, seasonTools, slotOf } from '@/lib/guides/dark-core';
import { DARK_S1 } from '@/lib/guides/dark-s1';
import { DARK_S2 } from '@/lib/guides/dark-s2';
import type { Picture } from '@/lib/media';
import { WindenMap } from './WindenMap';

/** the episode remembered per season (season 1 keeps its original key) */
const STORE: Record<1 | 2, string> = { 1: 'wf:guia:dark:ep', 2: 'wf:guia:dark:t2:ep' };
const SEASONS: Record<1 | 2, DarkSeason> = { 1: DARK_S1, 2: DARK_S2 };

/**
 * Guia de Winden (2026-11-11): the first season of "Dark" without spoilers. The viewer says how
 * far they have watched; the map, the eras and the families only ever show what the series has
 * shown up to there. The choice is remembered in this browser (and kept in the address as ?ep=,
 * so a link from the chat opens at the same point).
 */
/** A character's photo (uploaded by the team), or their initials in the family colour. */
function Face({
  name,
  picture,
  size,
}: {
  name: string;
  picture: Picture | null | undefined;
  size: 'sm' | 'md' | 'lg';
}) {
  if (picture)
    return (
      <span className={`wf-face wf-face--${size}`}>
        <MediaPicture
          picture={picture}
          alt={`Foto de ${name}`}
          sizes={size === 'lg' ? '160px' : '64px'}
        />
      </span>
    );
  const initials = name
    .replace(/^(?:O|A)\s+/, '')
    .split(/\s+/)
    .map((w) => w[0])
    .filter((c) => c && /\p{L}/u.test(c))
    .slice(0, 2)
    .join('');
  return (
    <span className={`wf-face wf-face--${size} wf-face--initials`} aria-hidden="true">
      {initials}
    </span>
  );
}

/**
 * Spoilers of the whole season, behind a button (2026-11-12). Closed on every visit; the text is
 * not in the page at all until it is opened.
 */
function Spoilers({ season }: { season: DarkSeason }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="wf-spoilers" aria-labelledby="guia-spoilers">
      <div className="wf-spoilers__head">
        <h2 id="guia-spoilers" className="wf-guide__title">
          Com spoilers
        </h2>
        <button
          type="button"
          className={open ? 'wf-btn wf-btn--ghost' : 'wf-btn wf-btn--neon'}
          aria-expanded={open}
          aria-controls="guia-spoilers-corpo"
          onClick={() => setOpen((o) => !o)}
        >
          {open ? 'Esconder spoilers' : 'Mostrar spoilers'}
        </button>
      </div>
      <p className="wf-spoilers__warn">
        Atenção: esta parte conta as revelações da {season.n}ª temporada inteira, até o último
        episódio.
      </p>
      <div id="guia-spoilers-corpo" className="wf-spoilers__body" hidden={!open}>
        {open ? (
          <ol className="wf-spoilers__list">
            {season.spoilers.map((s) => (
              <li key={s.title}>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        ) : null}
      </div>
    </section>
  );
}

export function DarkGuide({
  season: n = 1,
  initialEp,
  fromUrl,
  portraits,
}: {
  /** 2026-12-18: the second season has its own eras, people and episodes */
  season?: 1 | 2;
  initialEp: number;
  fromUrl: boolean;
  portraits: Record<string, Picture>;
}) {
  const season = SEASONS[n];
  const { count, erasUnlocked, peopleAt, peopleFor, placesFor, placesOf, clampEpisode } = useMemo(
    () => seasonTools(season),
    [season],
  );
  const EPISODES = season.episodes;
  const ERAS = season.eras;
  const firstEra = ERAS[0]!.id;
  const [ep, setEp] = useState(initialEp);
  const [eraPick, setEraPick] = useState<Era>(firstEra);
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);

  // the episode remembered in this browser, unless the link says one
  useEffect(() => {
    if (fromUrl) return;
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(STORE[n]);
    } catch {
      /* storage blocked: start at episode 1 */
    }
    if (saved) {
      const n = clampEpisode(saved);
      queueMicrotask(() => setEp(n));
    }
  }, [fromUrl, n, clampEpisode]);

  function choose(n: number) {
    setEp(n);
    setFocus(null);
    try {
      window.localStorage.setItem(STORE[season.n], String(n));
    } catch {
      /* not remembered: fine */
    }
    const url = new URL(window.location.href);
    url.searchParams.set('ep', String(n));
    window.history.replaceState(null, '', url);
  }

  const unlocked = erasUnlocked(ep);
  const era: Era = unlocked.includes(eraPick) ? eraPick : firstEra;
  const places = useMemo(() => placesFor(era, ep), [placesFor, era, ep]);
  const people = useMemo(() => peopleFor(era, ep), [peopleFor, era, ep]);
  const place = places.find((p) => p.id === selected) ?? null;
  const here = place ? peopleAt(place.id, era, ep) : [];
  const focused = people.find((s) => s.person.id === focus) ?? null;
  const highlighted = useMemo(
    () => new Set(focused ? placesOf(focused, era, ep) : []),
    [placesOf, focused, era, ep],
  );

  function pickPlace(id: string) {
    setSelected(id);
    setFocus(null);
  }
  function pickPerson(id: string) {
    setFocus(id);
    setSelected(null);
    document
      .getElementById(`pessoa-${id}`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  return (
    <div className="wf-guide">
      <nav className="wf-guide__seasons" aria-label="Temporada">
        {([1, 2] as const).map((t) => (
          <Link
            key={t}
            href={t === 1 ? '/guias/dark' : '/guias/dark?t=2'}
            prefetch={false}
            aria-current={t === n ? 'page' : undefined}
            className={t === n ? 'wf-guide__season is-on' : 'wf-guide__season'}
          >
            {t}ª temporada
          </Link>
        ))}
      </nav>
      <section className="wf-guide__controls" aria-labelledby="guia-ep">
        <h2 id="guia-ep" className="wf-guide__label">
          Já assisti até o episódio
        </h2>
        <div className="wf-guide__eps" role="radiogroup" aria-labelledby="guia-ep">
          {EPISODES.map((title, i) => {
            const n = i + 1;
            return (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={n === ep}
                aria-label={`Episódio ${n}`}
                className={
                  n === ep ? 'wf-guide__ep is-on' : n < ep ? 'wf-guide__ep is-seen' : 'wf-guide__ep'
                }
                onClick={() => choose(n)}
              >
                {n}
              </button>
            );
          })}
        </div>
        <p className="wf-guide__now" aria-live="polite">
          <strong>Episódio {ep}</strong> · <span lang="de">{EPISODES[ep - 1]}</span>
          {ep === count ? ` · fim da ${season.n}ª temporada` : ''}
        </p>
      </section>

      <div className="wf-guide__eras" role="tablist" aria-label="Época">
        {ERAS.filter((e) => unlocked.includes(e.id)).map((e) => (
          <button
            key={e.id}
            type="button"
            role="tab"
            aria-selected={e.id === era}
            className={e.id === era ? 'wf-guide__era is-on' : 'wf-guide__era'}
            onClick={() => {
              setEraPick(e.id);
              setSelected(null);
              setFocus(null);
            }}
          >
            {e.id}
          </button>
        ))}
        {unlocked.length < ERAS.length ? (
          <span className="wf-guide__more">Mais coisas aparecem conforme você assiste.</span>
        ) : null}
      </div>

      <div className="wf-guide__main" role="tabpanel" aria-label={`Winden em ${era}`}>
        <div className="wf-guide__map">
          <WindenMap
            era={era}
            places={places}
            selected={selected}
            highlighted={highlighted}
            onSelect={pickPlace}
          />
          <p className="wf-guide__note">Mapa ilustrativo: as posições são aproximadas.</p>
        </div>

        <aside className="wf-guide__panel" aria-live="polite">
          {place ? (
            <>
              <p className="wf-guide__kicker">{era}</p>
              <h2 className="wf-guide__place">{place.name}</h2>
              <p>{place.text}</p>
              {here.length ? (
                <>
                  <h3 className="wf-guide__sub">Quem aparece por aqui</h3>
                  <ul className="wf-guide__who">
                    {here.map((s) => (
                      <li key={s.person.id}>
                        <button type="button" onClick={() => pickPerson(s.person.id)}>
                          <Face
                            name={s.person.name}
                            picture={portraits[slotOf(s.person.id, era)]}
                            size="sm"
                          />
                          {s.person.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </>
          ) : focused ? (
            <>
              <Face
                name={focused.person.name}
                picture={portraits[slotOf(focused.person.id, era)]}
                size="lg"
              />
              <p className="wf-guide__kicker">{era}</p>
              <h2 className="wf-guide__place">{focused.person.name}</h2>
              <p>{focused.text}</p>
              <p className="wf-guide__hint">
                {highlighted.size
                  ? 'Os lugares ligados a essa pessoa estão acesos no mapa.'
                  : 'Nenhum lugar do mapa ligado a essa pessoa por enquanto.'}
              </p>
            </>
          ) : (
            <>
              <h2 className="wf-guide__place">Bem-vindo a Winden</h2>
              <p>
                Uma cidadezinha alemã cercada por floresta, com um sistema de cavernas.{' '}
                {era === '1921' || era === '1953' || era === '1954' ? '' : 'E uma usina nuclear. '}
                Toque num lugar do mapa ou numa pessoa abaixo.
              </p>
            </>
          )}
          <h3 className="wf-guide__sub">Lugares</h3>
          <ul className="wf-guide__places">
            {places.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  aria-pressed={p.id === selected}
                  className={highlighted.has(p.id) ? 'is-lit' : undefined}
                  onClick={() => pickPlace(p.id)}
                >
                  {p.name}
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      <section className="wf-guide__families" aria-labelledby="guia-familias">
        <h2 id="guia-familias" className="wf-guide__title">
          As famílias em {era}
        </h2>
        <div className="wf-guide__grid">
          {FAMILIES.map((f) => {
            const members = people.filter((s) => s.person.family === f.id);
            if (!members.length) return null;
            return (
              <section key={f.id} className={`wf-family wf-family--${f.id}`} aria-label={f.label}>
                <h3 className="wf-family__name">{f.label}</h3>
                <ul className="wf-family__list">
                  {members.map((s) => (
                    <li key={s.person.id} id={`pessoa-${s.person.id}`}>
                      <button
                        type="button"
                        className={focus === s.person.id ? 'wf-person is-on' : 'wf-person'}
                        aria-pressed={focus === s.person.id}
                        onClick={() => pickPerson(s.person.id)}
                      >
                        <Face
                          name={s.person.name}
                          picture={portraits[slotOf(s.person.id, era)]}
                          size="md"
                        />
                        <span className="wf-person__name">{s.person.name}</span>
                        <span className="wf-person__text">{s.text}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </section>

      <Spoilers season={season} />
    </div>
  );
}
