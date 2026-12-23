/**
 * What belongs to one visitor never reaches the next one through the public pages' shared memory
 * (2026-12-23: "Pedido na conta …" showed the previous visitor's e-mail for up to 5 s).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCurrentSession } from '@/server/auth/current';
import { createSession } from '@/server/auth/session';
import { publicCached, setPublicCacheTtlForTests } from '@/server/cache/public';
import { checkoutProps } from '@/server/checkout/page-props';
import { db } from '@/server/db';
import { makeUser } from '../support/db';

const visitor = vi.hoisted(() => ({ token: null as string | null }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: () => (visitor.token ? { value: visitor.token } : undefined),
  }),
}));

const signedInAs = async (over: Parameters<typeof makeUser>[0] = {}) => {
  const user = await makeUser(over);
  const { token } = await createSession(user, { authTime: new Date(), uaFamily: null });
  return { user, token };
};

beforeEach(() => setPublicCacheTtlForTests(60_000));
afterEach(() => {
  visitor.token = null;
  setPublicCacheTtlForTests(undefined);
});

describe('the checkout on a title page', () => {
  it('shows each visitor their own account, with the shared memory on', async () => {
    const mod = await signedInAs({ role: 'MODERATOR' });
    const fan = await signedInAs();
    await db().user.update({ where: { id: fan.user.id }, data: { isVip: true } });

    visitor.token = mod.token;
    expect(await checkoutProps()).toMatchObject({
      signedIn: { email: mod.user.email },
      perk: 'MODERATOR',
    });

    // a guest right after: no account, no perk, and nothing of the first visitor anywhere
    visitor.token = null;
    const guest = await checkoutProps();
    expect(guest).toMatchObject({ signedIn: null, perk: null });
    expect(JSON.stringify(guest)).not.toContain(mod.user.email);

    visitor.token = fan.token;
    expect(await checkoutProps()).toMatchObject({
      signedIn: { email: fan.user.email },
      perk: 'VIP',
    });
  });

  it('visitors who arrive together each get their own', async () => {
    const a = await signedInAs();
    visitor.token = a.token;
    const first = checkoutProps();
    await Promise.resolve();
    const mine = await first;
    visitor.token = null;
    const [g1, g2] = await Promise.all([checkoutProps(), checkoutProps()]);
    expect(mine.signedIn).toEqual({ email: a.user.email });
    expect([g1.signedIn, g2.signedIn]).toEqual([null, null]);
  });
});

describe('the lock on shared reads', () => {
  it.each([60_000, 0])(
    'a shared read that asks for the session fails (memory %i ms)',
    async (ms) => {
      setPublicCacheTtlForTests(ms);
      const { token } = await signedInAs();
      visitor.token = token;
      const deep = async () => (await getCurrentSession())?.user.email ?? null;
      const read = publicCached(`t.private.${ms}`, async () => ({ email: await deep() }));
      await expect(read()).rejects.toThrow(/differs per visitor/);
      // outside a shared read it works as always
      expect((await getCurrentSession())?.user.id).toBeTruthy();
    },
  );
});
