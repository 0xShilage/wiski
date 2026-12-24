import 'server-only';
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { getEnv } from '../env';

/**
 * Encryption of the panel's personal records (2026-12-24): AES-256-GCM, a fresh IV per write, and
 * the owner, the kind and the row's id as associated data — a row copied to another person, kind
 * or id doesn't open. Layout: IV (12) · ciphertext · tag (16).
 */
export function personalKeyReady(): boolean {
  const env = getEnv();
  return !!env.PERSONAL_DATA_KEY || env.NODE_ENV !== 'production';
}

function key(): Buffer {
  const env = getEnv();
  if (env.PERSONAL_DATA_KEY) return Buffer.from(env.PERSONAL_DATA_KEY, 'base64url');
  if (env.NODE_ENV === 'production') throw new Error('PERSONAL_DATA_KEY is not set');
  return Buffer.from(hkdfSync('sha256', env.CSRF_SECRET, 'wiski', 'personal-dev-key', 32));
}

export type RowRef = { userId: string; kind: string; id: string };
const aad = (r: RowRef) => Buffer.from(`personal:v1:${r.userId}:${r.kind}:${r.id}`);

export function encryptRecord(value: unknown, row: RowRef): Uint8Array<ArrayBuffer> {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  c.setAAD(aad(row));
  const ct = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]);
  return new Uint8Array(Buffer.concat([iv, ct, c.getAuthTag()]));
}

/** Throws when the bytes were changed, belong to another row, or the key is another one. */
export function decryptRecord(data: Uint8Array, row: RowRef): unknown {
  const raw = Buffer.from(data);
  const d = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12), { authTagLength: 16 });
  d.setAAD(aad(row));
  d.setAuthTag(raw.subarray(raw.length - 16));
  return JSON.parse(
    Buffer.concat([d.update(raw.subarray(12, raw.length - 16)), d.final()]).toString('utf8'),
  );
}
