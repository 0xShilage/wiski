import 'server-only';
import { adminPage } from '@/components/admin/admin-page';
import type { AdminSection } from '@/lib/admin/nav';
import { today } from '@/lib/panel/days';
import type { PersonalPrefs } from '@/lib/personal/schema';
import type { SocialKind } from '@/lib/social/schema';
import { personalKeyReady } from '@/server/personal/crypto';
import { readPrefs } from '@/server/personal/store';
import { readSocial } from '@/server/social/store';

/** Every "Redes sociais" page (2026-12-24): the gate, the team's records, and your own colors. */
export async function socialPage<K extends SocialKind>(section: AdminSection, kinds: K[]) {
  const p = await adminPage(`/admin/${section}`);
  if ('gate' in p) return p;
  const [records, prefs] = await Promise.all([
    readSocial(kinds),
    personalKeyReady() ? readPrefs(p.ctx.user.id) : ({} as PersonalPrefs),
  ]);
  return { ...p, records, prefs, now: today() };
}
