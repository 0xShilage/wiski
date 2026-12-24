/** Draws a carousel slide as a 1080 × 1350 PNG, in the browser (2026-12-24). */
export const SLIDE_W = 1080;
export const SLIDE_H = 1350;

export type Slide = { title: string; text: string };

/** Words into lines no wider than `max`; a word alone may pass it. */
export function wrap(text: string, max: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const part of text.split('\n')) {
    let line = '';
    for (const word of part.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next) > max) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

export async function drawSlide(
  slide: Slide,
  look: { background: string; display: string; sans: string; n: number; of: number },
): Promise<Blob | null> {
  await Promise.all([
    document.fonts.load(`110px ${look.display}`),
    document.fonts.load(`500 46px ${look.sans}`),
  ]).catch(() => undefined);
  const c = document.createElement('canvas');
  c.width = SLIDE_W;
  c.height = SLIDE_H;
  const x = c.getContext('2d');
  if (!x) return null;
  const pad = 96;
  const width = SLIDE_W - pad * 2;
  x.fillStyle = look.background;
  x.fillRect(0, 0, SLIDE_W, SLIDE_H);
  x.fillStyle = '#1b1225';
  x.textBaseline = 'alphabetic';
  // the biggest title that fits in six lines
  let size = 150;
  let title: string[] = [];
  for (; size >= 64; size -= 6) {
    x.font = `${size}px ${look.display}`;
    title = wrap(slide.title, width, (s) => x.measureText(s).width);
    if (title.length <= 6 && title.every((l) => x.measureText(l).width <= width)) break;
  }
  let y = pad + size;
  for (const l of title) {
    x.fillText(l, pad, y);
    y += size * 1.06;
  }
  x.font = `500 46px ${look.sans}`;
  const text = wrap(slide.text, width, (s) => x.measureText(s).width);
  y = Math.max(y + 24, SLIDE_H - pad - 90 - text.length * 64);
  for (const l of text) {
    x.fillText(l, pad, y);
    y += 64;
  }
  x.font = `500 32px ${look.sans}`;
  x.fillText('Wiski', pad, SLIDE_H - pad + 20);
  x.textAlign = 'right';
  x.fillText(`${look.n} de ${look.of}`, SLIDE_W - pad, SLIDE_H - pad + 20);
  return new Promise((done) => c.toBlob(done, 'image/png'));
}
