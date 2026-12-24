'use client';

import { useState } from 'react';
import { adminFetch } from '@/lib/passkey-client';
import type { FeedKey, FeedView } from '@/lib/feeds/types';

const clock = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: 'numeric',
  month: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** Lists from outside, with "Buscar agora". */
export function useFeeds<K extends FeedKey>(
  initial: { [P in K]: FeedView<P> },
  fail: (text: string) => void,
) {
  const [feeds, setFeeds] = useState(initial);
  const [busy, setBusy] = useState(false);
  async function refresh(keys: K[]) {
    setBusy(true);
    const r = await adminFetch<{ ok: boolean; feeds: { [P in K]: FeedView<P> } }>(
      '/api/v1/admin/feeds',
      { method: 'POST', body: { keys } },
    );
    setBusy(false);
    if (!r.ok) {
      fail(r.problem.detail);
      return;
    }
    setFeeds((f) => ({ ...f, ...r.data.feeds }));
    if (!r.data.ok) fail('Uma das listas não respondeu. Mostro a última que veio.');
  }
  return { feeds, busy, refresh };
}

/** "Atualizado em 24/12, 20:00", or why there is nothing yet. */
export function FeedStamp({ view }: { view: FeedView<FeedKey> }) {
  return (
    <span className="wf-muted text-sm">
      {view.at
        ? `Atualizado em ${clock.format(new Date(view.at))}${view.failed ? '. A última tentativa falhou' : ''}`
        : view.failed
          ? 'A fonte não respondeu ainda'
          : 'Ainda não buscado'}
    </span>
  );
}

export function RefreshButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className="wf-btn wf-btn--neon wf-btn--sm"
      disabled={busy}
      onClick={onClick}
    >
      {busy ? 'Buscando…' : 'Buscar agora'}
    </button>
  );
}
