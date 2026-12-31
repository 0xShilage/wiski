/**
 * The panel's "Vida pessoal" (2026-12-24): what each kind of record holds. The server validates
 * every write with these and stores the result encrypted (server/personal/store.ts).
 */
import { z } from 'zod';
import {
  clock,
  cents,
  color,
  day,
  httpsUrl,
  line,
  monthKey,
  oldDay,
  prose,
  ref,
} from '@/lib/panel/fields';
import { COLOR_IDS } from '@/lib/panel/colors';

const strict = z.strictObject;

/** Page settings: colors, blocks, the calendar's shape. One record per person. */
const pagePrefs = strict({
  manual: z.boolean().optional(),
  by: ref.optional(),
  rules: z
    .record(z.string().max(80), z.enum(COLOR_IDS))
    .refine((r) => Object.keys(r).length <= 80)
    .optional(),
  /** things that are not records (a headline, a network) painted by hand: key → color */
  items: z
    .record(z.string().max(120), z.enum(COLOR_IDS))
    .refine((r) => Object.keys(r).length <= 200)
    .optional(),
  order: z.array(ref).max(60).optional(),
  hidden: z.array(ref).max(60).optional(),
  wide: z.record(ref, z.boolean()).optional(),
});
export type PagePrefs = z.infer<typeof pagePrefs>;

const area = strict({ id: ref, label: line(24), color: z.enum(COLOR_IDS) });
export type Area = z.infer<typeof area>;
export const DEFAULT_AREAS: Area[] = [
  { id: 'pessoal', label: 'Pessoal', color: 'lavanda' },
  { id: 'estudos', label: 'Estudos', color: 'ambar' },
  { id: 'saude', label: 'Saúde', color: 'rosa' },
  { id: 'casa', label: 'Casa', color: 'azul' },
  { id: 'contas', label: 'Contas', color: 'laranja' },
  { id: 'wiski', label: 'Wiski', color: 'verde' },
];

const steps = z.array(strict({ text: line(120), done: z.boolean() })).max(60);

/** How an appointment repeats: here and in Google Calendário. */
export const REPEATS = ['nunca', 'dia', 'semana', 'mes', 'ano'] as const;
export type Repeat = (typeof REPEATS)[number];

export const PERSONAL_SCHEMAS = {
  prefs: strict({
    areas: z.array(area).min(1).max(12).optional(),
    pages: z.record(ref, pagePrefs).optional(),
    calendar: strict({
      view: z.enum(['dia', 'semana', 'mes']).optional(),
      weekends: z.boolean().optional(),
      sunday: z.boolean().optional(),
      startHour: z.int().min(0).max(14).optional(),
      height: z.enum(['p', 'm', 'g']).optional(),
      hiddenAreas: z.array(ref).max(30).optional(),
    }).optional(),
    /** place id for the weather (lib/personal/cities.ts) */
    city: ref.optional(),
  }),
  event: strict({
    title: line(120),
    day,
    /** no time = the whole day */
    start: clock.nullable().default(null),
    end: clock.nullable().default(null),
    area: ref,
    priority: z.enum(['alta', 'media', 'baixa']).default('media'),
    repeat: z.enum(REPEATS).default('nunca'),
    until: day.nullable().default(null),
    note: prose(600).default(''),
    color,
  }).refine((e) => !e.end || (!!e.start && e.end > e.start), {
    path: ['end'],
    error: 'O fim precisa ser depois do começo.',
  }),
  task: strict({
    title: line(160),
    area: ref,
    due: day.nullable().default(null),
    energy: z.boolean().default(false),
    /** the day it was ticked off */
    done: day.nullable().default(null),
    color,
  }),
  habit: strict({
    title: line(80),
    area: ref,
    goal: z.int().min(1).max(7),
    days: z.array(day).max(800),
    color,
  }),
  category: strict({
    title: line(40),
    limit: cents,
    fixed: z.boolean().default(false),
    color,
  }),
  expense: strict({ title: line(80), cents, day, category: ref.nullable().default(null), color }),
  bill: strict({
    title: line(80),
    cents,
    dueDay: z.int().min(1).max(31),
    category: ref.nullable().default(null),
    /** months already paid */
    paid: z.array(monthKey).max(240).default([]),
    from: monthKey,
    until: monthKey.nullable().default(null),
    color,
  }),
  income: strict({
    title: line(80),
    cents,
    from: monthKey,
    /** every month from `from` on; off = only that month */
    monthly: z.boolean().default(false),
    until: monthKey.nullable().default(null),
  }),
  saving: strict({ title: line(80), cents, goal: cents, color }),
  goal: strict({
    title: line(80),
    area: ref,
    year: z.int().min(2026).max(2100),
    steps: steps.min(1),
    color,
  }),
  list: strict({ title: line(80), items: steps, area: ref, color }),
  date: strict({
    title: line(80),
    day: oldDay,
    area: ref,
    yearly: z.boolean().default(false),
    color,
  }),
  document: strict({ title: line(80), expires: day, area: ref, color }),
  /** a note, or a list when it has items: beside the tasks, or beside the posts being made */
  note: strict({
    place: z.enum(['tarefas', 'posts']),
    title: prose(80).default(''),
    text: prose(4000).default(''),
    items: steps.nullable().default(null),
  }),
  diary: strict({ day, text: prose(4000) }),
  link: strict({ title: line(80), url: httpsUrl, group: z.enum(['ver', 'musica', 'util']) }),
} as const;

export type PersonalKind = keyof typeof PERSONAL_SCHEMAS;
export const PERSONAL_KINDS = Object.keys(PERSONAL_SCHEMAS) as PersonalKind[];
export type PersonalData<K extends PersonalKind> = z.output<(typeof PERSONAL_SCHEMAS)[K]>;
export type PersonalInput<K extends PersonalKind> = z.input<(typeof PERSONAL_SCHEMAS)[K]>;

/** A saved record as the pages use it. */
export type Saved<D> = { id: string; version: number; data: D };
export type PersonalRecordView<K extends PersonalKind> = Saved<PersonalData<K>>;
export type PersonalPrefs = PersonalData<'prefs'>;
