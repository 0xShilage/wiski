/**
 * The home page's two formats (2026-12-21): "carrossel" (the hero carousel) and "grade" (every
 * available movie at once), one at a time, with a switch that stays in the same place. The
 * choice is kept in a cookie (no personal data: just the format's name), so the server renders
 * the right one and nothing flips after the page arrives. Pure: shared by the page, the client
 * component and the tests.
 */
export type HomeView = 'carrossel' | 'grade';

export const HOME_VIEW_COOKIE = '__Host-wf_home_view';
export const HOME_VIEW_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * The format to open with. A link with a filter or a sort on (`/?genero=Terror`) is about the
 * list, so it opens the grid; otherwise the visitor's last choice; otherwise the carousel.
 */
export function initialHomeView(cookie: string | undefined, filtered: boolean): HomeView {
  if (filtered) return 'grade';
  return cookie === 'grade' ? 'grade' : 'carrossel';
}

export type Box = { x: number; y: number; w: number; h: number };

/** Signed distance from the current movie on the endless carousel (−2 = two to the left). */
export function ringDistance(index: number, current: number, count: number): number {
  const d = (((index - current) % count) + count) % count;
  return d > count / 2 ? d - count : d;
}

/** Posters are 2:3; the flying copy keeps that shape and is cropped to the card it leaves. */
export const POSTER_RATIO = 1.5;

/**
 * Where a poster copy of width `w` (2:3) must be to cover `box`: moved and scaled only (cheap to
 * animate), with the same amount cropped off its top and bottom when the card is less tall than
 * a poster (the carousel's cards are).
 */
export function flightFrame(box: Box, w: number) {
  const scale = box.w / w;
  const crop = Math.max(0, (w * POSTER_RATIO - box.h / scale) / 2);
  return { x: box.x, y: box.y - crop * scale, scale, crop };
}

/** The box a flying copy covers right now: the way back from `flightFrame`. */
export function boxOfFlight(copy: Box, w: number, crop: number): Box {
  const scale = copy.w / w;
  return { x: copy.x, y: copy.y + crop * scale, w: copy.w, h: copy.h - 2 * crop * scale };
}

export function overlapsY(box: Box, top: number, bottom: number): boolean {
  return box.y < bottom && box.y + box.h > top;
}
