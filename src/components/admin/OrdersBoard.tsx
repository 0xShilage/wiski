'use client';
import Link from 'next/link';
import { useState } from 'react';
import { formatBRL } from '@/lib/catalog/pricing';
import { KIND_PATH } from '@/lib/catalog/kinds';
import { today } from '@/lib/panel/days';
import { adminFetch } from '@/lib/passkey-client';
import { fmtDateTime, ORDER_STATUS_PT, type AdminOrderView } from '@/lib/admin/types';
import { ManualPaymentForm } from './ManualPaymentForm';
import { hasStreamerPowers, type StaffRole } from '@/lib/roles';

type Page = {
  orders: AdminOrderView[];
  next: string | null;
  counts: { attention: number; queue: number };
};
type Filter = 'attention' | 'texts' | 'paid' | 'all';

const FILTERS: { id: Filter; label: string; qs: string }[] = [
  { id: 'attention', label: 'Precisam de atenção', qs: 'status=NEEDS_ATTENTION' },
  { id: 'texts', label: 'Nomes e mensagens', qs: 'texts=1' },
  { id: 'paid', label: 'Pagos (na fila)', qs: 'status=PAID' },
  { id: 'all', label: 'Todos', qs: '' },
];

const thisMonth = () => today().slice(0, 7);

const REASON_PT = {
  DUPLICATE_PAYMENT: 'Pagamento em dobro',
  PROCESSING_ERROR: 'Erro de processamento',
  LEGAL_REQUIREMENT: 'Exigência legal',
} as const;

function pill(status: string) {
  const cls =
    status === 'NEEDS_ATTENTION'
      ? 'wf-pill wf-pill--bad'
      : status === 'PAID' || status === 'SCHEDULED' || status === 'COMPLETED'
        ? 'wf-pill wf-pill--ok'
        : 'wf-pill';
  return <span className={cls}>{ORDER_STATUS_PT[status] ?? status}</span>;
}

/**
 * Pedidos (Phase 4): who paid for what, the names and messages that are on screen (both go live
 * with the order since 2026-11-04 — here they can be hidden and shown again), and — for the
 * streamer — accepting an order that needs attention or the exception refund.
 */
