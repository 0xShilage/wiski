import 'server-only';
import { z } from 'zod';
import type { Role } from '@/generated/prisma/enums';
import type { Prisma, PrismaClient } from '@/generated/prisma/client';
import { ACCESS_PLACES, LEVELS, type AccessPlace, type Level } from '@/lib/admin/access';
import { avatarKeySchema } from '@/lib/avatars';
import { SEASONS } from '@/lib/season';
import { NETWORKS, type NetworkId } from '@/lib/social/options';
import { SOCIAL_KINDS, type SocialKind } from '@/lib/social/schema';
import { USERNAME_PATTERN } from '@/lib/username';
import { db } from '../db';
import { invalidatePublicCache } from '@/server/cache/public';

/**
 * Append-only, hash-chained audit log (02 §4, 05 §13). The DB trigger assigns id, time and the
 * hash; the app can only INSERT. Metadata is allow-listed per action (no e-mail, IP, Pix payloads
 * or payment data) — an action without a schema here cannot be logged.
 */
const username = z.string().regex(USERNAME_PATTERN);
const itemKind = z.enum(['MOVIE', 'SERIES', 'FRANCHISE', 'ANIME']);
const mediaRole = z.enum(['POSTER', 'BACKDROP', 'LOGO', 'PORTRAIT', 'BADGE']);
const orderKind = z.enum(['MOVIE', 'CONTRIBUTION']);
const paymentStatus = z.enum([
  'PENDING',
  'APPROVED',
  'AUTHORIZED',
  'IN_PROCESS',
  'IN_MEDIATION',
  'REJECTED',
  'CANCELLED',
  'REFUNDED',
  'CHARGED_BACK',
]);
const orderStatus = z.enum([
  'PENDING_PAYMENT',
  'PAID',
  'SCHEDULED',
  'WATCHING',
  'COMPLETED',
  'EXPIRED',
  'CANCELLED',
  'NEEDS_ATTENTION',
  'REFUND_PENDING',
  'REFUNDED',
]);
const moderationStatus = z.enum(['VISIBLE', 'AUTO_HIDDEN', 'HIDDEN', 'REMOVED']);
const textDecision = z.enum(['APPROVED', 'REJECTED']);
const role = z.enum(['USER', 'MODERATOR', 'SUPER_MODERATOR', 'STREAMER']);
const accessPlace = z.enum(ACCESS_PLACES.map((p) => p.id) as [AccessPlace, ...AccessPlace[]]);
const accessLevel = z.enum(LEVELS.map((l) => l.id) as [Level, ...Level[]]);
const socialNetwork = z.enum(NETWORKS.map((n) => n.id) as [NetworkId, ...NetworkId[]]);
const socialKind = z.enum(SOCIAL_KINDS as [SocialKind, ...SocialKind[]]);
const overlayWidget = z.enum(['agora', 'fila', 'meta', 'meta-total', 'patrocinio', 'subathon']);
const goalMetric = z.enum(['SPONSORSHIP_COUNT', 'SPONSORSHIP_REVENUE_CENTS', 'WATCHED_MINUTES']);
const roletaPrize = z.enum(['FILME', 'DOIS_FILMES', 'VIP_TWITCH', 'CUPOM_30']);
const roletaPrizeStatus = z.enum(['PENDING', 'DELIVERED', 'CANCELLED']);
const platform = z.enum(['TWITCH', 'YOUTUBE', 'KICK', 'TIKTOK', 'INSTAGRAM', 'X']);
/** Names of edited catalog fields (never their values). */
const catalogField = z.enum([
  'title',
  'originalTitle',
  'year',
  'runtimeMinutes',
  'ageRating',
  'genres',
  'synopsis',
  'director',
  'cast',
  'seasonsLabel',
  'seasonCount',
  'episodeCount',
  'trailerYoutubeId',
  'posterTitle',
  'manualPriceCents',
  'posterId',
  'backdropId',
  'extraBackdropIds',
  'logoId',
  'slot',
  'franchiseEntries',
]);

