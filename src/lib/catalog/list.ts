/** The catalog as one list (2026-12-24): its filters and what each title can take. Pure. */
export type ListedTitle = {
  id: string;
  kind: 'MOVIE' | 'SERIES' | 'FRANCHISE' | 'ANIME';
  status: string;
  title: string;
  reserved: boolean;
  missing: { message: string }[];
  campaign: { state: string; goalCents: number; raisedCents: number } | null;
};
export const SITUATIONS = [
  { id: 'todos', label: 'Tudo' },
  { id: 'ar', label: 'No ar' },
  { id: 'fila', label: 'Na Fila' },
  { id: 'rascunho', label: 'Rascunhos' },
  { id: 'assistido', label: 'Assistidos' },
  { id: 'arquivado', label: 'Arquivados' },
  { id: 'falta', label: 'Falta algo' },
] as const;
export type Situation = (typeof SITUATIONS)[number]['id'];

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function inSituation(t: ListedTitle, s: Situation): boolean {
  switch (s) {
    case 'todos':
      return t.status !== 'ARCHIVED';
    case 'arquivado':
      return t.status === 'ARCHIVED';
    case 'ar':
      return t.status === 'ACTIVE';
    case 'fila':
      return t.status === 'SPONSORED' || t.status === 'FUNDED';
    case 'rascunho':
      return t.status === 'DRAFT';
    case 'assistido':
      return t.status === 'WATCHED';
    case 'falta':
      return t.missing.length > 0;
  }
}

export function filterTitles<T extends ListedTitle>(
  list: T[],
  f: { kind: ListedTitle['kind'] | null; situation: Situation; find: string },
): T[] {
  const q = plain(f.find.trim());
  return list
    .filter(
      (t) =>
        (!f.kind || t.kind === f.kind) &&
        inSituation(t, f.situation) &&
        (!q || plain(t.title).includes(q)),
    )
    .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
}

/** A campaign still waiting for money: its deadline and goal can change. */
export const hasOpenCampaign = (t: ListedTitle) =>
  t.campaign?.state === 'OPEN' || t.campaign?.state === 'PAUSED';
/** The server says the same ("Substituir"): on air or watched, with no money or Pix in it. */
export const canArchive = (t: ListedTitle) =>
  t.status === 'WATCHED' ||
  (t.status === 'ACTIVE' && !t.reserved && !(t.campaign && t.campaign.raisedCents > 0));
