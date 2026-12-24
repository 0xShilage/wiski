import 'server-only';
import type { ReactNode } from 'react';
import { adminPage } from '@/components/admin/admin-page';
import { AdminShell } from '@/components/admin/AdminShell';
import type { AdminSection } from '@/lib/admin/nav';
import { today } from '@/lib/panel/days';
import { DEFAULT_AREAS, type Area, type PersonalKind } from '@/lib/personal/schema';
import { personalKeyReady } from '@/server/personal/crypto';
import { readPersonal } from '@/server/personal/store';

/**
 * Every "Vida pessoal" page (2026-12-24): the gate, then only the signed-in person's records.
 * Without the key on the server the area says so instead of looking empty.
 */
export async function personalPage<K extends PersonalKind>(section: AdminSection, kinds: K[]) {
  const p = await adminPage(`/admin/${section}`);
  if ('gate' in p) return p;
  if (!personalKeyReady()) {
    return {
      gate: (
        <AdminShell active={section} {...p.shell}>
          <p className="wf-empty">
            Esta área guarda tudo cifrado, e a chave ainda não está no servidor. O próximo deploy
            cria a chave sozinho.
          </p>
        </AdminShell>
      ) as ReactNode,
    };
  }
  const { prefs: rows, ...records } = await readPersonal(p.ctx.user.id, [...kinds, 'prefs']);
  const prefs = rows.at(-1)?.data ?? {};
  const areas: Area[] = prefs.areas ?? DEFAULT_AREAS;
  return { ...p, records, prefs, areas, now: today() };
}
