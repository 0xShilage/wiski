import 'server-only';
import { plainText } from '../text/sanitize';

/**
 * A small RSS reader (2026-12-24): titles, links, dates and the first lines, as plain text. It
 * never builds a document and never expands entities other than the usual ones, so a hostile feed
 * can only give us strings.
 */
const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
};
export function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (all, code: string) => {
    if (code[0] === '#') {
      const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return n > 31 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : ' ';
    }
    return NAMED[code.toLowerCase()] ?? all;
  });
}

/** What is between <tag> and </tag>, first one, CDATA opened. */
export function inside(xml: string, tag: string): string | null {
  const open = new RegExp(`<${tag}(?:\\s[^>]*)?>`, 'i').exec(xml);
  if (!open) return null;
  const start = open.index + open[0].length;
  const end = xml.toLowerCase().indexOf(`</${tag.toLowerCase()}>`, start);
  if (end < 0) return null;
  const raw = xml.slice(start, end).trim();
  const cdata = /^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(raw);
  return cdata ? cdata[1]! : decode(raw);
}
export function blocks(xml: string, tag: string, max: number): string[] {
  const out: string[] = [];
  const low = xml.toLowerCase();
  let at = 0;
  while (out.length < max) {
    const start = low.indexOf(`<${tag}`, at);
    if (start < 0) break;
    const end = low.indexOf(`</${tag}>`, start);
    if (end < 0) break;
    out.push(xml.slice(start, end));
    at = end + tag.length + 3;
  }
  return out;
}

/** HTML or text → plain words, at most `max` characters. */
export function words(html: string | null, max: number): string {
  if (!html) return '';
  const text = decode(
    html
      .slice(0, 20_000)
      .replace(/<(?:script|style)[\s\S]*?<\/(?:script|style)\b[^>]*>/gi, ' ')
      .replace(/<[^>]{0,2000}>/g, ' '),
  );
  const s = plainText(text).replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max >> 1)).trimEnd()}…`;
}

/** An https address without credentials, or null. */
export function webUrl(raw: string | null): string | null {
  try {
    const u = new URL((raw ?? '').trim());
    return u.protocol === 'https:' && !u.username && !u.password && u.href.length <= 500
      ? u.href
      : null;
  } catch {
    return null;
  }
}

export type RssItem = { title: string; url: string; at: Date; text: string };

export function readRss(xml: string, now = new Date(), max = 60): RssItem[] {
  return blocks(xml, 'item', max).flatMap((item) => {
    const title = words(inside(item, 'title'), 200);
    const url = webUrl(inside(item, 'link')) ?? webUrl(inside(item, 'guid'));
    const t = Date.parse(inside(item, 'pubDate') ?? inside(item, 'dc:date') ?? '');
    if (!title || !url) return [];
    // no date, or one in the future: it came now
    const at = Number.isFinite(t) && t <= now.getTime() ? new Date(t) : now;
    return [{ title, url, at, text: words(inside(item, 'description'), 300) }];
  });
}
