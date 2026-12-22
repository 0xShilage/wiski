/**
 * The amounts offered as buttons on the payment panel (2026-12-22): R$ 5 and R$ 10, then the one
 * that closes the goal when it is within reach (up to R$ 50), else R$ 20. "Outro" covers the rest.
 */
export function quickAmounts(remainingCents: number, minCents: number): number[] {
  const most = Math.floor(remainingCents / 100) * 100;
  if (most < minCents) return [];
  const small = [500, 1000].filter((v) => v >= minCents && v < most);
  if (most <= 5000) return [...small, most];
  return [...small, 2000].filter((v) => v >= minCents);
}

/** What is selected when the panel opens: R$ 10, or the closest offer below it. */
export function firstAmount(quick: number[]): number {
  return quick.filter((v) => v <= 1000).at(-1) ?? quick[0] ?? 0;
}
