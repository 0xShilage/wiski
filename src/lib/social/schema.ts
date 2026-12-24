/**
 * The panel's "Redes sociais" (2026-12-24): what each kind of record holds. It is the team's, not
 * one person's: readable in the database, changed by anyone of the team, audited.
 */
import { z } from 'zod';
import { clock, color, day, httpsUrl, line, prose, ref } from '@/lib/panel/fields';
import type { Saved } from '@/lib/personal/schema';
import {
  CASE_CHECKS,
  FORMATS,
  NETWORKS,
  STAGES,
  type FormatId,
  type NetworkId,
  type StageId,
} from './options';

const strict = z.strictObject;

const network = z.enum(NETWORKS.map((n) => n.id) as [NetworkId, ...NetworkId[]]);

const format = z.enum(FORMATS.map((f) => f.id) as [FormatId, ...FormatId[]]);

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
