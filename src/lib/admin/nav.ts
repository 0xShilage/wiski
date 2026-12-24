/**
 * The admin panel's sections (2026-12-24, "painel novo"): three areas (the site, your own life, the
 * social networks), each with a few places, each place with a few tabs. A tab is one page, or a small set of pages shown as chips (Brincadeiras: Roleta, Bingo, Subathon).
 * One list for the side menu, the tabs, the phone's "Mais" sheet and the quick search. Client-safe.
 */

export type AdminSection =
  | 'hoje'
  | 'ao-vivo'
  | 'agenda'
  | 'agenda-mes'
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
  | 'vaquinhas'
  | 'cupons'
  | 'moderacao'
  | 'sugestoes'
  | 'pessoas'
  | 'aniversarios'
  | 'emblemas'
  | 'contato'
  | 'oscar'
  | 'jogos'
  | 'aparencia'
  | 'tendencias'
  | 'links'
  | 'analise'
  | 'configuracoes'
  | 'auditoria'
  | 'vida'
  | 'vida-agenda'
  | 'financas'
  | 'rotina'
  | 'planos'
  | 'redes'
  | 'plataformas'
  | 'calendario'
  | 'ideias'
  | 'criar-post'
  | 'em-alta'
  | 'noticias';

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

export type AdminAreaId = 'site' | 'pessoal' | 'redes';
export const ADMIN_AREAS: { id: AdminAreaId; label: string }[] = [
  { id: 'pessoal', label: 'Vida pessoal' },
  { id: 'redes', label: 'Redes sociais' },
  { id: 'site', label: 'Site' },
];

export type AdminPlaceId =
  | 'hoje'
  | 'agenda'
  | 'live'
  | 'catalogo'
  | 'financeiro'
  | 'comunidade'
  | 'site'
  | 'vida'
  | 'vida-agenda'
  | 'vida-financas'
  | 'vida-rotina'
  | 'vida-planos'
  | 'redes'
  | 'redes-plataformas'
  | 'redes-calendario'
  | 'redes-criar'
  | 'redes-alta'
  | 'redes-noticias';

export type AdminLink = {
  id: AdminSection;
  label: string;
  /** extra words the quick search also matches */
  keywords?: string;
  badge?: keyof AdminCounts;
};

/** One tab: its label and the page (or pages, shown as chips under the tabs) it holds. */
export type AdminTab = { label: string; links: AdminLink[] };

export type AdminPlace = { id: AdminPlaceId; area: AdminAreaId; label: string; tabs: AdminTab[] };

const tab = (link: AdminLink): AdminTab => ({ label: link.label, links: [link] });

const one = (id: AdminPlaceId, area: AdminAreaId, link: AdminLink): AdminPlace => ({
  id,
  area,
  label: link.label,
  tabs: [tab(link)],
});