export function OrdersBoard({
  initial,
  role,
  manualOpen = false,
}: {
  initial: Page;
  role: StaffRole;
  /** ?novo=1 (2026-12-24, "Criar › Já pago"): the form starts open */
  manualOpen?: boolean;
}) {
  const [filter, setFilter] = useState<Filter>(initial.counts.attention ? 'attention' : 'all');
  const [page, setPage] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [q, setQ] = useState('');
  const [month, setMonth] = useState(thisMonth);

  async function load(f: Filter, before?: string, text = q) {
    const qs = FILTERS.find((x) => x.id === f)!.qs;
    const find = text.trim().length > 1 ? `q=${encodeURIComponent(text.trim())}` : '';
    const params = [qs, find, before ? `before=${encodeURIComponent(before)}` : '']
      .filter(Boolean)
      .join('&');
    const r = await adminFetch<Page>(`/api/v1/admin/orders${params ? `?${params}` : ''}`);
    if (r.ok) setPage(before ? { ...r.data, orders: [...page.orders, ...r.data.orders] } : r.data);
  }

  async function act(label: string, path: string, body: unknown, headers?: Record<string, string>) {
    setBusy(true);
    setToast(null);
    const r = await adminFetch(path, { method: 'POST', body, ...(headers ? { headers } : {}) });
    setBusy(false);
    setToast(r.ok ? { ok: true, text: `${label}: feito.` } : { ok: false, text: r.problem.detail });
    await load(filter);
  }

  function refund(o: AdminOrderView) {
    const reason = window.prompt(
      'Motivo do reembolso: 1 = pagamento em dobro, 2 = erro de processamento, 3 = exigência legal',
      '1',
    );
    const map = {
      '1': 'DUPLICATE_PAYMENT',
      '2': 'PROCESSING_ERROR',
      '3': 'LEGAL_REQUIREMENT',
    } as const;
    const r = reason ? map[reason.trim() as keyof typeof map] : undefined;
    if (!r) return;
    if (
      !window.confirm(
        `Reembolsar ${formatBRL(o.totalCents)} do pedido ${o.code} (${REASON_PT[r]})? Não dá para desfazer.`,
      )
    )
      return;
    void act(
      'Reembolso pedido',
      `/api/v1/admin/orders/${o.id}/refund`,
      { expectedVersion: o.version, reason: r },
      {
        'idempotency-key': crypto.randomUUID(),
      },
    );
  }

  return (
    <>
      {toast ? (
        <p role="status" className={toast.ok ? 'wf-toast wf-toast--ok' : 'wf-toast wf-toast--err'}>
          {toast.text}
        </p>
      ) : null}
      <>
        <ManualPaymentForm
          startOpen={manualOpen}
          onDone={(text, ok) => {
            setToast({ ok, text });
            void load(filter);
          }}
        />
      </>
      <div className="wf-seg" role="group" aria-label="Filtrar pedidos">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={filter === f.id ? 'is-on' : ''}
            aria-pressed={filter === f.id}
            onClick={() => {
              setFilter(f.id);
              void load(f.id);
            }}
          >
            {f.label}
            {f.id === 'attention' && page.counts.attention ? ` (${page.counts.attention})` : ''}
          </button>
        ))}
      </div>
      <div className="wf-bar">
        <form
          className="wf-quick"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            void load(filter);
          }}
        >
          <input
            type="search"
            className="wf-input"
            aria-label="Buscar pedido"
            placeholder="Código, pessoa ou título"
            autoComplete="off"
            maxLength={60}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              if (!e.target.value) void load(filter, undefined, '');
            }}
          />
          <button type="submit" className="wf-btn wf-btn--sm wf-btn--ghost">
            Buscar
          </button>
        </form>
        <div className="wf-bar__end">
          <label className="wf-inline">
            Planilha de
            <input
              className="wf-input"
              type="month"
              value={month}
              max={thisMonth()}
              onChange={(e) => setMonth(e.target.value)}
            />
          </label>
          {/^20\d\d-(?:0[1-9]|1[0-2])$/.test(month) ? (
            <a
              className="wf-btn wf-btn--sm wf-btn--ghost"
              href={`/api/v1/admin/orders/export?month=${encodeURIComponent(month)}`}
              download
            >
              Baixar
            </a>
          ) : null}
        </div>
      </div>

      {page.orders.length ? (
        <ul className="wf-ops-list">
          {page.orders.map((o) => (
            <li key={o.id} className="wf-ops-card">
              <div className="wf-ops-row__main">
                <span className="wf-ops-row__title">
                  <Link href={`/${KIND_PATH[o.item.kind]}/${o.item.slug}`} target="_blank">
                    {o.item.title}
                  </Link>{' '}
                  · {formatBRL(o.totalCents)}
                </span>
                <span className="wf-muted text-xs">
                  {o.code} · {o.kind === 'MOVIE' ? 'Patrocínio' : 'Contribuição'} · {o.buyer}
                  {o.email ? ` · ${o.email}` : ''} · {fmtDateTime(o.createdAt)}
                  {o.session ? ` · sessão ${fmtDateTime(o.session.startsAt)}` : ''}
                  {o.tier ? ` · ${o.tier === 'topo' ? 'Topo da fila' : 'Prioridade'}` : ''}
                </span>
              </div>
              <div className="wf-ops-actions">
                {pill(o.status)}
                {o.manual ? <span className="wf-pill">Já pago</span> : null}
                {o.payment ? (
                  <span className="wf-pill">Pix: {o.payment.status.toLowerCase()}</span>
                ) : null}
                {o.payment?.detail?.startsWith('verification_failed') ? (
                  <span className="wf-pill wf-pill--bad">Pagamento não conferiu</span>
                ) : null}
              </div>

              {o.guestDisplayName ? (
                <div className="wf-ops-row">
                  <span>
                    Nome público: <strong>{o.guestDisplayName}</strong> (
                    {o.displayNameStatus === 'APPROVED' ? 'aparecendo' : 'oculto'})
                  </span>
                  <span className="wf-ops-actions">
                    {o.displayNameStatus !== 'APPROVED' ? (
                      <button
                        type="button"
                        className="wf-btn wf-btn--sm wf-btn--neon"
                        disabled={busy}
                        onClick={() =>
                          void act('Nome liberado', `/api/v1/admin/orders/${o.id}/texts`, {
                            expectedVersion: o.version,
                            displayName: 'APPROVED',
                          })
                        }
                      >
                        Mostrar nome
                      </button>
                    ) : null}
                    {o.displayNameStatus !== 'REJECTED' ? (
                      <button
                        type="button"
                        className="wf-btn wf-btn--sm wf-btn--ghost"
                        disabled={busy}
                        onClick={() =>
                          void act('Nome ocultado', `/api/v1/admin/orders/${o.id}/texts`, {
                            expectedVersion: o.version,
                            displayName: 'REJECTED',
                          })
                        }
                      >
                        Ocultar nome
                      </button>
                    ) : null}
                  </span>
                </div>
              ) : null}
              {o.wall ? (
                <div className="wf-ops-row">
                  <span>No mural de apoiadores (a pessoa pediu)</span>
                  <span className="wf-ops-actions">
                    <button
                      type="button"
                      className="wf-btn wf-btn--sm wf-btn--ghost"
                      disabled={busy}
                      onClick={() =>
                        void act('Tirado do mural', `/api/v1/admin/orders/${o.id}/texts`, {
                          expectedVersion: o.version,
                          wall: false,
                        })
                      }
                    >
                      Tirar do mural
                    </button>
                  </span>
                </div>
              ) : null}
              {o.sponsorMessage ? (
                <div className="wf-ops-row">
                  <span>
                    Mensagem: “{o.sponsorMessage}” (
                    {o.messageStatus === 'APPROVED' ? 'aparecendo' : 'oculta'})
                  </span>
                  <span className="wf-ops-actions">
                    {o.messageStatus !== 'APPROVED' ? (
                      <button
                        type="button"
                        className="wf-btn wf-btn--sm wf-btn--neon"
                        disabled={busy}
                        onClick={() =>
                          void act('Mensagem visível', `/api/v1/admin/orders/${o.id}/texts`, {
                            expectedVersion: o.version,
                            message: 'APPROVED',
                          })
                        }
                      >
                        Mostrar de novo
                      </button>
                    ) : null}
                    {o.messageStatus !== 'REJECTED' ? (
                      <button
                        type="button"
                        className="wf-btn wf-btn--sm wf-btn--ghost"
                        disabled={busy}
                        onClick={() =>
                          void act('Mensagem ocultada', `/api/v1/admin/orders/${o.id}/texts`, {
                            expectedVersion: o.version,
                            message: 'REJECTED',
                          })
                        }
                      >
                        Ocultar mensagem
                      </button>
                    ) : null}
                  </span>
                </div>
              ) : null}

              <>
                <div className="wf-ops-actions">
                  {o.status === 'NEEDS_ATTENTION' &&
                  o.payment?.status === 'APPROVED' &&
                  !o.payment.detail?.startsWith('verification_failed') ? (
                    <button
                      type="button"
                      className="wf-btn wf-btn--sm wf-btn--neon"
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm(
                            'Aceitar este pagamento como venda normal? Só funciona se o filme/campanha ainda tiver espaço.',
                          )
                        ) {
                          void act('Pedido aceito', `/api/v1/admin/orders/${o.id}/accept`, {
                            expectedVersion: o.version,
                          });
                        }
                      }}
                    >
                      Aceitar como venda
                    </button>
                  ) : null}
                  {o.manual && ['PAID', 'SCHEDULED'].includes(o.status) ? (
                    <button
                      type="button"
                      className="wf-btn wf-btn--sm wf-btn--ghost"
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Desfazer o registro ${o.code} (${formatBRL(o.totalCents)})? O título volta a ficar disponível.`,
                          )
                        ) {
                          void act('Registro desfeito', `/api/v1/admin/orders/${o.id}/undo`, {
                            expectedVersion: o.version,
                          });
                        }
                      }}
                    >
                      Desfazer registro
                    </button>
                  ) : null}
                  {/* refunds (money leaving the account): the streamer's powers (2026-11-08) */}
                  {hasStreamerPowers(role) &&
                  ['PAID', 'SCHEDULED', 'NEEDS_ATTENTION'].includes(o.status) &&
                  o.payment?.status === 'APPROVED' ? (
                    <button
                      type="button"
                      className="wf-btn wf-btn--sm wf-btn--danger"
                      disabled={busy}
                      onClick={() => refund(o)}
                    >
                      Reembolsar (exceção)
                    </button>
                  ) : null}
                </div>
              </>
            </li>
          ))}
        </ul>
      ) : (
        <p className="wf-muted">
          {q.trim() ? 'Nenhum pedido com essa busca.' : 'Nenhum pedido aqui.'}
        </p>
      )}
      {page.next ? (
        <button
          type="button"
          className="wf-btn wf-btn--ghost"
          onClick={() => void load(filter, page.next!)}
        >
          Carregar mais
        </button>
      ) : null}
    </>
  );
}
