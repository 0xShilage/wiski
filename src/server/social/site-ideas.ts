import 'server-only';
import { brl } from '@/components/panel/money';
import { addDays, nearDay, today } from '@/lib/panel/days';
import { listCampaigns } from '../admin/campaigns';
import { db } from '../db';
import { queue, sessionsWithEntries } from '../live/schedule';

export type SiteIdea = { id: string; title: string; why: string; hook: string };

/** Ideas the site itself gives (2026-12-24): the next live, the Fila, a campaign, a release. */
export async function siteIdeas(now = new Date()): Promise<SiteIdea[]> {
  const day = today(now);
  const [sessions, fila, campaigns, releases, done] = await Promise.all([
    sessionsWithEntries({ from: now, statuses: ['PLANNED'], take: 3 }),
    queue(),
    listCampaigns(now),
    db().seasonRelease.findMany({
      where: {
        yearOnly: false,
        releaseDate: {
          gte: new Date(`${day}T00:00:00Z`),
          lte: new Date(`${addDays(day, 21)}T00:00:00Z`),
        },
      },
      orderBy: { releaseDate: 'asc' },
      take: 2,
    }),
    sessionsWithEntries({
      from: new Date(now.getTime() - 14 * 86_400_000),
      to: now,
      statuses: ['DONE'],
      take: 10,
    }),
  ]);
  const out: SiteIdea[] = [];
  const next = sessions.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0];
  const first = next?.entries.map((e) => e.item?.title ?? e.segment?.label).find(Boolean);
  if (next && first) {
    out.push({
      id: `live:${next.id}`,
      title: `${first} é na próxima live`,
      why: `Vídeo curto. A live é ${nearDay(today(next.startsAt), day)}.`,
      hook: `Três coisas para saber antes de ver ${first}`,
    });
  }
  const last = done.sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime())[0];
  const seen = last?.entries.map((e) => e.item?.title).find(Boolean);
  if (last && seen) {
    out.push({
      id: `visto:${last.id}`,
      title: `O que a live achou de ${seen}`,
      why: 'Corte da live. A reação ao final costuma render comentários.',
      hook: `Ninguém esperava esse final em ${seen}`,
    });
  }
  const top = fila.map((e) => e.item?.title).find(Boolean);
  if (top) {
    out.push({
      id: `fila:${top}`,
      title: `${top} é o próximo da Fila`,
      why: 'Carrossel. Mostra que quem pede, assiste.',
      hook: `Vocês escolheram ${top}`,
    });
  }
  const near = campaigns
    .filter((c) => c.state === 'OPEN' && c.raisedCents > 0 && c.goalCents > c.raisedCents)
    .sort((a, b) => a.goalCents - a.raisedCents - (b.goalCents - b.raisedCents))[0];
  if (near) {
    out.push({
      id: `vaquinha:${near.itemId}`,
      title: `Falta pouco para ${near.title}`,
      why: `Story. Faltam ${brl(near.goalCents - near.raisedCents)} para passar na live.`,
      hook: `${near.title} está quase entrando na live`,
    });
  }
  for (const r of releases) {
    out.push({
      id: `estreia:${r.id}`,
      title: `${r.title}: o que lembrar antes da ${r.seasonLabel.toLowerCase()}`,
      why: `Carrossel. Estreia ${nearDay(r.releaseDate.toISOString().slice(0, 10), day)}.`,
      hook: `Antes de ver ${r.title}, lembre disso`,
    });
  }
  return out.slice(0, 6);
}