export const ADMIN_PLACES: AdminPlace[] = [
  {
    id: 'hoje',
    area: 'site',
    label: 'Hoje',
    tabs: [tab({ id: 'hoje', label: 'Hoje', keywords: 'início' })],
  },
  {
    id: 'agenda',
    area: 'site',
    label: 'Agenda',
    tabs: [
      tab({ id: 'agenda', label: 'Lives', keywords: 'montar sessões fila cronograma' }),
      tab({ id: 'agenda-mes', label: 'Mês', keywords: 'calendário prazos folgas estreias' }),
    ],
  },
  {
    id: 'live',
    area: 'site',
    label: 'Live',
    tabs: [
      tab({ id: 'ao-vivo', label: 'No ar', keywords: 'modo ao vivo agora transmissão' }),
      {
        label: 'Brincadeiras',
        links: [
          { id: 'roleta', label: 'Roleta', keywords: 'prêmios', badge: 'roleta' },
          { id: 'bingo', label: 'Bingo', keywords: 'cartela' },
          { id: 'subathon', label: 'Subathon', keywords: 'contagem timer' },
        ],
      },
      {
        label: 'OBS e chat',
        links: [
          { id: 'overlays', label: 'Telas do OBS', keywords: 'overlays alertas voz widgets' },
          { id: 'chat', label: 'Chat da live', keywords: 'twitch bot mensagem anúncios' },
        ],
      },
    ],
  },
  {
    id: 'catalogo',
    area: 'site',
    label: 'Catálogo',
    tabs: [
      tab({
        id: 'catalogo',
        label: 'Títulos',
        keywords: 'filmes séries franquias animes',
      }),
      tab({ id: 'assistidos', label: 'Assistidos', keywords: 'vistos' }),
      tab({ id: 'estreias', label: 'Estreias', keywords: 'lançamentos temporadas' }),
      {
        label: 'Especiais',
        links: [
          { id: 'guias', label: 'Guia de Winden', keywords: 'dark fotos' },
          { id: 'jogos', label: 'Jogos', keywords: 'games eventos' },
          { id: 'oscar', label: 'Oscar', keywords: 'palpites cerimônia eventos' },
        ],
      },
    ],
  },
  {
    id: 'financeiro',
    area: 'site',
    label: 'Financeiro',
    tabs: [
      tab({
        id: 'pedidos',
        label: 'Pedidos',
        keywords: 'pix pagamentos já pago reembolso',
        badge: 'attention',
      }),
      tab({
        id: 'vaquinhas',
        label: 'Vaquinhas',
        keywords: 'campanhas prazo prorrogar meta',
        badge: 'campaigns',
      }),
      tab({
        id: 'cupons',
        label: 'Cupons e metas',
        keywords: 'desconto voucher objetivo barra',
      }),
      tab({ id: 'analise', label: 'Números', keywords: 'análise estatísticas receita' }),
    ],
  },
  {
    id: 'comunidade',
    area: 'site',
    label: 'Comunidade',
    tabs: [
      {
        label: 'Pessoas',
        links: [
          { id: 'pessoas', label: 'Contas', keywords: 'pessoas usuários cargos vip suspender' },
          { id: 'aniversarios', label: 'Aniversários' },
        ],
      },
      tab({
        id: 'moderacao',
        label: 'Avaliações',
        keywords: 'moderação denúncias',
        badge: 'waiting',
      }),
      tab({ id: 'sugestoes', label: 'Sugestões', badge: 'suggestions' }),
      tab({ id: 'contato', label: 'Mensagens', keywords: 'contato e-mail', badge: 'unread' }),
      tab({ id: 'emblemas', label: 'Emblemas', keywords: 'badges conquistas' }),
    ],
  },
  {
    id: 'site',
    area: 'site',
    label: 'Site',
    tabs: [
      tab({ id: 'aparencia', label: 'Aparência', keywords: 'tema natal popup' }),
      tab({
        id: 'links',
        label: 'Links e media kit',
        keywords: 'redes sociais patrocínio marcas',
      }),
      tab({
        id: 'tendencias',
        label: 'Análises',
        keywords: 'em alta filmes séries brasil mundo netflix popular',
      }),
      tab({
        id: 'configuracoes',
        label: 'Ajustes',
        keywords: 'configurações pausar patrocínios',
      }),
      tab({ id: 'auditoria', label: 'Histórico', keywords: 'auditoria registro' }),
    ],
  },
  one('vida', 'pessoal', { id: 'vida', label: 'Meu dia', keywords: 'resumo clima anotar' }),
  one('vida-agenda', 'pessoal', {
    id: 'vida-agenda',
    label: 'Agenda',
    keywords: 'compromissos google calendário semana',
  }),
  one('vida-financas', 'pessoal', {
    id: 'financas',
    label: 'Finanças',
    keywords: 'orçamento gastos contas guardar dinheiro',
  }),
  one('vida-rotina', 'pessoal', {
    id: 'rotina',
    label: 'Rotina',
    keywords: 'tarefas hábitos',
  }),
  one('vida-planos', 'pessoal', {
    id: 'planos',
    label: 'Planos',
    keywords: 'listas compras documentos diário viagem',
  }),
  one('redes', 'redes', {
    id: 'redes',
    label: 'Visão geral',
    keywords: 'seguidores instagram tiktok youtube twitch',
  }),
  one('redes-calendario', 'redes', {
    id: 'calendario',
    label: 'Calendário',
    keywords: 'posts agendar publicação',
  }),
  {
    id: 'redes-criar',
    area: 'redes',
    label: 'Criar',
    tabs: [
      tab({ id: 'criar-post', label: 'Criar post', keywords: 'carrossel legenda roteiro' }),
      tab({ id: 'ideias', label: 'Ideias', keywords: 'ganchos formatos' }),
    ],
  },
  one('redes-alta', 'redes', {
    id: 'em-alta',
    label: 'Em alta',
    keywords: 'tendências hashtags buscas google',
  }),
  one('redes-noticias', 'redes', {
    id: 'noticias',
    label: 'Notícias',
    keywords: 'casos criminais crimes desaparecidos mistérios reddit',
  }),
  one('redes-plataformas', 'redes', {
    id: 'plataformas',
    label: 'Plataformas',
    keywords: 'contas números seguidores posts',
  }),
];

