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

export const OSCAR_CATEGORIES: { key: string; name: string }[] = [
  { key: 'filme', name: 'Melhor filme' },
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
  categories: OSCAR_CATEGORIES.map((c) => ({ ...c, note: null, nominees: [] })),
};

/**
 * Admin › Oscar edits each category as text, one contender per line: "Nome — Filme" (an en or em
 * dash, or " - ", separates the film), and a leading "*" marks the winner. These two turn that
 * text into nominees and back.
 */
export function parseNomineeLines(text: string): OscarNominee[] {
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

export function nomineeLines(nominees: OscarNominee[]): string {
  return nominees
    .map((n) => `${n.winner ? '* ' : ''}${n.name}${n.work ? ` — ${n.work}` : ''}`)
    .join('\n');
}

/** The Oscar tab sits in the header bar until the day after the ceremony, then moves to "Mais". */
export const OSCARS_BAR_UNTIL = '2027-03-15T15:00:00.000Z';
export function oscarsInBar(now: Date = new Date()): boolean {
  return now.getTime() <= Date.parse(OSCARS_BAR_UNTIL);
}
