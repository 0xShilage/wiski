/**
 * "Quem pode o quê" (2026-12-24): which places of the panel each moderator sees and changes. The
 * Streamer and the Desenvolvedor always have everything; a moderator has everything too until one
 * of them says otherwise. Refunds, roles and this table stay theirs whatever it says. Client-safe.
 */
import { ADMIN_PLACES, placeOf, type AdminPlaceId, type AdminSection } from './nav';

export const ACCESS_PLACES = [
  { id: 'agenda', label: 'Agenda' },
  { id: 'live', label: 'Live' },
  { id: 'catalogo', label: 'Catálogo' },
  { id: 'financeiro', label: 'Financeiro' },
  { id: 'comunidade', label: 'Comunidade' },
  { id: 'site', label: 'Site' },
  { id: 'redes', label: 'Redes sociais' },
] as const;
export type AccessPlace = (typeof ACCESS_PLACES)[number]['id'];
export const LEVELS = [
  { id: 'edit', label: 'Vê e muda' },
  { id: 'view', label: 'Só vê' },
  { id: 'none', label: 'Não vê' },
] as const;
export type Level = (typeof LEVELS)[number]['id'];
export type AccessMap = Partial<Record<AccessPlace, Level>>;

const RANK: Record<Level, number> = { none: 0, view: 1, edit: 2 };
export const levelOf = (map: AccessMap, place: AccessPlace): Level => map[place] ?? 'edit';

/** A menu place → its line in the table; null = nobody loses it (Hoje, the person's own life). */
export function accessPlaceOf(place: AdminPlaceId): AccessPlace | null {
  const p = ADMIN_PLACES.find((x) => x.id === place)!;
  if (p.area === 'redes') return 'redes';
  if (p.area === 'pessoal' || place === 'hoje') return null;
  return place as AccessPlace;
}

/** The sections a moderator doesn't see. */
export function hiddenSections(map: AccessMap): AdminSection[] {
  return ADMIN_PLACES.flatMap((p) => p.tabs.flatMap((t) => t.links.map((l) => l.id))).filter(
    (id) => {
      const place = accessPlaceOf(placeOf(id).id);
      return place !== null && levelOf(map, place) === 'none';
    },
  );
}

/**
 * The endpoints of each place: /api/v1/admin/<name>/…. Several places: any of them opens it (the
 * live is run from Agenda and from No ar). `openRead`: everyone of the team may read it, because
 * other pages pick titles from it. A unit test demands every folder here.
 */
type Rule = { places: AccessPlace[]; openRead?: true } | 'shared';
export const API_ACCESS: Record<string, Rule> = {
  alerts: { places: ['live'] },
  audit: { places: ['site'] },
  badges: { places: ['comunidade'] },
  bingo: { places: ['live'] },
  birthdays: { places: ['comunidade'] },
  campaigns: { places: ['financeiro', 'catalogo'] },
  catalog: { places: ['catalogo'], openRead: true },
  chat: { places: ['live'] },
  contact: { places: ['comunidade'] },
  'days-off': { places: ['agenda'] },
  feeds: { places: ['redes', 'site'] },
  games: { places: ['catalogo'] },
  goals: { places: ['financeiro', 'live'] },
  guides: { places: ['catalogo'] },
  health: { places: ['site'] },
  links: { places: ['site'] },
  live: { places: ['live', 'agenda'] },
  media: 'shared',
  moderation: { places: ['comunidade'] },
  orders: { places: ['financeiro'] },
  oscars: { places: ['catalogo'] },
  'overlay-keys': { places: ['live'] },
  // always the caller's own records
  personal: 'shared',
  'personal-calendar': 'shared',
  'personal-prefs': 'shared',
  popup: { places: ['site'] },
  releases: { places: ['catalogo'] },
  roleta: { places: ['live'] },
  schedule: { places: ['agenda', 'live'] },
  search: 'shared',
  season: { places: ['site'] },
  session: 'shared',
  sessions: { places: ['agenda', 'live'] },
  settings: { places: ['site'] },
  social: { places: ['redes'] },
  'social-accounts': { places: ['redes'] },
  stats: { places: ['site'] },
  subathon: { places: ['live'] },
  suggestions: { places: ['comunidade'] },
  // only the Streamer and the Desenvolvedor reach it at all
  'team-access': 'shared',
  users: { places: ['comunidade'] },
  vouchers: { places: ['financeiro'] },
};

const BASE = '/api/v1/admin/';
/** What a moderator may do at an address: 'ok', 'hidden' (as if it didn't exist) or 'readonly'. */
export function apiVerdict(
  map: AccessMap,
  path: string,
  mutation: boolean,
): 'ok' | 'hidden' | 'readonly' {
  if (!path.startsWith(BASE)) return 'ok';
  const [name, second] = path.slice(BASE.length).split('/');
  // ready answers belong to Mensagens
  const rule: Rule | undefined =
    name === 'social' && second === 'reply' ? { places: ['comunidade'] } : API_ACCESS[name ?? ''];
  if (rule === 'shared') return 'ok';
  // an endpoint nobody classified is closed to whoever has any limit
  const level = rule
    ? Math.max(...rule.places.map((p) => RANK[levelOf(map, p)]))
    : Object.keys(map).length
      ? 0
      : 2;
  const openRead = !!rule?.openRead;
  if (level === 2 || (!mutation && (level === 1 || openRead))) return 'ok';
  return level === 1 || openRead ? 'readonly' : 'hidden';
}