/** The bar at the bottom of a phone; everything else is in its "Mais" sheet. */
const ADMIN_PHONE_PLACES: Record<AdminAreaId, AdminPlaceId[]> = {
  site: ['hoje', 'live', 'catalogo', 'financeiro'],
  pessoal: ['vida', 'vida-agenda', 'vida-financas', 'vida-rotina'],
  redes: ['redes', 'redes-calendario', 'redes-criar', 'redes-noticias'],
};
export const placesOf = (area: AdminAreaId) => ADMIN_PLACES.filter((p) => p.area === area);
export const onPhoneBar = (p: AdminPlace) => ADMIN_PHONE_PLACES[p.area].includes(p.id);
const areaLabel = (id: AdminAreaId) => ADMIN_AREAS.find((a) => a.id === id)!.label;

/** Things to do, in "Criar" (`create`) and in the quick search. */
export type AdminAction = {
  label: string;
  /** where it opens, shown beside it */
  where: AdminSection;
  /** the short name and hint in the "Criar" menu; absent = only in the search */
  create?: { label: string; hint: string };
  query?: string;
  keywords?: string;
};

export const ADMIN_ACTIONS: AdminAction[] = [
  {
    label: 'Criar um título',
    where: 'catalogo',
    query: 'novo=1',
    create: { label: 'Título', hint: 'filme, série, franquia ou anime' },
    keywords: 'novo adicionar',
  },
  {
    label: 'Marcar uma live',
    where: 'agenda',
    create: { label: 'Live', hint: 'na agenda' },
    keywords: 'nova sessão montar',
  },
  {
    label: 'Registrar Já pago',
    where: 'pedidos',
    query: 'novo=1',
    create: { label: 'Já pago', hint: 'Pix fora do site' },
    keywords: 'pedido manual',
  },
  {
    label: 'Criar um cupom',
    where: 'cupons',
    create: { label: 'Cupom', hint: 'desconto em filmes' },
    keywords: 'novo desconto',
  },
  {
    label: 'Criar um emblema',
    where: 'emblemas',
    create: { label: 'Emblema', hint: 'por tempo limitado' },
    keywords: 'novo badge',
  },
  {
    label: 'Adicionar um link',
    where: 'links',
    create: { label: 'Link', hint: 'na página Links' },
    keywords: 'novo botão',
  },
  {
    label: 'Marcar um compromisso',
    where: 'vida-agenda',
    query: 'novo=1',
    create: { label: 'Compromisso', hint: 'na sua agenda' },
    keywords: 'pessoal google calendário',
  },
  {
    label: 'Criar um post',
    where: 'criar-post',
    create: { label: 'Post', hint: 'nas redes sociais' },
    keywords: 'novo instagram tiktok carrossel',
  },
  { label: 'Lançar um gasto', where: 'financas', keywords: 'pessoal finanças despesa' },
  { label: 'Anotar uma tarefa', where: 'rotina', keywords: 'pessoal lembrete' },
  { label: 'Guardar uma ideia', where: 'ideias', keywords: 'post vídeo' },
  { label: 'Prorrogar uma vaquinha', where: 'vaquinhas', keywords: 'prazo campanha' },
  { label: 'Pausar patrocínios', where: 'configuracoes', keywords: 'fechar checkout' },
  { label: 'Responder mensagens', where: 'contato', keywords: 'contato parceria' },
  { label: 'Escrever no chat da live', where: 'chat', keywords: 'twitch bot' },
];

