import 'server-only';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { refuseInSharedRead } from '../cache/public';
import { COOKIE } from './cookies';
import { loadSession, type SessionContext } from './session';

const sessionOfRequest = cache(async (): Promise<SessionContext | null> => {
  const token = (await cookies()).get(COOKIE.session)?.value;
  return token ? loadSession(token) : null;
});

/**
 * Session for Server Components (deduplicated per request). Route handlers use route() instead.
 * Throws inside a `publicCached` read: what it returns belongs to one visitor. Not `async`: at
 * build time the static 404 needs `cookies()` to be the first thing that refuses to prerender.
 */
export function getCurrentSession(): Promise<SessionContext | null> {
  refuseInSharedRead('the session');
  return sessionOfRequest();
}
