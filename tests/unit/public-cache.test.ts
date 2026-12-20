/** The public pages' few seconds of memory (2026-12-19, src/server/cache/public.ts). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  invalidatePublicCache,
  publicCached,
  setPublicCacheTtlForTests,
} from '@/server/cache/public';

afterEach(() => {
  setPublicCacheTtlForTests(undefined);
  vi.useRealTimers();
});

describe('publicCached', () => {
  it('answers from memory within the lifetime, then reads again', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    setPublicCacheTtlForTests(5_000);
    let n = 0;
    const read = publicCached('t.basic', async () => ({ n: ++n }));
    expect(await read()).toEqual({ n: 1 });
    vi.advanceTimersByTime(4_000);
    expect(await read()).toEqual({ n: 1 });
    vi.advanceTimersByTime(1_500);
    expect(await read()).toEqual({ n: 2 });
  });

  it('keys by arguments; a Date argument (a pinned clock) always reads', async () => {
    setPublicCacheTtlForTests(5_000);
    const load = vi.fn(async (kind: string, now?: Date) => `${kind}:${now ? 'pinned' : 'now'}`);
    const read = publicCached('t.args', load);
    await read('MOVIE');
    await read('MOVIE');
    await read('SERIES');
    expect(load).toHaveBeenCalledTimes(2);
    await read('MOVIE', new Date());
    await read('MOVIE', new Date());
    expect(load).toHaveBeenCalledTimes(4);
  });

  it('visitors who arrive together share one load', async () => {
    setPublicCacheTtlForTests(5_000);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const load = vi.fn(async () => {
      await gate;
      return [1, 2, 3];
    });
    const read = publicCached('t.flight', load);
    const all = Promise.all([read(), read(), read()]);
    release();
    expect(await all).toEqual([
      [1, 2, 3],
      [1, 2, 3],
      [1, 2, 3],
    ]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('each caller gets its own copy (Dates and Maps kept)', async () => {
    setPublicCacheTtlForTests(5_000);
    const at = new Date('2026-12-19T12:00:00Z');
    const read = publicCached('t.clone', async () => ({
      list: [3, 1, 2],
      at,
      map: new Map([['a', 1]]),
    }));
    const a = await read();
    a.list.sort();
    a.map.set('b', 2);
    const b = await read();
    expect(b.list).toEqual([3, 1, 2]);
    expect(b.at).toBeInstanceOf(Date);
    expect(b.at.getTime()).toBe(at.getTime());
    expect([...b.map]).toEqual([['a', 1]]);
  });

  it('a failed load is not kept', async () => {
    setPublicCacheTtlForTests(5_000);
    let fail = true;
    const read = publicCached('t.fail', async () => {
      if (fail) throw new Error('db down');
      return 'ok';
    });
    await expect(read()).rejects.toThrow('db down');
    fail = false;
    expect(await read()).toBe('ok');
  });

  it('an audited change empties it, also for a load that was running at the time', async () => {
    setPublicCacheTtlForTests(5_000);
    let n = 0;
    let release: (() => void) | null = null;
    const read = publicCached('t.inval', async () => {
      n += 1;
      const mine = n;
      if (mine === 2) await new Promise<void>((r) => (release = r));
      return mine;
    });
    expect(await read()).toBe(1);
    invalidatePublicCache();
    const slow = read(); // load 2 starts…
    await Promise.resolve();
    invalidatePublicCache(); // …and a change lands while it runs
    release!();
    expect(await slow).toBe(2);
    expect(await read()).toBe(3); // load 2 was not kept
  });

  it('off (0 s): every call reads, but one render still shares a call', async () => {
    setPublicCacheTtlForTests(0);
    const load = vi.fn(async () => 'x');
    const read = publicCached('t.off', load);
    await read();
    await read();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