export function adminHref(id: AdminSection, query?: string): string {
  return `/admin/${id}${query ? `?${query}` : ''}`;
}

export function placeOf(id: AdminSection): AdminPlace {
  return ADMIN_PLACES.find((p) => p.tabs.some((t) => t.links.some((l) => l.id === id)))!;
}

export function tabOf(id: AdminSection): AdminTab {
  return placeOf(id).tabs.find((t) => t.links.some((l) => l.id === id))!;
}

export function labelOf(id: AdminSection): string {
  return tabOf(id).links.find((l) => l.id === id)!.label;
}

/** The place without the sections out of season; a tab left empty goes too. */
export function visibleTabs(place: AdminPlace, hidden: AdminSection[]): AdminTab[] {
  return place.tabs
    .map((t) => ({ ...t, links: t.links.filter((l) => !hidden.includes(l.id)) }))
    .filter((t) => t.links.length);
}

export function tabPending(t: AdminTab, c: AdminCounts): number {
  return t.links.reduce((sum, l) => sum + (l.badge ? c[l.badge] : 0), 0);
}

/** The badges without those of sections the person doesn't have. */
export function countsWithout(c: AdminCounts, closed: AdminSection[]): AdminCounts {
  const out = { ...c };
  for (const l of ADMIN_PLACES.flatMap((p) => p.tabs.flatMap((t) => t.links))) {
    if (l.badge && closed.includes(l.id)) out[l.badge] = 0;
  }
  return out;
}

/** Everything waiting, for the "Hoje" badge. */
export function totalPending(c: AdminCounts): number {
  return c.waiting + c.attention + c.unread + c.suggestions + c.roleta + c.campaigns;
}

/** What waits in a place (Hoje: everything). */
export function placePending(p: AdminPlace, c: AdminCounts): number {
  return p.id === 'hoje' ? totalPending(c) : p.tabs.reduce((s, t) => s + tabPending(t, c), 0);
}

/** Lower case, no accents: "Moderação" and "moderacao" match. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

export type SectionMatch = AdminLink & { place: string };

/** The sections the quick search shows for `q` (label, tab, place or keywords). */
export function matchSections(q: string, hidden: AdminSection[] = []): SectionMatch[] {
  const f = fold(q);
  if (!f) return [];
  return ADMIN_PLACES.flatMap((p) =>
    p.tabs.flatMap((t) =>
      t.links
        .filter((l) => !hidden.includes(l.id))
        .filter((l) =>
          fold(
            `${l.label} ${t.label} ${p.label} ${areaLabel(p.area)} ${l.keywords ?? ''}`,
          ).includes(f),
        )
        .map((l) => ({
          ...l,
          place: [p.area === 'site' ? '' : areaLabel(p.area), p.label, t.label]
            .filter((x, i, all) => x && x !== l.label && all.indexOf(x) === i)
            .join(', '),
        })),
    ),
  );
}

/** The things to do that match `q`; every word typed has to appear. */
export function matchActions(q: string): AdminAction[] {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return ADMIN_ACTIONS.filter((a) => {
    const hay = fold(`${a.label} ${a.keywords ?? ''}`);
    return words.every((w) => hay.includes(w));
  });
}
