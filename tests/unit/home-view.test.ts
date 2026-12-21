import { describe, expect, it } from 'vitest';
import {
  boxOfFlight,
  flightFrame,
  initialHomeView,
  overlapsY,
  ringDistance,
} from '@/lib/catalog/home-view';

describe('home page formats (2026-12-21)', () => {
  it('opens on the carousel, on the last choice, or on the grid for a filtered link', () => {
    expect(initialHomeView(undefined, false)).toBe('carrossel');
    expect(initialHomeView('grade', false)).toBe('grade');
    expect(initialHomeView('carrossel', false)).toBe('carrossel');
    expect(initialHomeView('<script>', false)).toBe('carrossel'); // anything unknown
    expect(initialHomeView('carrossel', true)).toBe('grade');
  });

  it('counts the shortest way around the endless carousel', () => {
    expect([0, 1, 5, 6, 7, 11].map((i) => ringDistance(i, 0, 12))).toEqual([0, 1, 5, 6, -5, -1]);
    expect(ringDistance(0, 11, 12)).toBe(1);
    expect(ringDistance(0, 0, 1)).toBe(0);
  });

  it('a copy covers a grid poster whole, and a carousel card cropped top and bottom', () => {
    expect(flightFrame({ x: 10, y: 20, w: 200, h: 300 }, 200)).toEqual({
      x: 10,
      y: 20,
      scale: 1,
      crop: 0,
    });
    const card = { x: 500, y: 600, w: 150, h: 200 };
    const f = flightFrame(card, 200);
    expect(f.scale).toBe(0.75);
    // what is left after the crop is exactly the card
    expect((300 - 2 * f.crop) * f.scale).toBeCloseTo(200);
    expect(f.y + f.crop * f.scale).toBeCloseTo(600);
    // and back: an interrupted flight starts again from what is on the screen
    const copy = { x: f.x, y: f.y, w: 200 * f.scale, h: 300 * f.scale };
    const back = boxOfFlight(copy, 200, f.crop);
    for (const k of ['x', 'y', 'w', 'h'] as const) expect(back[k]).toBeCloseTo(card[k]);
  });

  it('knows what is on the screen', () => {
    const b = { x: 0, y: 100, w: 10, h: 50 };
    expect(overlapsY(b, 0, 101)).toBe(true);
    expect(overlapsY(b, 0, 100)).toBe(false);
    expect(overlapsY(b, 150, 900)).toBe(false);
  });
});
