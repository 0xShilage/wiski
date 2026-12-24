import 'server-only';
import { getEnv } from '../env';

/**
 * Reading public lists from outside (2026-12-24). Only addresses written in this folder and in
 * lib/feeds/sources.ts are called; a redirect is followed once or twice, to the same site only.
 */
const TIMEOUT_MS = 12_000;

/** "www.g1.globo.com" and "g1.globo.com" are the same site; so are two hosts of one domain. */
const site = (host: string) =>
  host
    .split('.')
    .slice(host.endsWith('.br') || host.endsWith('.uk') ? -3 : -2)
    .join('.');

export async function openUrl(address: string, timeoutMs = TIMEOUT_MS): Promise<Response> {
  let url = new URL(address);
  const signal = AbortSignal.timeout(timeoutMs);
  for (let hop = 0; hop < 3; hop++) {
    const res = await fetch(url, {
      headers: {
        'user-agent': `Wiski/1.0 (${getEnv().APP_ORIGIN}; painel)`,
        accept: 'application/rss+xml, application/xml, application/json, text/plain, */*;q=0.5',
      },
      redirect: 'manual',
      signal,
    });
    if (res.status < 300 || res.status >= 400) {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res;
    }
    const next = new URL(res.headers.get('location') ?? '', url);
    await res.body?.cancel();
    if (next.protocol !== 'https:' || site(next.hostname) !== site(url.hostname)) {
      throw new Error('redirect to another site');
    }
    url = next;
  }
  throw new Error('too many redirects');
}

/** The body as text, refused past `max` bytes. */
export async function readText(address: string, max = 4_000_000): Promise<string> {
  const res = await openUrl(address);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const c of res.body as unknown as AsyncIterable<Uint8Array>) {
    size += c.length;
    if (size > max) throw new Error('answer too big');
    chunks.push(c);
  }
  const bytes = Buffer.concat(chunks);
  // some Brazilian feeds still come in Latin-1
  const latin = /encoding=["'](?:iso-8859-1|windows-1252)["']/i.test(
    bytes.subarray(0, 200).toString('latin1'),
  );
  return new TextDecoder(latin ? 'windows-1252' : 'utf-8').decode(bytes);
}

/** Lines of a big file as they arrive; `line` returns false to stop reading. */
export async function eachLine(
  address: string,
  line: (text: string) => boolean,
  max: number,
): Promise<void> {
  const res = await openUrl(address, 60_000);
  const decoder = new TextDecoder();
  let rest = '';
  let size = 0;
  for await (const c of res.body as unknown as AsyncIterable<Uint8Array>) {
    size += c.length;
    if (size > max) throw new Error('answer too big');
    rest += decoder.decode(c, { stream: true });
    const lines = rest.split('\n');
    rest = lines.pop()!;
    // leaving the loop cancels the download
    for (const l of lines) if (!line(l.replace(/\r$/, ''))) return;
  }
  if (rest) line(rest.replace(/\r$/, ''));
}
