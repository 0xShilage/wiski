import type { Metadata } from 'next';
import Link from 'next/link';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminPage } from '@/components/admin/admin-page';
import { KIND_UI } from '@/components/admin/types';
import { IconCheck, IconPlus } from '@/components/ui/icons';
import { formatBRL } from '@/lib/catalog/pricing';
import { todayOverview, type TodayOverview } from '@/server/admin/today';

export const metadata: Metadata = { title: 'Hoje' };

type Todo = {
  key: string;
  n: number;
  title: string;
  detail: string;
  where: string;
  href: string;
  action: string;
  urgent?: boolean;
};

const tz = 'America/Sao_Paulo';
const dayFmt = new Intl.DateTimeFormat('pt-BR', {
  timeZone: tz,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const timeFmt = new Intl.DateTimeFormat('pt-BR', {
  timeZone: tz,
  hour: '2-digit',
  minute: '2-digit',
});
const hm = (min: number) =>
  min >= 60
    ? `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`
    : `${min} min`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function todos(o: TodayOverview): Todo[] {
  const c = o.counts;
  const out: Todo[] = [];
  if (c.attention) {
    out.push({
      key: 'pedidos',
      n: c.attention,
      title: c.attention === 1 ? 'Pedido precisa de atenção' : 'Pedidos precisam de atenção',
      detail: 'Pagamento fora do prazo ou valor diferente: aceite ou devolva.',
      where: 'Pedidos',
      href: '/admin/pedidos',
      action: 'Resolver',
      urgent: true,
    });
  }
  for (const k of o.campaigns) {
    out.push({
      key: `camp:${k.itemId}`,
      n: 1,
      title: k.paused
        ? `Campanha pausada: ${k.title}`
        : k.daysLeft === 0
          ? `Campanha pausa hoje: ${k.title}`
          : `Campanha pausa em ${plural(k.daysLeft ?? 0, 'dia', 'dias')}: ${k.title}`,
      detail: `${formatBRL(k.raisedCents)} de ${formatBRL(k.goalCents)}. Prorrogue ou baixe a meta.`,
      where: 'Catálogo',
      href: `/admin/catalogo?${new URLSearchParams({ tipo: KIND_UI[k.kind].tipo, item: k.itemId })}`,
      action: 'Prorrogar',
      urgent: true,
    });
  }
  if (c.waiting) {
    out.push({
      key: 'moderacao',
      n: c.waiting,
      title: c.waiting === 1 ? 'Avaliação esperando moderação' : 'Avaliações esperando moderação',
      detail: 'Escondidas automaticamente ou com denúncias abertas.',
      where: 'Moderação',
      href: '/admin/moderacao',
      action: 'Moderar',
    });
  }
  if (c.suggestions) {
    out.push({
      key: 'sugestoes',
      n: c.suggestions,
      title: c.suggestions === 1 ? 'Sugestão nova de título' : 'Sugestões novas de títulos',
      detail: 'Aprove, recuse ou junte com uma parecida.',
      where: 'Sugestões',
      href: '/admin/sugestoes',
      action: 'Ver',
    });
  }
  if (c.roleta) {
    out.push({
      key: 'roleta',
      n: c.roleta,
      title: c.roleta === 1 ? 'Prêmio da Roleta esperando' : 'Prêmios da Roleta esperando',
      detail: 'Marque como entregue quando cumprir.',
      where: 'Roleta',
      href: '/admin/roleta',
      action: 'Abrir',
    });
  }
  if (c.unread) {
    out.push({
      key: 'contato',
      n: c.unread,
      title: c.unread === 1 ? 'Mensagem de contato não lida' : 'Mensagens de contato não lidas',
      detail: 'Pelo formulário de contato do site.',
      where: 'Contato',
      href: '/admin/contato',
      action: 'Ler',
    });
  }
  return out;
}

/** /admin/hoje — the panel's first page (2026-12-19): what waits, the live, the Fila. */
export default async function HojePage() {
  const p = await adminPage('/admin/hoje');
  if ('gate' in p) return p.gate;
  const o = await todayOverview(p.shell.counts);
  const list = todos(o);
  const total = list.reduce((s, t) => s + t.n, 0);
  const s = o.session;
  const pct =
    s && s.capacityMinutes
      ? Math.min(100, Math.round((s.bookedMinutes / s.capacityMinutes) * 100))
      : 0;

  return (
    <AdminShell active="hoje" title="Hoje" {...p.shell}>
      <div className="wf-today__actions">
        <Link href="/admin/catalogo" prefetch={false} className="wf-btn wf-btn--ghost wf-btn--sm">
          <IconPlus className="wf-ico" />
          Novo título
        </Link>
        <Link href="/admin/pedidos" prefetch={false} className="wf-btn wf-btn--ghost wf-btn--sm">
          <IconCheck className="wf-ico" />
          Registrar Já pago
        </Link>
      </div>

      <div className="wf-today">
        <section className="wf-today__todo" aria-labelledby="today-todo">
          <div className="wf-today__head">
            <h2 id="today-todo">Precisa de você</h2>
            {total ? (
              <span className="wf-muted text-sm">{plural(total, 'item', 'itens')}</span>
            ) : null}
          </div>
          {list.length ? (
            <ul className="wf-today__list">
              {list.map((t) => (
                <li
                  key={t.key}
                  className={t.urgent ? 'wf-today__item is-urgent' : 'wf-today__item'}
                >
                  <span className="wf-today__n" aria-hidden="true">
                    {t.n}
                  </span>
                  <span className="wf-today__text">
                    <b>{t.title}</b>
                    <span>{t.detail}</span>
                  </span>
                  <span className="wf-today__where">{t.where}</span>
                  <Link
                    href={t.href}
                    prefetch={false}
                    className={
                      t.urgent
                        ? 'wf-btn wf-btn--neon wf-btn--sm'
                        : 'wf-btn wf-btn--ghost wf-btn--sm'
                    }
                  >
                    {t.action}
                    <span className="sr-only">: {t.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="wf-today__empty">Nada esperando por você.</p>
          )}
        </section>

        <aside className="wf-today__side">
          <section className="wf-today__card wf-today__card--live" aria-labelledby="today-live">
            <h2 id="today-live">{s?.status === 'LIVE' ? 'Ao vivo agora' : 'Próxima live'}</h2>
            {s ? (
              <>
                <p className="wf-muted text-sm">
                  {dayFmt.format(new Date(s.startsAt))}, às {timeFmt.format(new Date(s.startsAt))}
                </p>
                <div className="wf-today__meter">
                  <span>
                    {hm(s.bookedMinutes)} de {hm(s.capacityMinutes)} reservadas
                  </span>
                  <span>{pct}%</span>
                </div>
                <progress
                  className="wf-progress"
                  max={100}
                  value={pct}
                  aria-label="Tempo reservado"
                />
                {s.entries.length ? (
                  <ol className="wf-today__entries">
                    {s.entries.slice(0, 6).map((e) => (
                      <li key={e.key}>
                        <span>
                          {e.title}
                          {e.playing ? <small className="wf-today__now"> agora</small> : null}
                        </span>
                        <span className="wf-muted">{hm(e.minutes)}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="wf-muted text-sm">Nada agendado nela ainda.</p>
                )}
              </>
            ) : (
              <p className="wf-muted text-sm">Nenhuma live marcada.</p>
            )}
            <div className="wf-today__buttons">
              <Link
                href="/admin/agenda"
                prefetch={false}
                className="wf-btn wf-btn--neon wf-btn--sm"
              >
                Abrir a agenda
              </Link>
              <Link
                href="/admin/ao-vivo"
                prefetch={false}
                className="wf-btn wf-btn--ghost wf-btn--sm"
              >
                Modo ao vivo
              </Link>
            </div>
          </section>

          <section className="wf-today__card" aria-labelledby="today-fila">
            <h2 id="today-fila">Fila</h2>
            <p className="wf-muted text-sm">
              {o.waiting.count
                ? `${plural(o.waiting.count, 'título espera', 'títulos esperam')} na Fila${
                    o.waiting.oldestDays !== null
                      ? o.waiting.oldestDays === 0
                        ? '; o mais antigo entrou hoje.'
                        : `; o mais antigo entrou há ${plural(o.waiting.oldestDays, 'dia', 'dias')}.`
                      : '.'
                  }`
                : 'A Fila está vazia.'}
            </p>
            <Link href="/admin/agenda" prefetch={false} className="wf-linkbtn">
              Agendar pela Fila
            </Link>
          </section>
        </aside>
      </div>
    </AdminShell>
  );
}
