/**
 * The Oscar page (2026-12-12): a countdown to the ceremony and a board with every category and its
 * contenders. The board is edited in Admin › Oscar (AppSetting `oscars`); until it is saved the
 * page shows these defaults: the 99th ceremony and its 24 categories, with no contenders yet.
 *
 * Dates from the Academy (press release of 2026-04-07): shortlists on 2026-12-15, nominations on
 * 2027-01-21, ceremony on Sunday 2027-03-14 at 7 p.m. ET (US summer time starts that same day, so
 * 23:00 UTC, 20:00 in Brasília).
 */
export type OscarNominee = {
  /**
   * stable id on the board (2026-12-13): guesses point here, so a fixed typo or a reordered list
   * keeps them. Since the 99th edition one actor can be nominated twice in a category, so the name
   * alone is not a key. 1–16 of a–z0–9.
   */
  id: string;
  /** the person, song or film nominated */
  name: string;
  /** the film, for people and songs; null when the nominee is the film itself */
  work: string | null;
  winner: boolean;
};

export type OscarCategory = {
  key: string;
  name: string;
  /** a short line under the name, e.g. "Pré-lista de 15 filmes" (shortlists, Dec 15) */
  note: string | null;
  nominees: OscarNominee[];
};

export type OscarsBoard = {
  /** the 99th, 100th… ceremony */
  edition: number;
  /** ISO date-time of the ceremony's start */
  ceremonyAt: string;
  /** the day the Academy announces the nominees (São Paulo date) */
  nominationsOn: string;
  categories: OscarCategory[];
};

/**
 * The 24 categories of the 99th edition. `expected`: how many nominees the Academy names (five in
 * every category, ten for Best Picture), shown in Admin › Oscar as a guide.
 */
export const OSCAR_CATEGORIES: { key: string; name: string; expected?: number }[] = [
  { key: 'filme', name: 'Melhor filme', expected: 10 },
  { key: 'direcao', name: 'Melhor direção' },
  { key: 'ator', name: 'Melhor ator' },
  { key: 'atriz', name: 'Melhor atriz' },
  { key: 'ator-coadjuvante', name: 'Melhor ator coadjuvante' },
  { key: 'atriz-coadjuvante', name: 'Melhor atriz coadjuvante' },
  { key: 'roteiro-original', name: 'Melhor roteiro original' },
  { key: 'roteiro-adaptado', name: 'Melhor roteiro adaptado' },
  { key: 'animacao', name: 'Melhor animação' },
  { key: 'internacional', name: 'Melhor filme internacional' },
  { key: 'documentario', name: 'Melhor documentário' },
  { key: 'elenco', name: 'Melhor seleção de elenco' },
  { key: 'fotografia', name: 'Melhor fotografia' },
  { key: 'montagem', name: 'Melhor montagem' },
  { key: 'design-de-producao', name: 'Melhor design de produção' },
  { key: 'figurino', name: 'Melhor figurino' },
  { key: 'maquiagem', name: 'Melhor maquiagem e penteados' },
  { key: 'trilha', name: 'Melhor trilha sonora original' },
  { key: 'cancao', name: 'Melhor canção original' },
  { key: 'som', name: 'Melhor som' },
  { key: 'efeitos-visuais', name: 'Melhores efeitos visuais' },
  { key: 'curta-animacao', name: 'Melhor curta de animação' },
  { key: 'curta-live-action', name: 'Melhor curta-metragem em live-action' },
  { key: 'curta-documentario', name: 'Melhor documentário em curta-metragem' },
];

export const OSCARS_DEFAULT: OscarsBoard = {
  edition: 99,
  ceremonyAt: '2027-03-14T23:00:00.000Z',
  nominationsOn: '2027-01-21',
  categories: OSCAR_CATEGORIES.map((c) => ({ key: c.key, name: c.name, note: null, nominees: [] })),
};

/**
 * Admin › Oscar edits each category as text, one contender per line: "Nome — Filme" (an en or em
 * dash, or " - ", separates the film), and a leading "*" marks the winner. These two turn that
 * text into nominees and back.
 */
export type NomineeLine = Omit<OscarNominee, 'id'>;

/** Nominees the Academy names in a category (5; 10 for Best Picture). */
export function expectedNominees(key: string): number {
  return OSCAR_CATEGORIES.find((c) => c.key === key)?.expected ?? 5;
}

export function parseNomineeLines(text: string): NomineeLine[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const winner = line.startsWith('*');
      const body = winner ? line.slice(1).trim() : line;
      const sep = /\s[—–-]\s/u.exec(body);
      const name = sep ? body.slice(0, sep.index).trim() : body;
      const work = sep ? body.slice(sep.index + sep[0].length).trim() : '';
      return name && work ? { name, work, winner } : { name: body, work: null, winner };
    });
}

export function nomineeLines(nominees: NomineeLine[]): string {
  return nominees
    .map((n) => `${n.winner ? '* ' : ''}${n.name}${n.work ? ` — ${n.work}` : ''}`)
    .join('\n');
}

/**
 * Gives the lines typed in Admin › Oscar the ids of the nominees they were (2026-12-13), so
 * guesses survive an edit: the same name and film keep their id; when the list keeps its length,
 * a changed line keeps the id of the line it replaced (a fixed typo); anything else is new.
 */
export function assignNomineeIds(
  prev: OscarNominee[],
  next: NomineeLine[],
  newId: () => string,
): OscarNominee[] {
  const same = (a: NomineeLine, b: NomineeLine) =>
    a.name.toLowerCase() === b.name.toLowerCase() &&
    (a.work ?? '').toLowerCase() === (b.work ?? '').toLowerCase();
  const used = new Set<string>();
  const ids: (string | null)[] = next.map((n) => {
    const hit = prev.find((p) => !used.has(p.id) && same(p, n));
    if (!hit) return null;
    used.add(hit.id);
    return hit.id;
  });
  if (prev.length === next.length) {
    ids.forEach((id, i) => {
      const p = prev[i]!;
      if (id === null && !used.has(p.id)) {
        ids[i] = p.id;
        used.add(p.id);
      }
    });
  }
  return next.map((n, i) => {
    let id = ids[i];
    if (!id) {
      do id = newId();
      while (used.has(id));
      used.add(id);
    }
    return { id, ...n };
  });
}

/** A random nominee id: 8 of a–z0–9. */
export function randomNomineeId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => '0123456789abcdefghijklmnopqrstuvwxyz'[b % 36]).join('');
}

/** The winner's id in each category that has one. */
export function oscarWinners(board: OscarsBoard): Map<string, string> {
  const out = new Map<string, string>();
  for (const c of board.categories) {
    const w = c.nominees.find((n) => n.winner);
    if (w) out.set(c.key, w.id);
  }
  return out;
}

/** The Oscar tab sits in the header bar until the day after the ceremony, then moves to "Mais". */
export const OSCARS_BAR_UNTIL = '2027-03-15T15:00:00.000Z';
export function oscarsInBar(now: Date = new Date()): boolean {
  return now.getTime() <= Date.parse(OSCARS_BAR_UNTIL);
}
