'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { IconCarousel, IconGrid } from '@/components/ui/icons';
import { type CatalogFilter, isFiltering } from '@/lib/catalog/filter';
import {
  type Box,
  boxOfFlight,
  flightFrame,
  HOME_VIEW_COOKIE,
  HOME_VIEW_MAX_AGE,
  type HomeView,
  overlapsY,
  POSTER_RATIO,
  ringDistance,
} from '@/lib/catalog/home-view';
import type { PublicItem } from '@/lib/catalog/types';
import { HeroCarousel } from './HeroCarousel';
import { MovieGrid } from './MovieGrid';

/** One flight, in ms, and how much later each step away from the current movie leaves. */
const FLIGHT = 640;
const STEP = 22;
const HANDOVER = 140;
const FLY = 'cubic-bezier(0.32, 0.72, 0.12, 1)';
/** the grid's first rows: what a switch can show before any scrolling */
const FIRST_ROWS = 18;

/** Set by the first switch in this tab: going back to the page keeps the last choice, even when
    the router restores a copy of the page rendered before it. */
let chosen: HomeView | null = null;

function remember(view: HomeView) {
  chosen = view;
  document.cookie = `${HOME_VIEW_COOKIE}=${view}; Path=/; Max-Age=${HOME_VIEW_MAX_AGE}; Secure; SameSite=Lax`;
}

type Look = { box: Box; veil: number; ring: number };
type Copy = { el: HTMLElement; film: string; w: number };

const shown = (el: HTMLElement) => el.getClientRects().length > 0;

/**
 * The home page's two formats and the switch between them (2026-12-21, after the sketch the user
 * approved). Both are in the page from the start, so a switch loads nothing: light copies of the
 * posters fly from where they are in one format to where they go in the other (transform and
 * clip-path only), the rest fades, and then the real cards take over. The switch never moves.
 * With reduced motion (or without the Web Animations API) the format just changes. Pressing the
 * switch mid-flight turns the posters around from where they are.
 * CSP: styles are set through the CSSOM and the Web Animations API, never as attributes.
 */
