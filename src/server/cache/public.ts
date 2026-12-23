import 'server-only';
import { AsyncLocalStorage } from 'node:async_hooks';
import { cache } from 'react';
import { getEnv } from '../env';

/**
 * A few seconds of memory for the public pages (2026-12-19, "faster pages").
 *
 * Every visitor sees the same Filmes board, Fila, Cronograma, title page, ranking… so instead of
 * asking Postgres again for each visit, a read wrapped here answers from memory for
 * PUBLIC_CACHE_SECONDS (5 s in production, 0 elsewhere unless set):
 * - one load per key at a time: visitors who arrive together wait for the same query;
 * - each caller gets its own copy (`structuredClone`), so a page that sorts or edits what it got
 *   can't change what the next visitor sees;
 * - a failed load is not kept;
 * - a call that passes a Date (a pinned clock: tests, jobs) always reads the database;
 * - every audited change in this process empties it (`audit()` → `invalidatePublicCache`), so the
 *   team sees its own edits at once; changes made by the worker show within the few seconds;
 * - within one page render the same call is shared even with the cache off (React `cache`), so a
 *   title page and its metadata read the title once.
 *
 * Only for reads that are the same for every visitor and are never used to decide a write.
 *
 * Enforced since 2026-12-23: the session can't be read inside a wrapped read, with the cache on or
 * off. `getCurrentSession` calls `refuseInSharedRead`, which throws there. An error page is better
 * than one visitor's data on another visitor's screen.
 */
const sharedRead = new AsyncLocalStorage<string>();

/** Throws when called (at any depth) inside a `publicCached` read. */
export function refuseInSharedRead(what: string): void {
  const name = sharedRead.getStore();
  if (name) {
    throw new Error(`publicCached("${name}") read ${what}: it differs per visitor, never cache it`);
  }
}

type Entry = { at: number; value: Promise<unknown> };

const MAX_ENTRIES = 2_000;
const store = new Map<string, Entry>();
let generation = 0;
let ttlOverrideMs: number | undefined;

function ttlMs(): number {
  if (ttlOverrideMs !== undefined) return ttlOverrideMs;
  const env = getEnv();
  return (env.PUBLIC_CACHE_SECONDS ?? (env.NODE_ENV === 'production' ? 5 : 0)) * 1000;
}

function remember(key: string, load: () => Promise<unknown>, now: number): Promise<unknown> {
  const ttl = ttlMs();
  if (ttl <= 0) return load();
  const hit = store.get(key);
  if (hit && now - hit.at < ttl) return hit.value;
  if (store.size >= MAX_ENTRIES) {
    for (const [k, e] of store) if (now - e.at >= ttl) store.delete(k);
    if (store.size >= MAX_ENTRIES) store.clear();
  }
  const gen = generation;
  const value = load();
  const entry = { at: now, value };
  store.set(key, entry);
  value.catch(() => {
    if (store.get(key) === entry) store.delete(key);
  });
  // emptied while loading: answer this caller, keep nothing that may predate the change
  void value.then(
    () => {
      if (gen !== generation && store.get(key) === entry) store.delete(key);
    },
    () => {},
  );
  return value;
}

/** One memo per page render (outside a render, a fresh one per call). */
const perRender = cache(() => new Map<string, Promise<unknown>>());

/** Wrap a public, visitor-independent read (see above). `name` must be unique. */
export function publicCached<A extends unknown[], R>(
  name: string,
  load: (...args: A) => Promise<R>,
): (...args: A) => Promise<R> {
  const guarded = (...args: A) => sharedRead.run(name, () => load(...args));
  return async (...args: A): Promise<R> => {
    if (args.some((a) => a instanceof Date)) return guarded(...args);
    const key = `${name}:${JSON.stringify(args)}`;
    const memo = perRender();
    let value = memo.get(key);
    if (!value) {
      value = remember(key, () => guarded(...args), Date.now());
      memo.set(key, value);
    }
    return structuredClone((await value) as R);
  };
}

/** Forget everything (an audited change happened). */
export function invalidatePublicCache(): void {
  generation += 1;
  store.clear();
}

/** Tests: run with a cache lifetime (ms), or `undefined` to go back to the configured one. */
export function setPublicCacheTtlForTests(ms: number | undefined): void {
  ttlOverrideMs = ms;
  invalidatePublicCache();
}
