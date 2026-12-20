/**
 * The public pages' few seconds of memory (2026-12-19) against the real database: a direct write
 * shows only after the lifetime, an audited change shows at once.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setPublicCacheTtlForTests } from '@/server/cache/public';
import { getPublic, listPublic } from '@/server/catalog/read';
import { putBirthday } from '@/server/community/birthdays';
import { db } from '@/server/db';
import { clearCatalog } from '../support/catalog';
import { liveMovie } from '../support/checkout';
import { makeUser } from '../support/db';

beforeEach(async () => {
  await clearCatalog();
  setPublicCacheTtlForTests(60_000);
});
afterEach(() => setPublicCacheTtlForTests(undefined));

describe('public cache', () => {
  it('a direct write waits for the lifetime; an audited change empties it at once', async () => {
    const movie = await liveMovie(100);
    expect((await listPublic('MOVIE')).find((m) => m.id === movie.id)?.title).toBe(movie.title);
    expect((await getPublic('MOVIE', movie.slug))?.title).toBe(movie.title);

    await db().catalogItem.update({ where: { id: movie.id }, data: { title: 'Outro título' } });
    expect((await listPublic('MOVIE')).find((m) => m.id === movie.id)?.title).toBe(movie.title);
    expect((await getPublic('MOVIE', movie.slug))?.title).toBe(movie.title);

    // any audited change (here: a birthday) forgets everything
    const st = await makeUser({ role: 'STREAMER' });
    const fan = await makeUser({ username: `fa${Date.now().toString(36)}` });
    await putBirthday(
      { actor: { id: st.id, role: st.role }, requestId: null },
      { username: fan.username!, date: { month: 3, day: 4 } },
    );
    expect((await listPublic('MOVIE')).find((m) => m.id === movie.id)?.title).toBe('Outro título');
    expect((await getPublic('MOVIE', movie.slug))?.title).toBe('Outro título');
  });

  it('a pinned clock always reads the database', async () => {
    const movie = await liveMovie(100);
    await listPublic('MOVIE');
    await db().catalogItem.update({ where: { id: movie.id }, data: { title: 'Agora' } });
    const fresh = await listPublic('MOVIE', new Date());
    expect(fresh.find((m) => m.id === movie.id)?.title).toBe('Agora');
  });
});