export function HomeFormats({
  items,
  initialFilter,
  initialView,
}: {
  items: PublicItem[];
  initialFilter: CatalogFilter;
  initialView: HomeView;
}) {
  // nothing to list (every movie sponsored): only the carousel, no switch
  const listable = items.some((i) => i.state === 'ACTIVE' || i.state === 'RESERVED');
  const [view, setView] = useState<HomeView>(() =>
    isFiltering(initialFilter) ? initialView : (chosen ?? initialView),
  );
  const current: HomeView = listable ? view : 'carrossel';

  const root = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const panes = useRef<Record<HomeView, HTMLDivElement | null>>({ carrossel: null, grade: null });
  const copies = useRef<Copy[]>([]);
  const running = useRef<Animation[]>([]);
  const flight = useRef(0);

  /** Fetches the other format's first posters (they are lazy, and hidden ones never start). */
  const warm = useCallback((other: HomeView) => {
    const pane = panes.current[other];
    if (!pane) return;
    const phone = window.matchMedia('(max-width: 760px)').matches;
    const posters =
      other === 'grade'
        ? [...pane.querySelectorAll<HTMLImageElement>('.wf-scard__poster img')]
        : [
            ...pane.querySelectorAll<HTMLImageElement>('.wf-hero__art img, .wf-hero__logo img'),
            ...pane.querySelectorAll<HTMLImageElement>(
              `${phone ? '.wf-rail--strip' : '.wf-rail--ring'} .wf-card img`,
            ),
          ];
    for (const img of posters.slice(0, other === 'grade' ? FIRST_ROWS : undefined)) {
      if (img.loading === 'lazy') img.loading = 'eager';
    }
  }, []);

  // Once the page has settled, get the other format ready — unless the visitor saves data (then
  // it starts when the pointer or the focus reaches the switch).
  useEffect(() => {
    const net = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (net?.saveData) return;
    const run = () => warm(current === 'grade' ? 'carrossel' : 'grade');
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(run, { timeout: 4_000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(run, 1_500);
    return () => window.clearTimeout(id);
  }, [current, warm]);

  useEffect(
    () => () => {
      flight.current += 1;
      for (const a of running.current) a.cancel();
    },
    [],
  );

  const relative = (el: Element, origin: DOMRect): Box => {
    const r = el.getBoundingClientRect();
    return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height };
  };

  /** Every poster of a format: where it is, and how it looks there. */
  const measure = (which: HomeView, origin: DOMRect): Map<string, Look> => {
    const out = new Map<string, Look>();
    const sel = which === 'grade' ? '.wf-scard__poster[data-film]' : '.wf-card[data-film]';
    for (const el of panes.current[which]?.querySelectorAll<HTMLElement>(sel) ?? []) {
      if (!shown(el) || out.has(el.dataset.film!)) continue;
      const on = el.getAttribute('aria-current') === 'true';
      out.set(el.dataset.film!, {
        box: relative(el, origin),
        veil: which === 'carrossel' && !on ? 1 : 0,
        ring: on ? 1 : 0,
      });
    }
    return out;
  };

  /** Where the copies are at this instant, when a switch interrupts another. */
  const midFlight = (origin: DOMRect): Map<string, Look> => {
    const out = new Map<string, Look>();
    for (const { el, film, w } of copies.current) {
      const [ring, clip] = el.children as unknown as [HTMLElement, HTMLElement];
      const crop = parseFloat(
        /inset\(([\d.]+)px/.exec(getComputedStyle(clip).clipPath)?.[1] ?? '0',
      );
      out.set(film, {
        box: boxOfFlight(relative(el, origin), w, crop),
        veil: Number(getComputedStyle(clip.lastElementChild!).opacity),
        ring: Number(getComputedStyle(ring).opacity),
      });
    }
    return out;
  };

  /** Back to rest: no copies, and only the current format in the page. */
  const settle = (now: HomeView) => {
    flight.current += 1;
    for (const a of running.current) a.cancel();
    running.current = [];
    copies.current = [];
    layer.current?.replaceChildren();
    root.current?.classList.remove('is-switching');
    for (const v of ['carrossel', 'grade'] as const) {
      const pane = panes.current[v];
      pane?.classList.remove('is-leaving', 'is-entering');
      if (pane) pane.hidden = v !== now;
    }
  };

  const switchTo = (next: HomeView) => {
    if (next === current) return;
    warm(next);
    remember(next);
    const wrap = root.current;
    const fly = layer.current;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!wrap || !fly || still || typeof wrap.animate !== 'function') {
      settle(current);
      setView(next);
      return;
    }

    const before = wrap.getBoundingClientRect();
    const from = copies.current.length ? midFlight(before) : measure(current, before);
    const fadedIn = Number(getComputedStyle(panes.current[next]!).opacity);
    const wasSwitching = wrap.classList.contains('is-switching');
    settle(current);
    flushSync(() => setView(next));

    const entering = panes.current[next]!;
    const leaving = panes.current[current]!;
    leaving.hidden = false;
    wrap.classList.add('is-switching');
    leaving.classList.add('is-leaving');
    entering.classList.add('is-entering');

    const origin = wrap.getBoundingClientRect();
    const to = measure(next, origin);
    const top = -origin.top;
    const bottom = top + window.innerHeight;
    const width = origin.width;

    const index = Math.max(
      0,
      items.findIndex(
        (i) =>
          i.id ===
          [
            ...(panes.current.carrossel?.querySelectorAll<HTMLElement>(
              '.wf-card[aria-current="true"]',
            ) ?? []),
          ][0]?.dataset.film,
      ),
    );
    const rail = next === 'carrossel' ? to : from;
    const plain = [...rail.values()].find((l) => l.veil === 1)?.box;

    /** a movie that isn't on the rail right now waits just past its nearest edge */
    const offRail = (d: number): Look | undefined =>
      plain && { box: { ...plain, x: d < 0 ? -plain.w - 40 : width + 40 }, veil: 1, ring: 0 };
    /** no poster comes from (or goes to) farther than just off the screen */
    const near = (l: Look): Look => ({
      ...l,
      box: {
        ...l.box,
        x: Math.min(width + 40, Math.max(-l.box.w - 40, l.box.x)),
        y: Math.min(bottom + 60, Math.max(top - l.box.h - 60, l.box.y)),
      },
    });
    const visible = (l: Look | undefined) =>
      !!l && overlapsY(l.box, top, bottom) && l.box.x < width && l.box.x + l.box.w > 0;

    const all: Animation[] = [];
    const play = (el: Element, frames: Keyframe[], ms: number, delay = 0, easing = 'ease-out') => {
      all.push(el.animate(frames, { duration: ms, delay, easing, fill: 'both' }));
    };

    let last = 0;
    items.forEach((item, i) => {
      const d = ringDistance(i, index, items.length);
      let a = from.get(item.id);
      let b = to.get(item.id);
      if (!visible(a) && !visible(b)) return;
      if (!a && current === 'carrossel') a = offRail(d);
      if (!b && next === 'carrossel') b = offRail(d);
      const img = posterOf(item.id);
      if (!a || !b || !img) return; // filtered out of the grid: the fade alone
      a = near(a);
      b = near(b);

      const w = Math.max(a.box.w, b.box.w);
      const el = document.createElement('div');
      el.className = 'wf-fly__poster';
      el.style.width = `${w}px`;
      el.style.height = `${w * POSTER_RATIO}px`;
      const ring = document.createElement('span');
      ring.className = 'wf-fly__ring';
      const clip = document.createElement('span');
      clip.className = 'wf-fly__clip';
      const copy = new Image();
      copy.decoding = 'sync';
      copy.alt = '';
      copy.src = img.currentSrc || img.src; // already in memory: painted at once
      const veil = document.createElement('span');
      veil.className = 'wf-fly__veil';
      clip.append(copy, veil);
      el.append(ring, clip);
      if (b.ring || a.ring) el.classList.add('is-front');
      fly.append(el);
      copies.current.push({ el, film: item.id, w });

      const f = flightFrame(a.box, w);
      const t = flightFrame(b.box, w);
      const delay = Math.min(Math.abs(d), 6) * STEP;
      last = Math.max(last, delay);
      const move = (x: typeof f) => `translate3d(${x.x}px, ${x.y}px, 0) scale(${x.scale})`;
      const cut = (x: typeof f, v: HomeView) =>
        `inset(${x.crop}px 0px ${x.crop}px 0px round 12px 12px ${v === 'grade' ? '0px 0px' : '12px 12px'})`;
      play(el, [{ transform: move(f) }, { transform: move(t) }], FLIGHT, delay, FLY);
      play(clip, [{ clipPath: cut(f, current) }, { clipPath: cut(t, next) }], FLIGHT, delay, FLY);
      play(veil, [{ opacity: a.veil }, { opacity: b.veil }], FLIGHT * 0.7, delay);
      // the outline only shows while the copy still has (or already has) the card's shape
      ring.style.inset = `${b.ring ? t.crop : f.crop}px 0px`;
      if (b.ring) play(ring, [{ opacity: a.ring }, { opacity: 1 }], HANDOVER, FLIGHT * 0.7);
      else play(ring, [{ opacity: a.ring }, { opacity: 0 }], HANDOVER);
    });

    const fade = (pane: HTMLElement, sel: string, frames: Keyframe[], ms: number, delay = 0) => {
      for (const el of pane.querySelectorAll(sel))
        if (shown(el as HTMLElement)) play(el, frames, ms, delay);
    };
    const gone: Keyframe[] = [{ opacity: 1 }, { opacity: 0 }];
    const landed = FLIGHT + last;
    if (next === 'grade') {
      play(leaving, gone, FLIGHT * 0.85);
      fade(
        leaving,
        '.wf-hero__stage',
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translateX(-20px)' },
        ],
        FLIGHT * 0.3,
      );
      fade(
        entering,
        '.wf-movie-grid > :not(.wf-grid)',
        [
          { opacity: 0, transform: 'translateY(14px)' },
          { opacity: 1, transform: 'none' },
        ],
        FLIGHT * 0.6,
        FLIGHT * 0.3,
      );
      // the cards (frame and text) appear as their posters land
      for (const li of entering.querySelectorAll<HTMLElement>('.wf-grid > li')) {
        if (overlapsY(relative(li, origin), top, bottom + 60)) {
          play(li, [{ opacity: 0 }, { opacity: 1 }], FLIGHT * 0.45, landed - FLIGHT * 0.45);
        }
      }
    } else {
      play(leaving, gone, FLIGHT * 0.3);
      play(entering, [{ opacity: wasSwitching ? fadedIn : 0 }, { opacity: 1 }], FLIGHT * 0.85);
      fade(
        entering,
        '.wf-hero__stage',
        [
          { opacity: 0, transform: 'translateX(-20px)' },
          { opacity: 1, transform: 'none' },
        ],
        FLIGHT * 0.6,
        FLIGHT * 0.4,
      );
      // the real rail appears under the copies in the last moment of their flight
      fade(entering, '.wf-rail', [{ opacity: 0 }, { opacity: 1 }], HANDOVER, landed - HANDOVER);
    }

    running.current = all;
    const mine = flight.current;
    Promise.all(all.map((a) => a.finished))
      .then(async () => {
        if (flight.current !== mine) return;
        // the copies hand over to the real cards underneath
        const out = fly.animate(gone, { duration: HANDOVER, easing: 'ease-out', fill: 'both' });
        running.current.push(out);
        await out.finished;
        if (flight.current === mine) settle(next);
      })
      .catch(() => {
        /* cancelled by another switch or by leaving the page */
      });
  };

  /** The sharpest poster of a movie already loaded in either format. */
  const posterOf = (film: string): HTMLImageElement | null => {
    let best: HTMLImageElement | null = null;
    for (const img of root.current?.querySelectorAll<HTMLImageElement>(
      `[data-film="${CSS.escape(film)}"] img`,
    ) ?? []) {
      if (img.complete && img.naturalWidth > (best?.naturalWidth ?? 0)) best = img;
    }
    return best;
  };

  const option = (v: HomeView, label: string, name: string, Icon: typeof IconGrid) => (
    <button
      type="button"
      className="wf-viewswitch__opt"
      aria-pressed={current === v}
      aria-label={name}
      onClick={() => switchTo(v)}
    >
      <Icon />
      <span>{label}</span>
    </button>
  );
  const other: HomeView = current === 'grade' ? 'carrossel' : 'grade';

  return (
    <div className="wf-home-formats" ref={root}>
      {listable ? (
        <div className="wf-viewswitch__bar">
          <div
            className="wf-viewswitch"
            role="group"
            aria-label="Formato da página"
            data-view={current}
            onPointerEnter={() => warm(other)}
            onFocus={() => warm(other)}
          >
            {option('carrossel', 'Carrossel', 'Ver em carrossel', IconCarousel)}
            {option('grade', 'Grade', 'Ver em grade', IconGrid)}
          </div>
        </div>
      ) : null}
      <div
        className="wf-home-formats__pane"
        ref={(el) => {
          panes.current.carrossel = el;
        }}
        hidden={current !== 'carrossel'}
      >
        <HeroCarousel items={items} active={current === 'carrossel'} />
      </div>
      {listable ? (
        <div
          className="wf-home-formats__pane wf-home-formats__pane--grade"
          ref={(el) => {
            panes.current.grade = el;
          }}
          hidden={current !== 'grade'}
        >
          <MovieGrid items={items} initialFilter={initialFilter} />
        </div>
      ) : null}
      <div className="wf-fly" ref={layer} aria-hidden="true" />
    </div>
  );
}
