'use client';
import { useEffect, useState } from 'react';
import { startsIn } from '@/lib/live/next-live';

/** "A live começa em 3 h 12 min.": starts from the server's clock (no mismatch), then ticks. */
export function StartsIn({ at, now }: { at: string; now: number }) {
  const [clock, setClock] = useState(now);
  useEffect(() => {
    const tick = () => setClock(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 20_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  return <p className="wf-next__in">{startsIn(new Date(at), new Date(clock))}</p>;
}
