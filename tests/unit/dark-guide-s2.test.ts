/**
 * Guia de Winden, 2ª temporada (2026-12-18): the same spoiler gates as the first season, on the
 * second season's data, and photo slots that never clash with the first season's.
 */
import { describe, expect, it } from 'vitest';
import { seasonTools } from '@/lib/guides/dark-core';
import { allSlots } from '@/lib/guides/dark-s1';
import {
  allSlotsS2,
  DARK_S2,
  EPISODES_S2,
  ERAS_S2,
  PEOPLE_S2,
  PLACES_S2,
  SPOILERS_S2,
} from '@/lib/guides/dark-s2';

const T = seasonTools(DARK_S2);
const eraFrom = Object.fromEntries(ERAS_S2.map((e) => [e.id, e.from]));
const placeIds = new Set(PLACES_S2.map((p) => p.id));
const ids = (xs: { person: { id: string } }[]) => xs.map((x) => x.person.id);

describe('the data', () => {
  it('eight episodes; ids unique; every link points at a known place', () => {
    expect(EPISODES_S2).toHaveLength(8);
    expect(T.count).toBe(8);
    expect(new Set(PLACES_S2.map((p) => p.id)).size).toBe(PLACES_S2.length);
    expect(new Set(PEOPLE_S2.map((p) => p.id)).size).toBe(PEOPLE_S2.length);
    for (const p of PEOPLE_S2)
      for (const ver of p.versions)
        for (const id of ver.places) expect(placeIds.has(id), `${p.id} → ${id}`).toBe(true);
  });
  it('only second-season eras, nothing dated before its era opens, staged texts only grow', () => {
    for (const p of PLACES_S2)
      for (const [era, staged] of Object.entries(p.eras)) {
        expect(eraFrom[era], `${p.id} ${era}`).toBeDefined();
        expect(staged![0]!.from, `${p.id} ${era}`).toBeGreaterThanOrEqual(eraFrom[era]!);
      }
    for (const p of PEOPLE_S2) {
      expect(new Set(p.versions.map((x) => x.era)).size, p.id).toBe(p.versions.length);
      for (const ver of p.versions) {
        expect(eraFrom[ver.era], `${p.id} ${ver.era}`).toBeDefined();
        expect(ver.from, `${p.id} ${ver.era}`).toBeGreaterThanOrEqual(eraFrom[ver.era]!);
        expect(ver.text[0]!.from).toBe(ver.from);
        for (const s of ver.text) expect(s.from).toBeLessThanOrEqual(8);
      }
    }
  });
});

describe('the gates', () => {
  it('2020, 2053 and 1921 from the first episode; 1987 from the second; 1954 from the third', () => {
    expect(T.erasUnlocked(1)).toEqual(['2020', '2053', '1921']);
    expect(T.erasUnlocked(2)).toEqual(['2020', '2053', '1921', '1987']);
    expect(T.erasUnlocked(3)).toEqual(['2020', '2053', '1921', '1987', '1954']);
    expect(T.placesFor('1954', 2)).toEqual([]);
    expect(T.peopleFor('1987', 1)).toEqual([]);
  });
  it('who appears when', () => {
    expect(ids(T.peopleFor('1921', 3))).not.toContain('adam');
    expect(ids(T.peopleFor('1921', 4))).toContain('adam');
    expect(ids(T.peopleFor('1921', 3))).not.toContain('jonas');
    expect(ids(T.peopleFor('1954', 6))).not.toContain('hannah');
    expect(ids(T.peopleFor('1954', 7))).toContain('hannah');
    expect(T.placesFor('2020', 3).map((p) => p.id)).not.toContain('bunker');
    expect(T.placesFor('2020', 4).map((p) => p.id)).toContain('bunker');
    for (const era of ['2020', '2053', '1921'] as const)
      for (const s of T.peopleFor(era, 1)) expect(s.version.from).toBe(1);
  });
  it('going back an episode never shows more', () => {
    for (const { id: era } of ERAS_S2)
      for (let ep = 2; ep <= 8; ep++) {
        const now = new Set(ids(T.peopleFor(era, ep)));
        for (const s of T.peopleFor(era, ep - 1)) expect(now.has(s.person.id)).toBe(true);
        expect(T.placesFor(era, ep - 1).length).toBeLessThanOrEqual(T.placesFor(era, ep).length);
      }
  });
  it('a place lists only people shown there in that era', () => {
    expect(ids(T.peopleAt('clinica', '1987', 2))).toEqual(['ulrich']);
    expect(T.peopleAt('bunker', '2020', 3)).toEqual([]);
  });
  it('the episode from a link or storage is clamped to eight', () => {
    expect(T.clampEpisode('8')).toBe(8);
    expect(T.clampEpisode('9')).toBe(1);
    expect(T.clampEpisode('0')).toBe(1);
  });
});

describe('photo slots and spoilers', () => {
  it('second-season slots have the database shape and never clash with the first season', () => {
    const s1 = new Set(allSlots().map((s) => s.slot));
    const s2 = allSlotsS2();
    expect(new Set(s2.map((s) => s.slot)).size).toBe(s2.length);
    for (const s of s2) {
      expect(s.slot).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*:(?:19\d{2}|20\d{2})$/);
      expect(s1.has(s.slot), s.slot).toBe(false);
      expect(s.season).toBe(2);
    }
  });
  it('the big reveals are only in the spoiler list', () => {
    expect(SPOILERS_S2.length).toBeGreaterThan(4);
    const safe = JSON.stringify({ PEOPLE_S2, PLACES_S2 });
    for (const leak of [
      'próprio Jonas',
      'pai de Charlotte',
      'mãe de Charlotte',
      'apocalipse',
      'suicídio',
      'diabo',
      '27 de junho',
      'outro mundo',
      'Sic Mundus',
    ])
      expect(safe.includes(leak), leak).toBe(false);
  });
});
