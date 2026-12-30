import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { PostCalendar } from '@/components/social/PostCalendar';
import { socialPage } from '@/components/social/social-page';
import { DEFAULT_AREAS } from '@/lib/personal/schema';
import { calendarConnected } from '@/server/personal/google-calendar';
import { readPersonal } from '@/server/personal/store';
import { readNumbers } from '@/server/social/numbers';

export const metadata: Metadata = { title: 'Calendário de posts' };

/** /admin/calendario — every post, from the idea to the day it goes up (2026-12-24). */
export default async function CalendarioPage() {
  const p = await socialPage('calendario', ['post']);
  if ('gate' in p) return p.gate;
  const [{ items }, own] = await Promise.all([
    readNumbers(),
    readPersonal(p.ctx.user.id, ['event']),
  ]);
  return (
    <AdminShell active="calendario" {...p.shell}>
      <PostCalendar
        now={p.now}
        prefs={p.prefs}
        posts={p.records.post}
        items={items.filter((i) => i.postId)}
        events={own.event}
        areas={p.prefs.areas ?? DEFAULT_AREAS}
        google={await calendarConnected(p.ctx.user.id)}
      />
    </AdminShell>
  );
}
