import 'server-only';

/**
 * Calls to the four networks (2026-12-24). Only the fixed hosts written in this folder; a timeout,
 * no redirects, a size limit. An address can carry a token (Instagram's do), so no error made here
 * ever repeats an address, a header or an answer's own text.
 */
const TIMEOUT_MS = 10_000;
const MAX_BYTES = 3_000_000;

export type FailureCode =
  /** the permission ended or was taken back: only a person can fix it */
  | 'renovar'
  /** the account or the app lacks a permission */
  | 'permissao'
  /** too many calls for now */
  | 'limite'
  | 'falha';

export class NetworkError extends Error {
  constructor(
    readonly code: FailureCode,
    /** a status or the network's own short error code */
    readonly detail: string,
  ) {
    super(`${code}: ${detail}`.slice(0, 200));
  }
}

export type Answer = { status: number; body: unknown };

export async function ask(
  host: string,
  path: string,
  init: {
    query?: Record<string, string>;
    form?: Record<string, string>;
    json?: unknown;
    headers?: Record<string, string>;
  } = {},
): Promise<Answer> {
  const url = new URL(path, `https://${host}`);
  if (url.host !== host) throw new NetworkError('falha', 'address');
  if (init.query) url.search = new URLSearchParams(init.query).toString();
  let status = 0;
  try {
    const res = await fetch(url, {
      method: init.form || init.json !== undefined ? 'POST' : 'GET',
      headers: {
        accept: 'application/json',
        ...(init.form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
        ...(init.json !== undefined ? { 'content-type': 'application/json' } : {}),
        ...init.headers,
      },
      ...(init.form ? { body: new URLSearchParams(init.form) } : {}),
      ...(init.json !== undefined ? { body: JSON.stringify(init.json) } : {}),
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = res.status;
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (res.body) {
      for await (const c of res.body as unknown as AsyncIterable<Uint8Array>) {
        size += c.length;
        if (size > MAX_BYTES) throw new Error('too big');
        chunks.push(c);
      }
    }
    const text = Buffer.concat(chunks).toString('utf8');
    return { status, body: text ? JSON.parse(text) : null };
  } catch {
    // an error page that isn't JSON still tells its status
    if (status >= 400) return { status, body: null };
    throw new NetworkError('falha', status ? 'unreadable answer' : 'no answer');
  }
}

/** The usual meaning of a refused call, when the network's own code says nothing more. */
export function refused(status: number, detail = ''): NetworkError {
  const code: FailureCode =
    status === 401 ? 'renovar' : status === 403 ? 'permissao' : status === 429 ? 'limite' : 'falha';
  return new NetworkError(code, `${status}${detail ? ` ${detail.slice(0, 80)}` : ''}`);
}

/** A field of an answer nobody promised the shape of. */
export function dig(value: unknown, ...path: (string | number)[]): unknown {
  let v = value;
  for (const k of path) {
    if (typeof v !== 'object' || v === null) return undefined;
    v = (v as Record<string | number, unknown>)[k];
  }
  return v;
}

/** An error code safe to keep: letters, digits and a few signs only. */
export const slug = (v: unknown) =>
  typeof v === 'string' || typeof v === 'number'
    ? String(v)
        .replace(/[^\w.-]/g, '')
        .slice(0, 60)
    : '';