export const AUDIT_ACTIONS = {
  /** interactive login of a privileged user (MODERATOR/STREAMER) */
  'auth.login': z.object({ method: z.literal('google'), stepUp: z.boolean() }).strict(),
  'auth.logout': z.object({ scope: z.enum(['current']) }).strict(),
  'session.revoke': z
    .object({ sessionId: z.uuid().nullable(), scope: z.enum(['one', 'others']) })
    .strict(),
  'user.onboarding': z.object({ username, avatarKey: avatarKeySchema }).strict(),
  'user.username.change': z.object({ from: username, to: username }).strict(),
  'user.avatar.change': z.object({ avatarKey: avatarKeySchema }).strict(),
  // badges on the public profile and a place in /ranking (2026-11-04)
  'user.achievements.visibility': z.object({ show: z.boolean() }).strict(),
  /** "Emblema ao lado do nome" (2026-11-15): what kind was picked; the worker's clean-up says why */
  'user.nameBadge': z
    .object({
      kind: z.enum(['none', 'role', 'emblem', 'achievement']),
      reason: z.enum(['not-earned']).optional(),
    })
    .strict(),

  // ── R1 ──
  'passkey.register': z
    .object({
      backedUp: z.boolean(),
      transports: z.array(
        z.enum(['ble', 'cable', 'hybrid', 'internal', 'nfc', 'smart-card', 'usb']),
      ),
    })
    .strict(),
  'passkey.verify': z.object({}).strict(),
  'passkey.delete': z.object({}).strict(),
  // ── authenticator app (2026-10-31) ──
  'totp.enable': z.object({}).strict(),
  'totp.verify': z.object({ method: z.enum(['totp', 'recovery']) }).strict(),
  'totp.disable': z.object({}).strict(),
  'totp.recovery.regenerate': z.object({}).strict(),
  'mfa.remembered': z.object({}).strict(),
  'media.upload': z
    .object({
      role: mediaRole,
      width: z.int().positive(),
      height: z.int().positive(),
      bytes: z.int().nonnegative(),
      deduplicated: z.boolean(),
    })
    .strict(),
  'catalog.create': z
    .object({
      kind: itemKind,
      version: z.int(),
      /** 2026-11-15: filled from Wikidata, by "Adicionar vários" or from a viewer suggestion */
      source: z.enum(['wikidata', 'bulk', 'suggestion']).optional(),
    })
    .strict(),
  'catalog.save': z
    .object({ kind: itemKind, version: z.int(), fields: z.array(catalogField).max(40) })
    .strict(),
  'catalog.publish': z
    .object({
      kind: itemKind,
      slot: z.int(),
      version: z.int(),
      /** 2026-11-15: published by the worker at the scheduled time */
      scheduled: z.boolean().optional(),
    })
    .strict(),
  /** "Agendar publicação" (2026-11-15): the time set, or null when cancelled */
  'catalog.schedule': z
    .object({ kind: itemKind, publishAt: z.iso.datetime().nullable(), version: z.int() })
    .strict(),
  /** the worker couldn't publish at the scheduled time (the reason, by code) */
  'catalog.scheduleFailed': z
    .object({
      kind: itemKind,
      code: z.enum(['INCOMPLETE', 'CATALOG_FULL', 'SLOT_TAKEN', 'INVALID_STATE', 'OTHER']),
    })
    .strict(),
  'catalog.revert': z.object({ kind: itemKind, toVersion: z.int(), version: z.int() }).strict(),
  'catalog.slots': z.object({ kind: itemKind, moved: z.int().nonnegative() }).strict(),
  'catalog.replace': z
    .object({ kind: itemKind, slot: z.int().nullable(), replacementId: z.uuid().nullable() })
    .strict(),
  'catalog.restore': z
    .object({ kind: itemKind, status: z.enum(['ACTIVE', 'WATCHED', 'DRAFT']) })
    .strict(),
  'catalog.watched': z.object({ kind: itemKind, offStream: z.boolean().optional() }).strict(),
  'catalog.watchedPlace': z.object({ kind: itemKind, offStream: z.boolean() }).strict(),
  // written by #88's manual marathon stepper (removed 2026-11-13); kept so those rows still read
  'catalog.progress': z
    .object({ kind: itemKind, from: z.int().min(0), to: z.int().min(0), total: z.int().min(0) })
    .strict(),
  'catalog.unwatched': z
    .object({ kind: itemKind, status: z.enum(['ACTIVE', 'SPONSORED', 'FUNDED', 'DRAFT']) })
    .strict(),
  'catalog.delete': z.object({ kind: itemKind }).strict(),
  'campaign.open': z
    .object({
      goalCents: z.int().positive(),
      formulaGoalCents: z.int().positive(),
      deadlineAt: z.iso.datetime(),
    })
    .strict(),
  'campaign.extend': z
    .object({ deadlineAt: z.iso.datetime(), extensions: z.int().positive() })
    .strict(),
  'campaign.goal': z
    .object({ fromCents: z.int().positive(), toCents: z.int().positive(), funded: z.boolean() })
    .strict(),

  // ── Phase 2 (payments) — amounts and statuses only; never e-mail, IP, Pix payloads or tokens ──
  'order.create': z
    .object({
      kind: orderKind,
      totalCents: z.int().positive(),
      voucher: z.boolean(),
      queueJumpTier: z.string().max(24).nullable(),
      guest: z.boolean(),
    })
    .strict(),
  'order.cancel': z.object({ kind: orderKind, by: z.enum(['buyer', 'checkout-failure']) }).strict(),
  'order.expire': z.object({ kind: orderKind }).strict(),
  'order.claim': z.object({ kind: orderKind }).strict(),
  'payment.status': z
    .object({
      from: paymentStatus,
      to: paymentStatus,
      orderFrom: orderStatus,
      orderTo: orderStatus,
      reason: z.enum([
        'approved',
        'late-approval',
        'hold-lost',
        'verification-failed',
        'unknown-status',
        'rejected',
        'cancelled',
        'refunded',
        'charged-back',
        'in-mediation',
        'update',
      ]),
      funded: z.boolean().optional(),
    })
    .strict(),

  // ── Phase 3 (reviews) — statuses and counts only; never review text or report notes ──
  'review.autohide': z.object({ reports: z.int().positive() }).strict(),
  'moderation.review': z
    .object({
      action: z.enum(['HIDE', 'RESTORE', 'DISMISS', 'REMOVE']),
      from: moderationStatus,
      to: moderationStatus,
      reports: z.int().nonnegative(),
    })
    .strict(),

  // ── Phase 4 (operations) — ids, statuses, counts and field names only ──
  'session.create': z
    .object({ startsAt: z.iso.datetime(), capacityMinutes: z.int().positive() })
    .strict(),
  'session.update': z
    .object({ fields: z.array(z.enum(['startsAt', 'capacityMinutes', 'publicNote'])).max(3) })
    .strict(),
  'session.start': z.object({}).strict(),
  'session.end': z.object({ returnedToQueue: z.int().nonnegative() }).strict(),
  'session.cancel': z.object({ returnedToQueue: z.int().nonnegative() }).strict(),
  'session.reorder': z.object({ entries: z.int().nonnegative() }).strict(),
  'session.clear': z.object({ hidden: z.int().nonnegative() }).strict(),
  'session.postpone': z
    .object({ days: z.int().positive(), cascade: z.boolean(), sessions: z.int().positive() })
    .strict(),
  'schedule.add': z
    .object({
      sessionId: z.uuid(),
      kind: z.enum(['ORDER', 'CAMPAIGN']),
      runtimeMinutes: z.int().nonnegative(),
    })
    .strict(),
  'schedule.remove': z
    .object({ sessionId: z.uuid(), kind: z.enum(['ORDER', 'CAMPAIGN']) })
    .strict(),
  /** "Mover para outra live" (2026-11-13): straight from one session to another */
  'schedule.move': z
    .object({
      from: z.uuid(),
      to: z.uuid(),
      kind: z.enum(['ORDER', 'CAMPAIGN', 'SEGMENT']),
      minutes: z.int().nonnegative(),
    })
    .strict(),
  'schedule.now': z.object({ sessionId: z.uuid() }).strict(),
  'schedule.complete': z.object({ sessionId: z.uuid() }).strict(),
  /** live segments (2026-11-04): part of a series/franchise, or a custom event */
  'segment.add': z
    .object({
      sessionId: z.uuid(),
      kind: z.enum(['PART', 'EVENT']),
      minutes: z.int().min(1).max(1440),
    })
    .strict(),
  'segment.remove': z.object({ sessionId: z.uuid(), kind: z.enum(['PART', 'EVENT']) }).strict(),
  'segment.now': z.object({ sessionId: z.uuid() }).strict(),
  'segment.poster': z.object({ sessionId: z.uuid(), poster: z.boolean() }).strict(),
  'segment.complete': z.object({ sessionId: z.uuid(), finish: z.boolean() }).strict(),
  'order.reschedule': z
    .object({ from: z.uuid(), to: z.uuid(), count: z.int().min(1).max(2) })
    .strict(),
  'order.texts': z
    .object({
      message: textDecision.optional(),
      displayName: textDecision.optional(),
      wall: z.literal(false).optional(),
    })
    .strict(),
  'order.accept': z.object({ kind: orderKind, totalCents: z.int().positive() }).strict(),
  'order.manual': z
    .object({
      kind: orderKind,
      totalCents: z.int().positive(),
      named: z.boolean(),
      message: z.boolean(),
    })
    .strict(),
  'legal.publish': z
    .object({
      version: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      refundVersion: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      types: z.int().min(1).max(3),
    })
    .strict(),
  'order.manual-undo': z
    .object({ kind: orderKind, totalCents: z.int().positive(), from: orderStatus })
    .strict(),
  'refund.request': z
    .object({
      reason: z.enum(['DUPLICATE_PAYMENT', 'PROCESSING_ERROR', 'LEGAL_REQUIREMENT']),
      amountCents: z.int().positive(),
      from: orderStatus,
    })
    .strict(),
  'user.suspend': z
    .object({ until: z.iso.datetime().nullable(), days: z.int().positive().nullable() })
    .strict(),
  'user.unsuspend': z.object({}).strict(),
  'user.role': z.object({ from: role, to: role }).strict(),
  /** "Quem pode o quê" (2026-12-24) */
  'team.access': z.object({ place: accessPlace, level: accessLevel }).strict(),
  'user.vip': z.object({ vip: z.boolean() }).strict(),
  /** checkout counters cleared for one account (2026-11-04) */
  'user.unthrottle': z
    .object({ cleared: z.int().nonnegative(), ips: z.int().nonnegative() })
    .strict(),
  'user.erase': z
    .object({ reviews: z.int().nonnegative(), orders: z.int().nonnegative() })
    .strict(),
  'user.export': z.object({}).strict(),
  // "Redes sociais" (2026-12-24): what changed and its kind, never the text
  'social.create': z.object({ kind: socialKind }).strict(),
  'social.update': z.object({ kind: socialKind }).strict(),
  'social.delete': z.object({ kind: socialKind }).strict(),
  // the account of a network, connected or taken off; never its name or keys
  'social.connect': z.object({ network: socialNetwork }).strict(),
  'social.disconnect': z.object({ network: socialNetwork }).strict(),
  'overlay.key.create': z.object({ widgets: z.array(overlayWidget).min(1).max(6) }).strict(),
  'overlay.key.revoke': z.object({}).strict(),
  'goal.create': z.object({ metric: goalMetric, target: z.int().positive() }).strict(),
  'goal.update': z
    .object({
      fields: z
        .array(
          z.enum([
            'title',
            'target',
            'startsAt',
            'endsAt',
            'active',
            'showOnOverlay',
            'showOnMediaKit',
          ]),
        )
        .max(7),
    })
    .strict(),
  'goal.delete': z.object({}).strict(),
  // subathon timer (2026-11-03): settings and clock changes; the ledger itself is SubathonEntry
  'subathon.create': z
    .object({
      initialSeconds: z.int().min(0),
      secondsPerReal: z.int().positive(),
      capSeconds: z.int().positive().nullable(),
    })
    .strict(),
  'subathon.update': z
    .object({
      fields: z
        .array(z.enum(['title', 'secondsPerReal', 'capSeconds', 'rates']))
        .min(1)
        .max(4),
    })
    .strict(),
  'subathon.status': z
    .object({
      from: z.enum(['READY', 'RUNNING', 'PAUSED', 'ENDED']),
      to: z.enum(['READY', 'RUNNING', 'PAUSED', 'ENDED']),
      remainingSeconds: z.int().min(0),
      /** 2026-11-04: changed from the chat command (StreamElements), not the dashboard */
      via: z.literal('command').optional(),
    })
    .strict(),
  'subathon.command-key': z.object({ change: z.enum(['created', 'revoked']) }).strict(),
  'subathon.adjust': z.object({ seconds: z.int(), appliedSeconds: z.int() }).strict(),
  'stats.update': z
    .object({
      platform: platform,
      metric: z.string().regex(/^[a-z0-9_]{2,32}$/),
      manual: z.boolean(),
    })
    .strict(),
  'contact.status': z.object({ to: z.enum(['NEW', 'READ', 'ARCHIVED', 'SPAM']) }).strict(),
  'contact.delete': z.object({}).strict(),
  'game.create': z.object({ status: z.enum(['PLAYING', 'FINISHED', 'DROPPED']) }).strict(),
  'game.update': z.object({ status: z.enum(['PLAYING', 'FINISHED', 'DROPPED']) }).strict(),
  'game.delete': z.object({}).strict(),
  'season.update': z
    .object({
      theme: z.enum(['none', ...SEASONS]),
      until: z.iso.date().nullable(),
    })
    .strict(),
  'oscars.update': z
    .object({
      categories: z.number().int().min(0).max(40),
      nominees: z.number().int().min(0).max(800),
      winners: z.number().int().min(0).max(40),
    })
    .strict(),
  'birthday.set': z.object({ changed: z.boolean() }).strict(),
  'birthday.remove': z.object({}).strict(),
  'popup.update': z
    .object({ active: z.boolean(), renewed: z.boolean(), image: z.boolean() })
    .strict(),
  'alerts.test': z.object({ voice: z.boolean() }).strict(),
  'alerts.update': z
    .object({
      voice: z.boolean(),
      voiceName: z.string().regex(/^pt-BR-[A-Za-z0-9-]{1,40}$/),
      elevenVoiceId: z
        .string()
        .regex(/^[a-z0-9]{20}$/i)
        .nullable(),
      elevenModel: z.enum(['eleven_multilingual_v2', 'eleven_flash_v2_5']),
      chat: z.boolean(),
    })
    .strict(),
  'settings.update': z
    .object({ key: z.enum(['orders.open', 'roleta.open']), value: z.boolean() })
    .strict(),
  'voucher.create': z
    .object({ kind: z.enum(['PERCENT', 'FIXED']), maxRedemptions: z.int().positive().nullable() })
    .strict(),
  'voucher.update': z
    .object({ fields: z.array(z.enum(['active', 'endsAt', 'maxRedemptions'])).max(3) })
    .strict(),
  'orders.export': z
    .object({ month: z.string().regex(/^\d{4}-\d{2}$/), rows: z.int().nonnegative() })
    .strict(),
  'audit.export': z.object({ rows: z.int().nonnegative() }).strict(),
  // ── Phase 6 ──
  'link.create': z.object({ visible: z.boolean() }).strict(),
  /** Emblemas (2026-11-12): the shape of a badge; its name and art are on the row itself */
  'badge.create': z
    .object({
      hasCode: z.boolean(),
      maxClaims: z.int().min(1).nullable(),
      minutes: z.int().min(1),
    })
    .strict(),
  'badge.update': z
    .object({
      hasCode: z.boolean(),
      maxClaims: z.int().min(1).nullable(),
      minutes: z.int().min(1),
    })
    .strict(),
  'badge.give': z.object({ badgeId: z.uuid() }).strict(),
  'badge.end': z.object({ claims: z.int().min(0) }).strict(),
  'badge.delete': z.object({ claims: z.literal(0) }).strict(),
  /** Guia de Winden photos (2026-11-12): which slot of which guide; the asset is the target */
  'guide.portrait.set': z.object({ guide: z.string().max(40), slot: z.string().max(60) }).strict(),
  'guide.portrait.remove': z
    .object({ guide: z.string().max(40), slot: z.string().max(60) })
    .strict(),
  /** Chat da live (2026-11-11): the line as it went to the public chat, and whether it got there */
  'chat.say': z
    .object({
      text: z.string().min(1).max(500),
      ok: z.boolean(),
      reason: z.enum(['not-configured', 'no-channel', 'unreachable', 'rejected']).nullable(),
      status: z.int().min(100).max(599).nullable(),
      /** an automatic announcement (2026-11-13): which one; absent when someone sent it */
      auto: z.enum(['start', 'now', 'badge']).optional(),
    })
    .strict(),
  'chat.announce.update': z
    .object({ start: z.boolean(), now: z.boolean(), badge: z.boolean() })
    .strict(),
  'chat.presets.update': z.object({ count: z.int().min(0).max(20) }).strict(),
  'link.update': z
    .object({ fields: z.array(z.enum(['label', 'note', 'url', 'visible'])).max(4) })
    .strict(),
  'link.delete': z.object({}).strict(),
  'link.reorder': z.object({ count: z.int().min(0).max(30) }).strict(),
  'release.create': z
    .object({ linked: z.boolean(), poster: z.boolean(), yearOnly: z.boolean() })
    .strict(),
  'release.update': z
    .object({
      fields: z
        .array(
          z.enum(['itemId', 'title', 'seasonLabel', 'releaseDate', 'yearOnly', 'note', 'posterId']),
        )
        .max(7),
    })
    .strict(),
  'release.delete': z.object({}).strict(),
  /** "Dias sem live" (2026-11-13) */
  'dayoff.create': z
    .object({
      reason: z.enum(['FOLGA', 'VIAGEM', 'OUTRO']),
      days: z.int().min(1).max(31),
      note: z.boolean(),
    })
    .strict(),
  'dayoff.delete': z.object({ reason: z.enum(['FOLGA', 'VIAGEM', 'OUTRO']) }).strict(),
  'suggestion.status': z
    .object({
      from: z.enum(['NEW', 'ACCEPTED', 'DISMISSED', 'WATCHED']),
      to: z.enum(['NEW', 'ACCEPTED', 'DISMISSED', 'WATCHED']),
    })
    .strict(),
  /** "Criar rascunho" (2026-11-15): a draft made (or found) for a suggestion; how many viewers'
   *  suggestions of the same title it answered */
  'suggestion.draft': z
    .object({ itemId: z.uuid(), existed: z.boolean(), suggestions: z.int().min(1) })
    .strict(),
  // ── Roleta (2026-11-04): what was won, never the coupon code ──
  'bingo.call': z
    .object({
      position: z.int().min(1).max(18),
      called: z.boolean(),
      day: z.iso.date(),
    })
    .strict(),
  'bingo.items': z.object({ positions: z.array(z.int().min(1).max(18)).min(1).max(18) }).strict(),
  'roleta.win': z.object({ prize: roletaPrize }).strict(),
  'roleta.status': z
    .object({ prize: roletaPrize, from: roletaPrizeStatus, to: roletaPrizeStatus })
    .strict(),
} as const;

export type AuditAction = keyof typeof AUDIT_ACTIONS;

export type AuditEntry<A extends AuditAction> = {
  action: A;
  actor: { id: string; role: Role } | null;
  targetType: string;
  targetId?: string | null;
  metadata: z.input<(typeof AUDIT_ACTIONS)[A]>;
  requestId?: string | null;
};

type Tx = Prisma.TransactionClient | PrismaClient;

/** Insert one audit row (inside the caller's transaction when `tx` is given). */
export async function audit<A extends AuditAction>(
  entry: AuditEntry<A>,
  tx: Tx = db(),
): Promise<void> {
  const metadata = AUDIT_ACTIONS[entry.action].parse(entry.metadata) as Prisma.InputJsonValue;
  await tx.auditLog.create({
    data: {
      actorId: entry.actor?.id ?? null,
      actorRole: entry.actor?.role ?? null,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId ?? null,
      metadata,
      requestId: entry.requestId ?? null,
    },
  });
  // every audited change can show on a public page: forget the pages' few seconds of memory now,
  // and once more after the surrounding transaction has had time to commit (2026-12-19)
  invalidatePublicCache();
  setTimeout(invalidatePublicCache, 1_000).unref();
}
