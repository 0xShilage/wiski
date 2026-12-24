/**
 * The panel's "Redes sociais": networks, stages, formats and what to check in a case. No Zod here:
 * the browser gets this file, and Zod's object schemas try `new Function` there, which the CSP
 * refuses (2026-12-24).
 */
export const NETWORKS = [
  { id: 'instagram', label: 'Instagram', color: 'rosa' },
  { id: 'tiktok', label: 'TikTok', color: 'agua' },
  { id: 'youtube', label: 'YouTube', color: 'coral' },
  { id: 'twitch', label: 'Twitch', color: 'lavanda' },
] as const;
export type NetworkId = (typeof NETWORKS)[number]['id'];

export const STAGES = [
  { id: 'ideia', label: 'Ideia', color: 'claro' },
  { id: 'gravar', label: 'Gravar', color: 'laranja' },
  { id: 'editar', label: 'Editar', color: 'azul' },
  { id: 'revisar', label: 'Revisar', color: 'ambar' },
  { id: 'agendado', label: 'Agendado', color: 'lavanda' },
  { id: 'publicado', label: 'Publicado', color: 'verde' },
] as const;
export type StageId = (typeof STAGES)[number]['id'];

export const FORMATS = [
  { id: 'curto', label: 'Vídeo curto' },
  { id: 'carrossel', label: 'Carrossel' },
  { id: 'longo', label: 'Vídeo longo' },
  { id: 'story', label: 'Story' },
  { id: 'corte', label: 'Corte da live' },
] as const;
export type FormatId = (typeof FORMATS)[number]['id'];

/** What a post is once it is on a network (read from it, not chosen). */
export const ITEM_FORMATS = [
  { id: 'curto', label: 'Vídeo curto', color: 'rosa' },
  { id: 'carrossel', label: 'Carrossel', color: 'agua' },
  { id: 'imagem', label: 'Foto', color: 'ambar' },
  { id: 'longo', label: 'Vídeo longo', color: 'azul' },
  { id: 'live', label: 'Live gravada', color: 'lavanda' },
] as const;
export type ItemFormat = (typeof ITEM_FORMATS)[number]['id'];
export const itemFormatLabel = (id: ItemFormat) => ITEM_FORMATS.find((f) => f.id === id)!.label;

export const CASE_KINDS = [
  { id: 'homicidio', label: 'Homicídio', color: 'coral' },
  { id: 'desaparecimento', label: 'Desaparecimento', color: 'azul' },
  { id: 'misterio', label: 'Mistério', color: 'lavanda' },
] as const;
export type CaseKind = (typeof CASE_KINDS)[number]['id'];

export const PLACES = [
  { id: 'brasil', label: 'Brasil', color: 'verde' },
  { id: 'mundo', label: 'Mundo', color: 'ambar' },
] as const;
export type PlaceId = (typeof PLACES)[number]['id'];

/** What to check before a video about a real case. */
export const CASE_CHECKS = [
  { id: 'fontes', label: 'Duas fontes diferentes contam a mesma coisa' },
  { id: 'hoje', label: 'Vi se algo mudou no caso hoje' },
  { id: 'suspeito', label: 'Trato quem não foi condenado como suspeito, nunca como culpado' },
  { id: 'menor', label: 'Não mostro nome nem rosto de menor de idade' },
  { id: 'imagens', label: 'Posso usar as imagens, e nenhuma mostra violência' },
  { id: 'ajuda', label: 'Digo onde passar informação à polícia, se o caso está aberto' },
] as const;

export const networkLabel = (id: NetworkId) => NETWORKS.find((n) => n.id === id)!.label;
/** "no Instagram", "da Twitch": the name with its article, alone or after "em" and "de" */
export const networkWith = (word: 'o' | 'no' | 'do', id: NetworkId) =>
  `${id === 'twitch' ? word.replace('o', 'a') : word} ${networkLabel(id)}`;
export const formatLabel = (id: FormatId) => FORMATS.find((n) => n.id === id)!.label;
export const stageLabel = (id: StageId) => STAGES.find((n) => n.id === id)!.label;
