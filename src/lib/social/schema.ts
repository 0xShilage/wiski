/**
 * The panel's "Redes sociais" (2026-12-24): what each kind of record holds. It is the team's, not
 * one person's: readable in the database, changed by anyone of the team, audited.
 */
import { z } from 'zod';
import { clock, color, day, httpsUrl, line, prose, ref } from '@/lib/panel/fields';
import type { Saved } from '@/lib/personal/schema';

const strict = z.strictObject;

export const NETWORKS = [
  { id: 'instagram', label: 'Instagram', color: 'rosa' },
  { id: 'tiktok', label: 'TikTok', color: 'agua' },
  { id: 'youtube', label: 'YouTube', color: 'coral' },
  { id: 'twitch', label: 'Twitch', color: 'lavanda' },
] as const;
export type NetworkId = (typeof NETWORKS)[number]['id'];
const network = z.enum(NETWORKS.map((n) => n.id) as [NetworkId, ...NetworkId[]]);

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
const format = z.enum(FORMATS.map((f) => f.id) as [FormatId, ...FormatId[]]);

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
const check = z.enum(CASE_CHECKS.map((c) => c.id) as [string, ...string[]]);

const count = z.int().min(0).max(2_000_000_000);

export const SOCIAL_SCHEMAS = {
  account: strict({
    network,
    handle: line(60),
    url: httpsUrl,
    /** followers wanted */
    goal: count.nullable().default(null),
  }),
  /** a week's numbers, typed from each app */
  metric: strict({
    network,
    day,
    followers: count,
    /** views in the last 7 days (Twitch: people at the same time, on average) */
    views: count.nullable().default(null),
  }),
  post: strict({
    title: line(120),
    networks: z.array(network).max(4).default([]),
    stage: z.enum(STAGES.map((s) => s.id) as [StageId, ...StageId[]]).default('ideia'),
    format: format.default('curto'),
    day: day.nullable().default(null),
    time: clock.nullable().default(null),
    /** the words over the first second */
    hook: prose(200).default(''),
    script: prose(6000).default(''),
    caption: prose(2200).default(''),
    hashtags: prose(400).default(''),
    slides: z
      .array(strict({ title: prose(80), text: prose(240) }))
      .max(12)
      .default([]),
    /** once it is up */
    url: httpsUrl.nullable().default(null),
    views: count.nullable().default(null),
    likes: count.nullable().default(null),
    comments: count.nullable().default(null),
    caseId: ref.nullable().default(null),
    color,
  }),
  idea: strict({
    title: line(160),
    hook: prose(200).default(''),
    note: prose(600).default(''),
    format: format.default('curto'),
    status: z.enum(['nova', 'boa', 'usada']).default('nova'),
    color,
  }),
  hashtag: strict({
    title: z
      .string()
      .trim()
      .transform((s) => s.replace(/^#+/, ''))
      .pipe(z.string().regex(/^[\p{L}\p{N}_]{2,60}$/u, 'Só letras e números, sem espaço.')),
    on: z.boolean().default(true),
    color,
  }),
  case: strict({
    title: line(200),
    place: z.enum(['brasil', 'mundo']),
    kind: z.enum(['homicidio', 'desaparecimento', 'misterio']),
    status: z.enum(['seguindo', 'video', 'arquivado']).default('seguindo'),
    summary: prose(2000).default(''),
    /** "12/3: vista pela última vez", one per line */
    timeline: prose(3000).default(''),
    sources: z
      .array(strict({ title: line(200), url: httpsUrl }))
      .max(12)
      .default([]),
    checks: z.array(check).max(CASE_CHECKS.length).default([]),
    minor: z.boolean().default(false),
    color,
  }),
  /** words that also make a headline a case */
  watch: strict({ title: line(60) }),
  /** Comunidade › Mensagens: a ready answer (kept with these, seen by who sees Comunidade) */
  reply: strict({ title: line(40), text: prose(1500) }),
  /** a news source switched off */
  source: strict({ source: ref }),
} as const;

export type SocialKind = keyof typeof SOCIAL_SCHEMAS;
export const SOCIAL_KINDS = Object.keys(SOCIAL_SCHEMAS) as SocialKind[];
export type SocialData<K extends SocialKind> = z.output<(typeof SOCIAL_SCHEMAS)[K]>;
export type SocialRecord<K extends SocialKind> = Saved<SocialData<K>>;

export const networkLabel = (id: NetworkId) => NETWORKS.find((n) => n.id === id)!.label;
export const formatLabel = (id: FormatId) => FORMATS.find((n) => n.id === id)!.label;
export const stageLabel = (id: StageId) => STAGES.find((n) => n.id === id)!.label;
