import 'server-only';
import type { User } from '@/generated/prisma/client';
import { DEFAULT_AVATAR } from '@/lib/avatars';
import { audit } from '../audit/audit';
import { db } from '../db';
import { HttpError } from '../http/problem';
import { USERNAME_HOLD_MS } from '../auth/accounts';
import { randomToken } from '../security/crypto';
import { exportPersonal } from '../personal/store';

/**
 * LGPD self-service (05 §13, 02 §5, Q14): download everything we hold about you, or erase your
 * account. Erasure removes reviews, likes, reports, suggestions, badge claims and passkeys, ends
 * every session and anonymises the account row (it stays only so paid orders — kept 5 years for tax/accounting —
 * still point somewhere). The username is held for 30 days so nobody can take it over at once.
 */
export const LgpdProblems = {
  streamer: () =>
    new HttpError(409, 'STREAMER_ACCOUNT', 'A conta do streamer não pode ser apagada por aqui.'),
  confirm: () =>
    new HttpError(
      422,
      'CONFIRMATION_MISMATCH',
      'Digite seu nome de usuário exatamente como aparece.',
    ),
  pending: () =>
    new HttpError(
      409,
      'PENDING_ORDER',
      'Você tem um pedido aguardando pagamento. Pague ou cancele antes de apagar a conta.',
    ),
};

