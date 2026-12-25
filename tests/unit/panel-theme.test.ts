/** The panel's light theme (2026-12-25, docs/phase-6 §94): its cookie, its reach, its contrast. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isLight, PANEL_THEME_BAR, themeCookie } from '@/lib/panel/theme';

const css = readFileSync('src/styles/panel-theme.css', 'utf8');
const LIGHT = ":root:not([data-season-preview]):has(> body > main[data-tema='claro']) {";
const light = css.slice(css.indexOf(LIGHT));
const token = (name: string) => new RegExp(`${name}: (#[0-9a-f]{3,6});`).exec(light)?.[1] ?? '';

const channel = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
function luminance(hex: string) {
  const full = hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex;
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(full.slice(i, i + 2), 16) / 255));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe("the panel's theme", () => {
  it('is dark unless the cookie says light', () => {
    expect(isLight('claro')).toBe(true);
    for (const v of [undefined, '', 'escuro', 'CLARO', '<script>']) expect(isLight(v)).toBe(false);
  });

  it('keeps light for a year, forgets it for dark, and says nothing about the person', () => {
    expect(themeCookie(true)).toBe(
      '__Host-wf_painel=claro; Path=/; Max-Age=31536000; Secure; SameSite=Lax',
    );
    expect(themeCookie(false)).toBe('__Host-wf_painel=; Path=/; Max-Age=0; Secure; SameSite=Lax');
  });

  it("reaches only a page whose <main> is the panel's", () => {
    expect(css).toContain(LIGHT);
    expect(css.match(/data-tema='claro'/g)).toHaveLength(1);
  });

  it('every word reads on every surface (4.5:1)', () => {
    const words = ['--strong', '--soft', '--color-lilac', '--fg-78', '--fg-70', '--color-lavender'];
    const states = ['--color-success', '--color-warning', '--color-danger'];
    for (const ink of [...words, ...states])
      for (const on of ['--color-ink', '--color-surface-1', '--color-surface-2', '--bar'])
        expect(contrast(token(ink), token(on)), `${ink} on ${on}`).toBeGreaterThanOrEqual(4.5);
    expect(token('--bar')).toBe(PANEL_THEME_BAR.claro);
  });
});
