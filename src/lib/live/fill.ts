/** "Encher com a Fila" (2026-12-24): what fits in a live, in the queue's order. Pure. */
export function fits<T extends { runtimeMinutes: number }>(
  queue: T[],
  freeMinutes: number,
  whole: (e: T) => boolean,
): { take: T[]; left: number } {
  const take: T[] = [];
  let left = freeMinutes;
  for (const e of queue) {
    // series and franchises enter a part at a time: someone chooses which
    if (!whole(e) || e.runtimeMinutes > left) continue;
    take.push(e);
    left -= e.runtimeMinutes;
  }
  return { take, left };
}
