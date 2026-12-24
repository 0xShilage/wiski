/** Building blocks of the panel's record schemas (2026-12-24). Client-safe. */
import { z } from 'zod';
import { COLOR_IDS } from './colors';

// control and invisible characters (bidi overrides, BOM…), but not the joiner inside emoji
const JUNK = /[\p{Cc}\p{Cf}]/gu;
const strip = (s: string, multiline: boolean) =>
  s
    .replace(JUNK, (c) => (c === '\u200d' || (multiline && c === '\n') ? c : c === '\t' ? ' ' : ''))
    .trim();

/** One line of text, 1…max characters after cleaning. */
export const line = (max: number) =>
  z
    .string()
    .max(max * 2)
    .transform((s) => strip(s, false))
    .pipe(z.string().min(1, 'Escreva alguma coisa.').max(max, `No máximo ${max} caracteres.`));

/** Optional free text: '' when empty, line breaks kept. */
export const prose = (max: number) =>
  z
    .string()
    .max(max * 2)
    .transform((s) => strip(s, true))
    .pipe(z.string().max(max, `No máximo ${max} caracteres.`));

const isRealDay = (s: string) => {
  const t = Date.parse(`${s}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s;
};

/** A calendar day (São Paulo), YYYY-MM-DD. */
export const day = z
  .string()
  .regex(/^20\d\d-\d\d-\d\d$/, 'Escolha um dia.')
  .refine(isRealDay, 'Esse dia não existe.');
/** The same, for a date to remember: a birthday can be from the last century. */
export const oldDay = z
  .string()
  .regex(/^(?:19|20)\d\d-\d\d-\d\d$/, 'Escolha um dia.')
  .refine(isRealDay, 'Esse dia não existe.');
/** YYYY-MM */
export const monthKey = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/, 'Escolha um mês.');
export const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Escolha a hora.');
/** Whole cents, up to R$ 10 million. */
export const cents = z.int().min(0).max(1_000_000_000);
/** A color painted by hand; null = the automatic one. */
export const color = z.enum(COLOR_IDS).nullable().default(null);
export const httpsUrl = z
  .url({ protocol: /^https$/, error: 'Use um endereço que comece com https://' })
  .max(600);
/** Something the person named (a category, an area, a calendar): its id. */
export const ref = z.string().regex(/^[\w-]{1,64}$/);
