'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '@/lib/passkey-client';
import type { CalendarAnswer } from '@/lib/personal/google';

const OFF: CalendarAnswer = { connected: false, calendars: [], events: [] };

/**
 * The person's Google events between two days, read again when the days change (2026-12-30). Used
 * by the personal Agenda and by the posts' calendar. `paused` reads nothing.
 */
export function useGoogle({
  connected: initially,
  from,
  to,
  paused = false,
  fail,
}: {
  connected: boolean;
  from: string;
  to: string;
  paused?: boolean;
  fail: (text: string) => void;
}) {
  const [cal, setCal] = useState<CalendarAnswer>({ ...OFF, connected: initially });
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const reading = cal.connected && !paused;
  useEffect(() => {
    if (!reading) return;
    let gone = false;
    const t = window.setTimeout(() => {
      setLoading(true);
      void adminFetch<CalendarAnswer>(
        `/api/v1/admin/personal-calendar?${new URLSearchParams({ from, to })}`,
      ).then((r) => {
        if (gone) return;
        setLoading(false);
        if (r.ok) return setCal(r.data);
        if (r.problem.code === 'CALENDAR_OFF') setCal(OFF);
        fail(r.problem.detail);
      });
    }, 0);
    return () => {
      gone = true;
      window.clearTimeout(t);
    };
  }, [reading, from, to, tick, fail]);
  return {
    ...cal,
    loading,
    reload: useCallback(() => setTick((n) => n + 1), []),
    off: useCallback(() => setCal(OFF), []),
  };
}
