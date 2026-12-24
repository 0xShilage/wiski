'use client';

import { useCallback, useRef, useState } from 'react';
import { adminFetch } from '@/lib/passkey-client';
import type { PagePrefs, PersonalPrefs, Saved } from '@/lib/personal/schema';

export type Notice = { ok: boolean; text: string } | null;

/** Every record hook of a page writes its last problem here, so the page shows one notice. */
export function useNotice() {
  const [notice, setNotice] = useState<Notice>(null);
  const say = useCallback((text: string) => setNotice({ ok: true, text }), []);
  const fail = useCallback((text: string) => setNotice({ ok: false, text }), []);
  const clear = useCallback(() => setNotice(null), []);
  return { notice, say, fail, clear };
}

export type Records<D> = {
  list: Saved<D>[];
  busy: boolean;
  add: (data: Partial<D>) => Promise<Saved<D> | null>;
  /** shows the change at once; puts the old one back if the server refuses */
  change: (id: string, patch: Partial<D>) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
};

/**
 * A list of the panel's records (2026-12-24): personal ones (`personal/task`) and the team's
 * (`social/post`). Writes to one record wait for the one before, so quick taps never collide.
 */
export function useRecords<D>(
  path: string,
  initial: Saved<D>[],
  fail: (text: string) => void,
): Records<D> {
  const [list, setList] = useState(initial);
  const [busy, setBusy] = useState(false);
  const now = useRef(initial);
  const queue = useRef(new Map<string, Promise<unknown>>());
  const url = `/api/v1/admin/${path}`;

  const put = useCallback((next: Saved<D>[]) => {
    now.current = next;
    setList(next);
  }, []);

  const problem = useCallback(
    (p: { detail: string; errors?: { message: string }[] | undefined }) =>
      fail(p.errors?.[0]?.message ?? p.detail),
    [fail],
  );

  const add = useCallback(
    async (data: Partial<D>) => {
      setBusy(true);
      const r = await adminFetch<{ record: Saved<D> }>(url, { method: 'POST', body: { data } });
      setBusy(false);
      if (!r.ok) {
        problem(r.problem);
        return null;
      }
      put([...now.current, r.data.record]);
      return r.data.record;
    },
    [url, put, problem],
  );

  const change = useCallback(
    (id: string, patch: Partial<D>) => {
      const before = now.current.find((r) => r.id === id);
      if (!before) return Promise.resolve(false);
      put(now.current.map((r) => (r.id === id ? { ...r, data: { ...r.data, ...patch } } : r)));
      const run = async () => {
        const cur = now.current.find((r) => r.id === id);
        if (!cur) return false;
        const r = await adminFetch<{ record: Saved<D> }>(`${url}/${id}`, {
          method: 'PUT',
          body: { expectedVersion: cur.version, data: cur.data },
        });
        if (r.ok) {
          // keep what was typed meanwhile; take the new version
          put(now.current.map((x) => (x.id === id ? { ...x, version: r.data.record.version } : x)));
          return true;
        }
        problem(r.problem);
        put(
          now.current.map((x) =>
            x.id === id ? { ...before, version: Math.max(before.version, x.version) } : x,
          ),
        );
        return false;
      };
      const next = (queue.current.get(id) ?? Promise.resolve()).then(run, run);
      queue.current.set(id, next);
      return next;
    },
    [url, put, problem],
  );

  const remove = useCallback(
    async (id: string) => {
      await queue.current.get(id);
      const r = await adminFetch(`${url}/${id}`, { method: 'DELETE' });
      if (!r.ok && r.problem.status !== 404) {
        problem(r.problem);
        return false;
      }
      put(now.current.filter((x) => x.id !== id));
      return true;
    },
    [url, put, problem],
  );

  return { list, busy, add, change, remove };
}

/** How the person's panel looks; saved half a second after the last change. */
export function usePrefs(initial: PersonalPrefs, page: string) {
  const [prefs, setPrefs] = useState(initial);
  const now = useRef(initial);
  const timer = useRef<number | undefined>(undefined);

  const save = useCallback((next: PersonalPrefs) => {
    now.current = next;
    setPrefs(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      // best effort: a look that isn't kept is not worth a message
      void adminFetch('/api/v1/admin/personal-prefs', {
        method: 'PUT',
        body: { prefs: now.current },
      });
    }, 500);
  }, []);

  const setPage = useCallback(
    (patch: Partial<PagePrefs>) => {
      const pages = now.current.pages ?? {};
      save({ ...now.current, pages: { ...pages, [page]: { ...pages[page], ...patch } } });
    },
    [save, page],
  );
  const set = useCallback(
    (patch: Partial<PersonalPrefs>) => save({ ...now.current, ...patch }),
    [save],
  );
  /** saves without waiting; true once it is kept */
  const setNow = useCallback(async (patch: Partial<PersonalPrefs>) => {
    window.clearTimeout(timer.current);
    now.current = { ...now.current, ...patch };
    setPrefs(now.current);
    const r = await adminFetch('/api/v1/admin/personal-prefs', {
      method: 'PUT',
      body: { prefs: now.current },
    });
    return r.ok;
  }, []);
  return { prefs, page: prefs.pages?.[page] ?? {}, setPage, set, setNow };
}