export async function exportMyData(user: User, requestId: string | null) {
  const [
    sessions,
    orders,
    reviews,
    likes,
    reports,
    legal,
    passkeys,
    suggestions,
    roleta,
    badges,
    bingoCards,
    bingoWins,
    oscarGuesses,
    birthday,
    personal,
  ] = await Promise.all([
    db().session.findMany({
      where: { userId: user.id },
      select: { createdAt: true, lastSeenAt: true, uaFamily: true, revokedAt: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
    db().order.findMany({
      where: { userId: user.id },
      select: {
        publicCode: true,
        kind: true,
        status: true,
        totalCents: true,
        createdAt: true,
        paidAt: true,
        contactEmail: true,
        sponsorMessage: true,
        showSponsorName: true,
        item: { select: { title: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    db().review.findMany({
      where: { userId: user.id },
      select: {
        rating: true,
        body: true,
        containsSpoilers: true,
        status: true,
        createdAt: true,
        editedAt: true,
        item: { select: { title: true } },
      },
    }),
    db().reviewLike.findMany({
      where: { userId: user.id },
      select: { createdAt: true, review: { select: { item: { select: { title: true } } } } },
    }),
    db().reviewReport.findMany({
      where: { reporterId: user.id },
      select: { reason: true, note: true, status: true, createdAt: true },
    }),
    db().legalAcceptance.findMany({
      where: { OR: [{ userId: user.id }, { order: { userId: user.id } }] },
      select: { acceptedAt: true, document: { select: { type: true, version: true } } },
    }),
    db().passkey.findMany({
      where: { userId: user.id },
      select: { label: true, createdAt: true, lastUsedAt: true },
    }),
    db().suggestion.findMany({
      where: { userId: user.id },
      select: { kind: true, title: true, year: true, note: true, status: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    }),
    db().roletaSpin.findMany({
      where: { userId: user.id },
      select: {
        prize: true,
        status: true,
        twitchLogin: true,
        createdAt: true,
        deliveredAt: true,
        voucher: { select: { code: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    db().badgeClaim.findMany({
      where: { userId: user.id },
      select: { claimedAt: true, badge: { select: { name: true } } },
      orderBy: { claimedAt: 'desc' },
    }),
    db().bingoCard.findMany({
      where: { userId: user.id },
      select: { day: true, cells: true, createdAt: true },
      orderBy: { day: 'desc' },
    }),
    db().bingoWin.findMany({
      where: { userId: user.id },
      select: { day: true, place: true, line: true, wonAt: true },
      orderBy: { day: 'desc' },
    }),
    db().oscarGuess.findMany({
      where: { userId: user.id },
      select: { edition: true, category: true, nomineeId: true, createdAt: true, updatedAt: true },
      orderBy: [{ edition: 'desc' }, { category: 'asc' }],
    }),
    db().birthday.findUnique({
      where: { userId: user.id },
      select: { month: true, day: true, updatedAt: true },
    }),
    // the panel's "Vida pessoal" (2026-12-24), readable: it is the owner asking
    exportPersonal(user.id),
  ]);
  await audit({
    action: 'user.export',
    actor: { id: user.id, role: user.role },
    requestId,
    targetType: 'User',
    targetId: user.id,
    metadata: {},
  });
  return {
    exportedAt: new Date().toISOString(),
    account: {
      username: user.username,
      email: user.email,
      avatarKey: user.avatarKey,
      role: user.role,
      vip: user.isVip,
      showAchievements: user.showAchievements,
      nameBadge: user.nameBadgeRole
        ? { kind: 'role' }
        : user.nameBadgeAchievement
          ? { kind: 'achievement', id: user.nameBadgeAchievement }
          : user.nameBadgeEmblemId
            ? { kind: 'emblem', id: user.nameBadgeEmblemId }
            : null,
      status: user.status,
      createdAt: user.createdAt.toISOString(),
    },
    sessions,
    orders: orders.map(({ item, ...o }) => ({ ...o, title: item.title })),
    reviews: reviews.map(({ item, ...r }) => ({ ...r, title: item.title })),
    likes: likes.map((l) => ({ createdAt: l.createdAt, title: l.review.item.title })),
    reports,
    legalAcceptances: legal.map((l) => ({ ...l.document, acceptedAt: l.acceptedAt })),
    passkeys,
    suggestions,
    roleta: roleta.map(({ voucher, ...r }) => ({ ...r, couponCode: voucher?.code ?? null })),
    badges: badges.map((b) => ({ badge: b.badge.name, claimedAt: b.claimedAt })),
    bingo: {
      cards: bingoCards.map((c) => ({ ...c, day: c.day.toISOString().slice(0, 10) })),
      wins: bingoWins.map((w) => ({ ...w, day: w.day.toISOString().slice(0, 10) })),
    },
    oscarGuesses,
    birthday,
    personal,
    // never the secret or the codes — only whether it is on
    authenticatorApp: {
      enabledAt: user.totpEnabledAt?.toISOString() ?? null,
    },
  };
}

export async function eraseMyAccount(
  user: User,
  confirmUsername: string,
  requestId: string | null,
  now = new Date(),
) {
  if (user.role === 'STREAMER') throw LgpdProblems.streamer();
  if (!user.username || confirmUsername.trim().toLowerCase() !== user.username) {
    throw LgpdProblems.confirm();
  }
  const pending = await db().order.count({ where: { userId: user.id, status: 'PENDING_PAYMENT' } });
  if (pending) throw LgpdProblems.pending();
  const tag = randomToken(6)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '0')
    .slice(0, 8)
    .padEnd(8, '0');
  await db().$transaction(async (t) => {
    const reviews = await t.review.deleteMany({ where: { userId: user.id } }); // likes/reports on them cascade
    await t.reviewLike.deleteMany({ where: { userId: user.id } });
    await t.reviewReport.deleteMany({ where: { reporterId: user.id } });
    await t.passkey.deleteMany({ where: { userId: user.id } });
    await t.suggestion.deleteMany({ where: { userId: user.id } });
    // Roleta: the spins go; a coupon nobody can see any more is switched off
    const won = await t.roletaSpin.findMany({
      where: { userId: user.id, voucherId: { not: null } },
      select: { voucherId: true },
    });
    if (won.length) {
      await t.voucher.updateMany({
        where: { id: { in: won.map((w) => w.voucherId!) } },
        data: { active: false },
      });
    }
    await t.roletaSpin.deleteMany({ where: { userId: user.id } });
    await t.badgeClaim.deleteMany({ where: { userId: user.id } });
    await t.bingoCard.deleteMany({ where: { userId: user.id } });
    await t.bingoWin.deleteMany({ where: { userId: user.id } });
    await t.oscarGuess.deleteMany({ where: { userId: user.id } });
    await t.personalRecord.deleteMany({ where: { userId: user.id } });
    await t.panelRecord.updateMany({
      where: { editedById: user.id },
      data: { editedById: null },
    });
    await t.mfaRecoveryCode.deleteMany({ where: { userId: user.id } });
    await t.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: now },
    });
    const orders = await t.order.count({ where: { userId: user.id } });
    if (user.username) {
      await t.usernameHold.upsert({
        where: { username: user.username },
        create: {
          username: user.username,
          userId: user.id,
          releasedAt: now,
          holdUntil: new Date(now.getTime() + USERNAME_HOLD_MS),
        },
        update: {
          userId: user.id,
          releasedAt: now,
          holdUntil: new Date(now.getTime() + USERNAME_HOLD_MS),
        },
      });
    }
    await t.user.update({
      where: { id: user.id },
      data: {
        status: 'DELETED',
        deletedAt: now,
        suspendedUntil: null,
        username: `removido_${tag}`,
        usernameChangedAt: null,
        email: `removido-${user.id}@invalid.wiski.fun`,
        emailVerified: false,
        googleSub: `deleted:${user.id}`,
        avatarKey: DEFAULT_AVATAR,
        role: 'USER',
        isVip: false,
        vipSince: null,
        nameBadgeAchievement: null,
        nameBadgeRole: false,
        totpSecretEnc: null,
        totpEnabledAt: null,
        totpLastStep: null,
        mfaEpoch: { increment: 1 },
      },
    });
    await audit(
      {
        action: 'user.erase',
        actor: { id: user.id, role: user.role },
        requestId,
        targetType: 'User',
        targetId: user.id,
        metadata: { reviews: reviews.count, orders },
      },
      t,
    );
  });
}
