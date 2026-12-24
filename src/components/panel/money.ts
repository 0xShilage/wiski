/** Typing and showing money in the panel (2026-12-24). */
const whole = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});
const exact = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
/** "R$ 180" or "R$ 18,50": cents only when there are any. */
export const brl = (cents: number) =>
  (cents % 100 === 0 ? whole : exact).format(cents / 100).replace(/\u00a0/g, ' ');

/** "1.234,56", "1234.56", "18" → cents; null when it isn't an amount. */
export function toCents(text: string): number | null {
  const t = text.replace(/r\$|\s/gi, '');
  if (!/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$|^\d+(?:[.,]\d{1,2})?$/.test(t)) return null;
  const plain = /^\d{1,3}(?:\.\d{3})+/.test(t) ? t.replace(/\./g, '') : t;
  const cents = Math.round(Number(plain.replace(',', '.')) * 100);
  return Number.isSafeInteger(cents) && cents <= 1_000_000_000 ? cents : null;
}
export const fromCents = (cents: number) =>
  (cents / 100).toFixed(cents % 100 ? 2 : 0).replace('.', ',');
