import type { Metadata } from 'next';
import Link from 'next/link';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminPage } from '@/components/admin/admin-page';
import { AgendaBoard } from '@/components/admin/AgendaBoard';
import { ChatPanel } from '@/components/admin/ChatPanel';
import type { AgendaEntry, AgendaSession } from '@/lib/admin/types';
import type { DayOff } from '@/lib/live/days-off';
import { staffRole } from '@/lib/roles';
import { chatPanel } from '@/server/chat/say';
import { sessionsWithEntries } from '@/server/live/schedule';

export const metadata: Metadata = { title: 'Modo ao vivo' };

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);

/**
 * /admin/ao-vivo — everything for the stream on one screen (2026-12-19): the live that's on (or
 * the next one) with its "Agora assistindo" and "Concluído" buttons, the chat, and the Roleta,
 * Bingo and overlays a click away. The same components and API as Agenda and Chat.
 */
export default async function AoVivoPage() {
  const p = await adminPage('/admin/ao-vivo');
  if ('gate' in p) return p.gate;
  const [sessions, chat] = await Promise.all([
    sessionsWithEntries({
      from: hoursAgo(12),
      statuses: ['PLANNED', 'LIVE'],
      take: 6,
    }),
    chatPanel(),
  ]);
  const initial = JSON.parse(JSON.stringify({ sessions, queue: [], daysOff: [] })) as {
    sessions: AgendaSession[];
    queue: AgendaEntry[];
    daysOff: DayOff[];
  };
  const roleta = p.shell.counts.roleta;
  return (
    <AdminShell
      active="ao-vivo"
      title="Modo ao vivo"
      lead="A live de agora (ou a próxima), o chat e os atalhos da transmissão numa tela só."
      {...p.shell}
    >
      <div className="wf-onair">
        <div className="wf-onair__main">
          {/* one grid cell, so a notice from the board never takes a column of its own */}
          <div className="grid min-w-0 gap-4">
            <AgendaBoard initial={initial} role={staffRole(p.ctx.user.role)} liveOnly />
          </div>
          <section className="wf-ops-card" aria-labelledby="onair-more">
            <h2 id="onair-more">Atalhos da live</h2>
            <p className="wf-muted text-sm">
              {roleta
                ? `${roleta} ${roleta === 1 ? 'prêmio da Roleta espera' : 'prêmios da Roleta esperam'} entrega.`
                : 'Nenhum prêmio da Roleta esperando.'}
            </p>
            <div className="wf-ops-actions">
              <Link
                href="/admin/roleta"
                prefetch={false}
                className="wf-btn wf-btn--ghost wf-btn--sm"
              >
                Roleta
              </Link>
              <Link
                href="/admin/bingo"
                prefetch={false}
                className="wf-btn wf-btn--ghost wf-btn--sm"
              >
                Bingo
              </Link>
              <Link
                href="/admin/overlays"
                prefetch={false}
                className="wf-btn wf-btn--ghost wf-btn--sm"
              >
                Overlays (OBS)
              </Link>
              <Link
                href="/admin/agenda"
                prefetch={false}
                className="wf-btn wf-btn--ghost wf-btn--sm"
              >
                Agenda completa
              </Link>
            </div>
          </section>
        </div>
        <div className="wf-onair__chat">
          <ChatPanel initial={chat} />
        </div>
      </div>
    </AdminShell>
  );
}
