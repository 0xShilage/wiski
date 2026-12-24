import 'server-only';
import type { Role } from '@/generated/prisma/client';
import { audit } from '../audit/audit';
import { CLOSED_COPY, CLOSED_TEXT_KEY } from '../checkout/status';
import { db } from '../db';
import { plainText } from '../text/sanitize';

/** The site's switch (step-up): checkout on/off (Phase 2 fail-closed gate) and what it says when off. */
type Ctx = { actor: { id: string; role: Role }; requestId: string | null };

export async function getSettings() {
  const rows = await db().appSetting.findMany({
    where: { key: { in: ['orders.open', CLOSED_TEXT_KEY] } },
  });
  const text = rows.find((r) => r.key === CLOSED_TEXT_KEY)?.value;
  return {
    ordersOpen: rows.find((r) => r.key === 'orders.open')?.value !== false,
    closedText: typeof text === 'string' && text ? text : CLOSED_COPY.CLOSED_BY_STREAMER,
  };
}

/** The words shown instead of the pay button while it is off; empty = the usual ones. */
async function saveClosedText(t: Pick<ReturnType<typeof db>, 'appSetting'>, text: string) {
  const value = plainText(text).slice(0, 140);
  await t.appSetting.upsert({
    where: { key: CLOSED_TEXT_KEY },
    create: { key: CLOSED_TEXT_KEY, value },
    update: { value },
  });
}

export async function setOrdersOpen(ctx: Ctx, open: boolean, closedText?: string) {
  await db().$transaction(async (t) => {
    if (closedText !== undefined) await saveClosedText(t, closedText);
    await t.appSetting.upsert({
      where: { key: 'orders.open' },
      create: { key: 'orders.open', value: open },
      update: { value: open },
    });
    await audit(
      {
        action: 'settings.update',
        actor: ctx.actor,
        requestId: ctx.requestId,
        targetType: 'AppSetting',
        targetId: 'orders.open',
        metadata: { key: 'orders.open', value: open },
      },
      t,
    );
  });
  return getSettings();
}
