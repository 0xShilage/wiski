/** Which of the panel's posts went up as this one (2026-12-24). Pure and client-safe. */
import { diffDays } from '@/lib/panel/days';

/** Only words: no accents, hashtags, addresses, emoji or signs. */
export const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/https?:\/\/\S+|[#@][\p{L}\p{N}_.]+/gu, ' ')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const START = 60;
const ENOUGH = 12;

/** The published text begins like the post's caption, or with the whole name of the post. */
export function sameText(post: { title: string; caption: string }, text: string): boolean {
  const t = words(text);
  const caption = words(post.caption);
  const n = Math.min(START, t.length, caption.length);
  if (n >= ENOUGH && t.slice(0, n) === caption.slice(0, n)) return true;
  const title = words(post.title);
  return title.length >= ENOUGH && (t === title || t.startsWith(`${title} `));
}

/** The post this text is, if any: same words, and planned for two weeks around it at most. */
export function findPost<P extends { title: string; caption: string; day: string | null }>(
  posts: P[],
  text: string,
  day: string,
): P | null {
  const away = (p: P) => (p.day ? Math.abs(diffDays(p.day, day)) : 14);
  return (
    posts.filter((p) => away(p) <= 14 && sameText(p, text)).sort((a, b) => away(a) - away(b))[0] ??
    null
  );
}
