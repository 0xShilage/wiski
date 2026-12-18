/**
 * Guia de Winden, shared by both seasons (2026-12-18): the shapes of the data and the spoiler
 * gates. Each season (dark-s1.ts, dark-s2.ts) lists its eras, episodes, places and people; every
 * one of them carries the episode from which it may be shown ("watched through episode N"), and
 * the gates are deliberately late: an episode late costs nothing, an episode early is a spoiler.
 */

/** Every era of the guide; a photo slot is "<person>:<era>", so each year belongs to one season. */
export type Era = '2019' | '1986' | '1953' | '2020' | '2053' | '1921' | '1987' | '1954';

export type Family = 'kahnwald' | 'nielsen' | 'doppler' | 'tiedemann' | 'outros';
export const FAMILIES: { id: Family; label: string }[] = [
  { id: 'kahnwald', label: 'Kahnwald' },
  { id: 'nielsen', label: 'Nielsen' },
  { id: 'doppler', label: 'Doppler' },
  { id: 'tiedemann', label: 'Tiedemann' },
  { id: 'outros', label: 'Outras pessoas' },
];

/** A text that changes as more is shown: the last entry whose `from` ≤ the episode wins. */
export type Staged = { from: number; text: string }[];

export type Place = {
  id: string;
  name: string;
  /** position on the illustrated map (viewBox 1000 × 620) */
  x: number;
  y: number;
  icon:
    | 'cave'
    | 'plant'
    | 'school'
    | 'police'
    | 'house'
    | 'hotel'
    | 'care'
    | 'clock'
    | 'church'
    | 'bunker';
  /** what the place is in each era, and from when */
  eras: Partial<Record<Era, Staged>>;
};

export type Version = {
  era: Era;
  from: number;
  text: Staged;
  places: string[];
};

export type Person = {
  id: string;
  name: string;
  family: Family;
  versions: Version[];
};

export const v = (
  era: Era,
  from: number,
  text: string | Staged,
  places: string[] = [],
): Version => ({
  era,
  from,
  text: typeof text === 'string' ? [{ from, text }] : text,
  places,
});

export type DarkSeason = {
  n: 1 | 2;
  eras: { id: Era; from: number }[];
  /** original German titles */
  episodes: readonly string[];
  places: Place[];
  people: Person[];
  spoilers: { title: string; text: string }[];
};

export function stagedText(text: Staged, ep: number): string | null {
  let out: string | null = null;
  for (const s of text) if (s.from <= ep) out = s.text;
  return out;
}

export type ShownVersion = { person: Person; version: Version; text: string };

/** The gates of one season. */
export function seasonTools(s: DarkSeason) {
  const count = s.episodes.length;
  const erasUnlocked = (ep: number): Era[] => s.eras.filter((e) => e.from <= ep).map((e) => e.id);
  const placesFor = (era: Era, ep: number): (Place & { text: string })[] => {
    if (!erasUnlocked(ep).includes(era)) return [];
    return s.places.flatMap((p) => {
      const text = p.eras[era] ? stagedText(p.eras[era], ep) : null;
      return text ? [{ ...p, text }] : [];
    });
  };
  const peopleFor = (era: Era, ep: number): ShownVersion[] => {
    if (!erasUnlocked(ep).includes(era)) return [];
    return s.people.flatMap((person) =>
      person.versions.flatMap((version) => {
        if (version.from > ep || version.era !== era) return [];
        const text = stagedText(version.text, ep);
        return text ? [{ person, version, text }] : [];
      }),
    );
  };
  const peopleAt = (placeId: string, era: Era, ep: number): ShownVersion[] => {
    const shown = new Set(placesFor(era, ep).map((p) => p.id));
    if (!shown.has(placeId)) return [];
    return peopleFor(era, ep).filter((x) => x.version.places.includes(placeId));
  };
  const placesOf = (x: ShownVersion, era: Era, ep: number): string[] => {
    const shown = new Set(placesFor(era, ep).map((p) => p.id));
    return x.version.places.filter((id) => shown.has(id));
  };
  const clampEpisode = (n: unknown): number => {
    const x = typeof n === 'number' ? n : Number(n);
    return Number.isInteger(x) && x >= 1 && x <= count ? x : 1;
  };
  return { count, erasUnlocked, placesFor, peopleFor, peopleAt, placesOf, clampEpisode };
}

// ── photos: one slot per person per era, filled in from the dashboard ──────────────────────

export const GUIDE_ID = 'dark';

/** "<person>:<era>", the key of a photo (the database CHECK takes exactly this shape). */
export function slotOf(personId: string, era: Era): string {
  return `${personId}:${era}`;
}

export type Slot = {
  slot: string;
  name: string;
  era: Era;
  family: Family;
  from: number;
  season: 1 | 2;
};

export function seasonSlots(s: DarkSeason): Slot[] {
  return s.people.flatMap((p) =>
    p.versions.map((ver) => ({
      slot: slotOf(p.id, ver.era),
      name: p.name,
      era: ver.era,
      family: p.family,
      from: ver.from,
      season: s.n,
    })),
  );
}
