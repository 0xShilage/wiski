/**
 * The admin panel's sections, grouped by task (2026-12-19, "navegação nova"): one list for the
 * sidebar, the phone's "Mais" sheet, the quick search and the breadcrumbs. Client-safe.
 */

export type AdminSection =
  | 'hoje'
  | 'ao-vivo'
  | 'agenda'
  | 'chat'
  | 'overlays'
  | 'roleta'
  | 'bingo'
  | 'subathon'
  | 'catalogo'
  | 'assistidos'
  | 'estreias'
  | 'guias'
  | 'pedidos'
  | 'cupons'
  | 'metas'
  | 'moderacao'
  | 'sugestoes'
  | 'pessoas'
  | 'aniversarios'
  | 'emblemas'
  | 'contato'
  | 'oscar'
  | 'jogos'
  | 'aparencia'
  | 'links'
  | 'media-kit'
  | 'analise'
  | 'configuracoes'
  | 'auditoria';

/** What waits for someone (the badges). */
export type AdminCounts = {
  /** reviews waiting for moderation */
  waiting: number;
  /** orders needing a decision */
  attention: number;
  /** unread contact messages */
  unread: number;
  /** new title suggestions */
  suggestions: number;
  /** Roleta prizes waiting */
  roleta: number;
  /** campaigns that pause within 3 days, or already paused (deadline passed) */
  campaigns: number;
};

export type AdminGroupId =
  'live' | 'catalogo' | 'financeiro' | 'comunidade' | 'eventos' | 'site' | 'sistema';

export type AdminLink = {
  id: AdminSection;
  label: string;
  /** extra words the quick search also matches */
  keywords?: string;
  badge?: keyof AdminCounts;
};

export type AdminGroup = { id: AdminGroupId; label: string; links: AdminLink[] };

export const ADMIN_GROUPS: AdminGroup[] = [
  {
    id: 'live',
    label: 'Live',
    links: [
      { id: 'ao-vivo', label: 'Modo ao vivo', keywords: 'live agora transmissão' },
      { id: 'agenda', label: 'Agenda da live', keywords: 'sessões fila cronograma' },
      { id: 'chat', label: 'Chat da live', keywords: 'twitch bot mensagem' },
      { id: 'overlays', label: 'Overlays (OBS)', keywords: 'obs alertas widgets' },
      { id: 'roleta', label: 'Roleta', badge: 'roleta' },
      { id: 'bingo', label: 'Bingo' },
      { id: 'subathon', label: 'Subathon', keywords: 'contagem timer' },
    ],
  },
  {
    id: 'catalogo',
    label: 'Catálogo',
    links: [
      { id: 'catalogo', label: 'Catálogo', keywords: 'filmes séries franquias animes títulos' },
      { id: 'assistidos', label: 'Assistidos', keywords: 'vistos' },
      { id: 'estreias', label: 'Estreias', keywords: 'lançamentos temporadas' },
      { id: 'guias', label: 'Guia de Winden', keywords: 'dark fotos' },
    ],
  },
  {
    id: 'financeiro',
    label: 'Financeiro',
    links: [
      {
        id: 'pedidos',
        label: 'Pedidos',
        keywords: 'pix pagamentos já pago reembolso',
        badge: 'attention',
      },
      { id: 'cupons', label: 'Cupons', keywords: 'desconto voucher' },
      { id: 'metas', label: 'Metas', keywords: 'meta total objetivo' },
    ],
  },
  {
    id: 'comunidade',
    label: 'Comunidade',
    links: [
      { id: 'moderacao', label: 'Moderação', keywords: 'avaliações denúncias', badge: 'waiting' },
      { id: 'sugestoes', label: 'Sugestões', badge: 'suggestions' },
      { id: 'pessoas', label: 'Pessoas', keywords: 'usuários contas cargos' },
      { id: 'aniversarios', label: 'Aniversários' },
      { id: 'emblemas', label: 'Emblemas', keywords: 'badges conquistas' },
      { id: 'contato', label: 'Contato', keywords: 'mensagens e-mail', badge: 'unread' },
    ],
  },
  {
    id: 'eventos',
    label: 'Eventos',
    links: [
      { id: 'oscar', label: 'Oscar', keywords: 'palpites cerimônia' },
      { id: 'jogos', label: 'Jogos', keywords: 'games' },
    ],
  },
  {
    id: 'site',
    label: 'Site',
    links: [
      { id: 'aparencia', label: 'Aparência', keywords: 'tema natal popup' },
      { id: 'links', label: 'Links', keywords: 'redes sociais' },
      { id: 'media-kit', label: 'Media kit', keywords: 'patrocínio marcas' },
      { id: 'analise', label: 'Análise', keywords: 'estatísticas números' },
    ],
  },
  {
    id: 'sistema',
    label: 'Sistema',
    links: [
      { id: 'configuracoes', label: 'Configurações', keywords: 'ajustes preços' },
      { id: 'auditoria', label: 'Auditoria', keywords: 'histórico registro' },
    ],
  },
];

/** Groups open the first time (then each person's choice is kept in a cookie). */
export const ADMIN_GROUPS_OPEN_BY_DEFAULT: AdminGroupId[] = ['live', 'financeiro', 'comunidade'];
/** The cookie that keeps which groups are open: their ids joined by ".", or "-" for none. */
export const ADMIN_NAV_COOKIE = '__Host-wf-admin-nav';

export function adminHref(id: AdminSection): string {
  return `/admin/${id}`;
}

export function groupOf(id: AdminSection): AdminGroup | undefined {
  return ADMIN_GROUPS.find((g) => g.links.some((l) => l.id === id));
}

export function labelOf(id: AdminSection): string {
  if (id === 'hoje') return 'Hoje';
  return groupOf(id)?.links.find((l) => l.id === id)?.label ?? id;
}

/** Everything waiting, for the "Hoje" badge. */
export function totalPending(c: AdminCounts): number {
  return c.waiting + c.attention + c.unread + c.suggestions + c.roleta + c.campaigns;
}

/** Reads the cookie's value; unknown ids are ignored, no cookie = the defaults. */
export function parseOpenGroups(value: string | undefined): AdminGroupId[] {
  if (value === undefined) return [...ADMIN_GROUPS_OPEN_BY_DEFAULT];
  if (value === '-') return [];
  const known = new Set(ADMIN_GROUPS.map((g) => g.id));
  return value.split('.').filter((v): v is AdminGroupId => known.has(v as AdminGroupId));
}

export function serializeOpenGroups(open: AdminGroupId[]): string {
  return open.length ? open.join('.') : '-';
}

/** Lower case, no accents: "Moderação" and "moderacao" match. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

/** The sections the quick search shows for `q` (label, group or keywords). */
export function matchSections(q: string, hidden: AdminSection[] = []): AdminLink[] {
  const f = fold(q);
  if (!f) return [];
  const out: AdminLink[] = [];
  for (const g of ADMIN_GROUPS) {
    for (const l of g.links) {
      if (hidden.includes(l.id)) continue;
      const hay = fold(`${l.label} ${g.label} ${l.keywords ?? ''}`);
      if (hay.includes(f)) out.push(l);
    }
  }
  return out;
}
