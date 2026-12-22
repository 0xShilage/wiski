/**
 * The tabs (11 §3): Catálogo · Fila · Cronograma · Assistidos · Avaliações · Sugestões · Roleta ·
 * Links · Perfil. Catálogo (2026-12-22) holds Filmes, Séries, Franquias and Animes. Fila (2026-11-09): what is paid and waiting. Roleta (2026-11-04): the daily wheel of fortune. No search. Cronograma (2026-10-31): what is booked on the next
 * lives. Sugestões and Links (Phase 6). Assistidos (2026-11-01): everything already watched.
 *
 * Phones show the `mobile: 'bar'` tabs plus "Mais", which opens the `more` ones. Desktop
 * (2026-11-09, thirteen tabs no longer fit next to the logo) shows the `desktop: 'bar'` tabs plus
 * its own "Mais" menu with the rest.
 */
export const NAV_ITEMS = [
  {
    // 2026-12-22: Filmes, Séries, Franquias and Animes under one tab (CATALOG_TABS, CatalogTabs)
    href: '/',
    desktop: 'bar',
    label: 'Catálogo',
    mobile: 'bar',
    match: (p: string) => p === '/' || /^\/(?:filmes|series|franquias|animes)(?:\/|$)/.test(p),
  },
  {
    href: '/jogos',
    desktop: 'more',
    label: 'Jogos',
    mobile: 'more',
    match: (p: string) => p.startsWith('/jogos'),
  },
  {
    href: '/fila',
    desktop: 'bar',
    label: 'Fila',
    mobile: 'bar',
    match: (p: string) => p.startsWith('/fila'),
  },
  {
    href: '/cronograma',
    desktop: 'bar',
    label: 'Cronograma',
    mobile: 'bar',
    match: (p: string) => p.startsWith('/cronograma'),
  },
  {
    // 2026-12-12: in the header bar until the day after the ceremony, then in "Mais" (NavLinks)
    href: '/oscar',
    desktop: 'bar',
    label: 'Oscar',
    mobile: 'more',
    match: (p: string) => p.startsWith('/oscar'),
  },
  {
    href: '/assistidos',
    desktop: 'more',
    label: 'Assistidos',
    mobile: 'more',
    match: (p: string) => p.startsWith('/assistidos'),
  },
  {
    href: '/avaliacoes',
    desktop: 'more',
    label: 'Avaliações',
    mobile: 'more',
    match: (p: string) => p.startsWith('/avaliacoes'),
  },
  {
    href: '/sugestoes',
    desktop: 'more',
    label: 'Sugestões',
    mobile: 'more',
    match: (p: string) => p.startsWith('/sugestoes'),
  },
  {
    href: '/roleta',
    desktop: 'more',
    label: 'Roleta',
    mobile: 'more',
    match: (p: string) => p.startsWith('/roleta'),
  },
  {
    href: '/bingo',
    desktop: 'more',
    label: 'Bingo',
    mobile: 'more',
    match: (p: string) => p.startsWith('/bingo'),
  },
  {
    href: '/emblemas',
    desktop: 'more',
    label: 'Emblemas',
    mobile: 'more',
    match: (p: string) => p.startsWith('/emblemas'),
  },
  {
    href: '/apoiadores',
    desktop: 'more',
    label: 'Apoiadores',
    mobile: 'more',
    match: (p: string) => p.startsWith('/apoiadores'),
  },
  {
    href: '/aniversarios',
    desktop: 'more',
    label: 'Aniversários',
    mobile: 'more',
    match: (p: string) => p.startsWith('/aniversarios'),
  },
  {
    href: '/links',
    desktop: 'more',
    label: 'Links',
    mobile: 'more',
    match: (p: string) => p.startsWith('/links'),
  },
  {
    href: '/perfil',
    desktop: 'bar',
    label: 'Perfil',
    mobile: 'bar',
    match: (p: string) =>
      p.startsWith('/perfil') || p.startsWith('/bem-vindo') || p.startsWith('/u/'),
  },
] as const;

export type NavItem = (typeof NAV_ITEMS)[number];

/** The pages under "Catálogo" (2026-12-22): each keeps its own address and design. */
export const CATALOG_TABS = [
  { href: '/', label: 'Filmes' },
  { href: '/series', label: 'Séries' },
  { href: '/franquias', label: 'Franquias' },
  { href: '/animes', label: 'Animes' },
] as const;

/**
 * Footer links (11 §3). `drawer` ones also sit under the line in the desktop "Mais" drawer
 * (2026-11-09), like the secondary list in HBO Max's menu.
 */
export const INFO_LINKS = [
  { href: '/ranking', label: 'Ranking', drawer: true },
  { href: '/privacidade', label: 'Termos e privacidade', drawer: true },
  { href: '/reembolso', label: 'Reembolso', drawer: true },
  { href: '/privacidade#secao-1', label: 'Canal de privacidade (LGPD)', drawer: false },
  { href: '/media-kit', label: 'Media kit', drawer: true },
  { href: '/contato', label: 'Contato', drawer: true },
] as const;
