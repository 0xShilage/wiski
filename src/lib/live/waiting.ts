/**
 * Programação (2026-12-22): the Fila part lists only what no live on the page still has to show,
 * so a title is never there twice — and one booked on a live that isn't listed (an old one nobody
 * started) doesn't disappear. Pure.
 */
type Shown = { kind: string; slug: string | null; done: boolean };

export function stillWaiting<T extends { kind: string; slug: string }>(
  queue: readonly T[],
  days: readonly { sessions: readonly { past: boolean; titles: readonly Shown[] }[] }[],
): T[] {
  const booked = new Set(
    days.flatMap((d) =>
      d.sessions
        .filter((s) => !s.past)
        .flatMap((s) =>
          s.titles.filter((t) => t.slug && !t.done).map((t) => `${t.kind}/${t.slug}`),
        ),
    ),
  );
  return queue.filter((q) => !booked.has(`${q.kind}/${q.slug}`));
}
