/** The history in words (2026-12-24): what each audited action is called, and its place. Pure. */
export const HISTORY_AREAS = [
  { id: 'agenda', label: 'Agenda', prefixes: ['session.', 'schedule.', 'segment.', 'dayoff.'] },
  {
    id: 'live',
    label: 'Live',
    prefixes: ['overlay.', 'subathon.', 'chat.', 'alerts.', 'bingo.', 'roleta.'],
  },
  {
    id: 'catalogo',
    label: 'Catálogo',
    prefixes: ['catalog.', 'media.', 'game.', 'guide.', 'release.', 'oscars.'],
  },
  {
    id: 'financeiro',
    label: 'Financeiro',
    prefixes: ['order.', 'orders.', 'payment.', 'refund.', 'campaign.', 'voucher.', 'goal.'],
  },
  {
    id: 'comunidade',
    label: 'Comunidade',
    prefixes: ['user.', 'review.', 'moderation.', 'suggestion.', 'badge.', 'birthday.', 'contact.'],
  },
  {
    id: 'site',
    label: 'Site',
    prefixes: ['settings.', 'season.', 'popup.', 'link.', 'stats.', 'legal.', 'team.', 'audit.'],
  },
  { id: 'redes', label: 'Redes sociais', prefixes: ['social.'] },
  {
    id: 'entrada',
    label: 'Entradas e segurança',
    prefixes: ['auth.', 'passkey.', 'totp.', 'mfa.'],
  },
] as const;
export type HistoryArea = (typeof HISTORY_AREAS)[number]['id'];
export const HISTORY_AREA_IDS = HISTORY_AREAS.map((a) => a.id) as [HistoryArea, ...HistoryArea[]];

const PT: Record<string, string> = {
  'auth.login': 'entrou no site',
  'auth.logout': 'saiu do site',
  'session.revoke': 'encerrou um acesso',
  'user.onboarding': 'criou o perfil',
  'user.username.change': 'mudou o nome de usuário',
  'user.avatar.change': 'mudou a foto',
  'user.achievements.visibility': 'mudou quem vê as conquistas',
  'user.nameBadge': 'mudou o emblema do nome',
  'passkey.register': 'cadastrou uma passkey',
  'passkey.verify': 'confirmou com a passkey',
  'passkey.delete': 'apagou uma passkey',
  'totp.enable': 'ligou o app autenticador',
  'totp.verify': 'confirmou com o app autenticador',
  'totp.disable': 'desligou o app autenticador',
  'totp.recovery.regenerate': 'gerou códigos de recuperação',
  'mfa.remembered': 'continuou com a confirmação de antes',
  'media.upload': 'enviou uma imagem',
  'catalog.create': 'criou um título',
  'catalog.save': 'salvou um título',
  'catalog.publish': 'publicou um título',
  'catalog.schedule': 'agendou uma publicação',
  'catalog.scheduleFailed': 'não conseguiu publicar um título agendado',
  'catalog.revert': 'voltou um título a uma versão antiga',
  'catalog.slots': 'mudou a ordem dos títulos',
  'catalog.replace': 'tirou um título do ar',
  'catalog.restore': 'trouxe um título arquivado de volta',
  'catalog.watched': 'marcou um título como assistido',
  'catalog.watchedPlace': 'mudou onde um título foi visto',
  'catalog.progress': 'mudou o andamento de um título',
  'catalog.unwatched': 'tirou um título dos assistidos',
  'catalog.delete': 'apagou um rascunho',
  'campaign.open': 'abriu uma vaquinha',
  'campaign.extend': 'prorrogou uma vaquinha',
  'campaign.goal': 'mudou a meta de uma vaquinha',
  'order.create': 'fez um pedido',
  'order.cancel': 'cancelou um pedido',
  'order.expire': 'venceu um pedido sem pagamento',
  'order.claim': 'ligou um pedido à conta',
  'order.reschedule': 'mudou um pedido de live',
  'order.texts': 'mudou o que aparece de um pedido',
  'order.accept': 'aceitou um pagamento',
  'order.manual': 'registrou um Já pago',
  'order.manual-undo': 'desfez um Já pago',
  'orders.export': 'baixou a planilha de pedidos',
  'payment.status': 'atualizou um pagamento',
  'refund.request': 'pediu um reembolso',
  'review.autohide': 'escondeu uma avaliação denunciada',
  'moderation.review': 'moderou uma avaliação',
  'session.create': 'marcou uma live',
  'session.update': 'mudou uma live',
  'session.start': 'começou a live',
  'session.end': 'encerrou a live',
  'session.cancel': 'cancelou uma live',
  'session.reorder': 'mudou a ordem de uma live',
  'session.clear': 'limpou as lives antigas',
  'session.postpone': 'adiou uma live',
  'schedule.add': 'pôs um título em uma live',
  'schedule.remove': 'tirou um título de uma live',
  'schedule.move': 'passou um título para outra live',
  'schedule.now': 'pôs um título no ar',
  'schedule.complete': 'concluiu um título na live',
  'segment.add': 'pôs uma parte ou evento em uma live',
  'segment.remove': 'tirou uma parte ou evento de uma live',
  'segment.now': 'pôs uma parte ou evento no ar',
  'segment.poster': 'mudou o pôster de um evento',
  'segment.complete': 'concluiu uma parte ou evento',
  'legal.publish': 'publicou os termos do site',
  'user.suspend': 'suspendeu uma conta',
  'user.unsuspend': 'liberou uma conta',
  'user.role': 'mudou um cargo',
  'team.access': 'mudou o que um moderador pode',
  'user.vip': 'mudou o VIP de uma conta',
  'user.unthrottle': 'liberou os limites de uma conta',
  'user.erase': 'apagou a própria conta',
  'user.export': 'baixou os próprios dados',
  'social.create': 'criou algo em Redes sociais',
  'social.update': 'mudou algo em Redes sociais',
  'social.delete': 'apagou algo em Redes sociais',
  'social.connect': 'conectou uma rede social',
  'social.disconnect': 'desconectou uma rede social',
  'overlay.key.create': 'criou uma chave do OBS',
  'overlay.key.revoke': 'desligou uma chave do OBS',
  'goal.create': 'criou uma meta da live',
  'goal.update': 'mudou uma meta da live',
  'goal.delete': 'apagou uma meta da live',
  'subathon.create': 'criou um subathon',
  'subathon.update': 'mudou o subathon',
  'subathon.status': 'mudou o relógio do subathon',
  'subathon.command-key': 'mudou a chave dos comandos',
  'subathon.adjust': 'ajustou o tempo do subathon',
  'stats.update': 'mudou um número do media kit',
  'contact.status': 'organizou uma mensagem',
  'contact.delete': 'apagou uma mensagem',
  'game.create': 'criou um jogo',
  'game.update': 'mudou um jogo',
  'game.delete': 'apagou um jogo',
  'season.update': 'mudou o tema do site',
  'oscars.update': 'mudou a página do Oscar',
  'birthday.set': 'mudou um aniversário',
  'birthday.remove': 'tirou um aniversário',
  'popup.update': 'mudou o pop-up',
  'alerts.test': 'tocou um alerta de teste',
  'alerts.update': 'mudou os alertas da live',
  'settings.update': 'mudou um ajuste',
  'voucher.create': 'criou um cupom',
  'voucher.update': 'mudou um cupom',
  'audit.export': 'baixou o histórico',
  'link.create': 'criou um link',
  'link.update': 'mudou um link',
  'link.delete': 'apagou um link',
  'link.reorder': 'mudou a ordem dos links',
  'badge.create': 'criou um emblema',
  'badge.update': 'mudou um emblema',
  'badge.end': 'encerrou um emblema',
  'badge.delete': 'apagou um emblema',
  'badge.give': 'deu um emblema',
  'guide.portrait.set': 'mudou uma foto do guia',
  'guide.portrait.remove': 'tirou uma foto do guia',
  'chat.say': 'escreveu no chat',
  'chat.announce.update': 'mudou os anúncios do chat',
  'chat.presets.update': 'mudou as mensagens prontas',
  'release.create': 'criou uma estreia',
  'release.update': 'mudou uma estreia',
  'release.delete': 'apagou uma estreia',
  'dayoff.create': 'marcou um dia sem live',
  'dayoff.delete': 'desmarcou um dia sem live',
  'suggestion.status': 'respondeu uma sugestão',
  'suggestion.draft': 'criou um rascunho de uma sugestão',
  'bingo.call': 'marcou uma frase no Bingo',
  'bingo.items': 'mudou as frases do Bingo',
  'roleta.win': 'entregou um prêmio da Roleta',
  'roleta.status': 'abriu ou fechou a Roleta',
};

const SOCIAL_WHAT: Record<string, string> = {
  account: 'um perfil',
  metric: 'os números de uma rede',
  goal: 'uma meta de seguidores',
  post: 'um post',
  idea: 'uma ideia',
  hashtag: 'uma hashtag',
  case: 'um caso',
  watch: 'uma palavra das Notícias',
  source: 'uma fonte das Notícias',
  reply: 'um texto pronto',
};

/** "prorrogou uma vaquinha"; an action without words shows its own name. */
export function actionPt(action: string, metadata?: unknown): string {
  const words = PT[action] ?? action;
  const kind = (metadata as { kind?: unknown } | null | undefined)?.kind;
  const what = action.startsWith('social.') && typeof kind === 'string' ? SOCIAL_WHAT[kind] : null;
  return what ? words.replace('algo em Redes sociais', what) : words;
}
export const hasWords = (action: string): boolean => action in PT;

/** "Hoje, 24/12", "Ontem, 23/12", "20 de dezembro". */
export function historyDay(day: string, now: string, yesterday: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const short = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
  if (day === now) return `Hoje, ${short}`;
  if (day === yesterday) return `Ontem, ${short}`;
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    ...(y === Number(now.slice(0, 4)) ? {} : { year: 'numeric' as const }),
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function areaOf(action: string): (typeof HISTORY_AREAS)[number] | null {
  // 'session.revoke' is an access that ended, not a live
  if (action === 'session.revoke') return HISTORY_AREAS.find((a) => a.id === 'entrada')!;
  return HISTORY_AREAS.find((a) => a.prefixes.some((p) => action.startsWith(p))) ?? null;
}
