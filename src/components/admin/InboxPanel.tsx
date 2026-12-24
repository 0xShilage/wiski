'use client';

import { useState } from 'react';
import { Empty, NoticeLine } from '@/components/panel/Colors';
import { EditDialog, F } from '@/components/panel/EditDialog';
import { useNotice, useRecords } from '@/components/panel/records';
import { fmtDateTime } from '@/lib/admin/types';
import { adminFetch } from '@/lib/passkey-client';
import type { SocialData, SocialRecord } from '@/lib/social/schema';

type Msg = {
  id: string;
  name: string;
  email: string;
  company: string | null;
  subject: string;
  body: string;
  status: string;
  createdAt: string;
  purgeAfter: string;
};
type Page = { messages: Msg[]; next: string | null; unread: number };
type Folder = '' | 'ARCHIVED' | 'SPAM';

/**
 * Comunidade › Mensagens. 2026-12-24: "Responder" with ready texts. The site has no mailbox of its
 * own, so the answer opens in the person's e-mail app, written and addressed.
 */
export function InboxPanel({
  initial,
  replies: initialReplies,
}: {
  initial: Page;
  replies: SocialRecord<'reply'>[];
}) {
  const { notice, say, fail, clear } = useNotice();
  const replies = useRecords<SocialData<'reply'>>('social/reply', initialReplies, fail);
  const [page, setPage] = useState(initial);
  const [folder, setFolder] = useState<Folder>('');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ id: string; text: string } | null>(null);
  const [edit, setEdit] = useState<{ id: string | null; title: string; text: string } | null>(null);

  async function reload(f = folder) {
    const r = await adminFetch<Page>(`/api/v1/admin/contact${f ? `?status=${f}` : ''}`);
    if (r.ok) setPage(r.data);
  }
  async function send(m: Msg, init: Parameters<typeof adminFetch>[1], done: string) {
    setBusy(true);
    clear();
    const r = await adminFetch(`/api/v1/admin/contact/${m.id}`, init);
    setBusy(false);
    if (r.ok) say(done);
    else fail(r.problem.detail);
    await reload();
  }
  const mark = (m: Msg, status: string, done: string) =>
    send(m, { method: 'PATCH', body: { status } }, done);

  return (
    <div className="wf-stack">
      <NoticeLine notice={notice} />
      <div className="wf-seg" role="group" aria-label="Pasta">
        {(
          [
            ['', `Caixa de entrada${page.unread ? ` (${page.unread} novas)` : ''}`],
            ['ARCHIVED', 'Arquivadas'],
            ['SPAM', 'Spam'],
          ] as const
        ).map(([v, l]) => (
          <button
            key={v}
            type="button"
            className={folder === v ? 'is-on' : ''}
            aria-pressed={folder === v}
            onClick={() => {
              setFolder(v);
              void reload(v);
            }}
          >
            {l}
          </button>
        ))}
      </div>
      <ul className="wf-ops-list">
        {page.messages.map((m) => {
          const writing = answer?.id === m.id ? answer : null;
          return (
            <li key={m.id} className="wf-ops-card">
              <div className="wf-ops-row__main">
                <span className="wf-ops-row__title">
                  {m.subject}{' '}
                  {m.status === 'NEW' ? <span className="wf-pill wf-pill--warn">Nova</span> : null}
                </span>
                <span className="wf-muted text-xs">
                  {m.name}
                  {m.company ? `, ${m.company}` : ''} · {m.email} · {fmtDateTime(m.createdAt)} ·
                  apaga sozinha em {fmtDateTime(m.purgeAfter)}
                </span>
              </div>
              <p className="wf-review__body">{m.body}</p>
              {writing ? (
                <div className="wf-answer">
                  <div className="wf-achips" role="group" aria-label="Textos prontos">
                    <span>Textos prontos</span>
                    {replies.list.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setAnswer({ id: m.id, text: r.data.text })}
                      >
                        {r.data.title}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setEdit({ id: null, title: '', text: writing.text })}
                    >
                      Guardar um texto
                    </button>
                  </div>
                  <label className="wf-f is-wide">
                    <span>Resposta</span>
                    <textarea
                      className="wf-input"
                      rows={7}
                      maxLength={1500}
                      value={writing.text}
                      onChange={(e) => setAnswer({ id: m.id, text: e.target.value })}
                    />
                  </label>
                  <p className="wf-empty">
                    Abre no seu programa de e-mail, já endereçada. O site não envia nada sozinho.
                  </p>
                </div>
              ) : null}
              <div className="wf-ops-actions">
                {writing ? (
                  <>
                    <a
                      className="wf-btn wf-btn--sm wf-btn--neon"
                      href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(
                        `Re: ${m.subject}`,
                      )}&body=${encodeURIComponent(writing.text)}`}
                      onClick={() => {
                        setAnswer(null);
                        if (m.status === 'NEW') void mark(m, 'READ', 'Mensagem marcada como lida.');
                      }}
                    >
                      Abrir no e-mail
                    </a>
                    <button
                      type="button"
                      className="wf-btn wf-btn--sm wf-btn--ghost"
                      onClick={() => setAnswer(null)}
                    >
                      Cancelar
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="wf-btn wf-btn--sm wf-btn--neon"
                    onClick={() => setAnswer({ id: m.id, text: '' })}
                  >
                    Responder<span className="sr-only"> a {m.name}</span>
                  </button>
                )}
                {m.status === 'NEW' ? (
                  <button
                    type="button"
                    className="wf-btn wf-btn--sm wf-btn--ghost"
                    disabled={busy}
                    onClick={() => void mark(m, 'READ', 'Mensagem marcada como lida.')}
                  >
                    Marcar como lida
                  </button>
                ) : null}
                {m.status !== 'ARCHIVED' ? (
                  <button
                    type="button"
                    className="wf-btn wf-btn--sm wf-btn--ghost"
                    disabled={busy}
                    onClick={() => void mark(m, 'ARCHIVED', 'Mensagem arquivada.')}
                  >
                    Arquivar
                  </button>
                ) : null}
                {m.status !== 'SPAM' ? (
                  <button
                    type="button"
                    className="wf-btn wf-btn--sm wf-btn--ghost"
                    disabled={busy}
                    onClick={() => void mark(m, 'SPAM', 'Mensagem no spam.')}
                  >
                    Spam
                  </button>
                ) : null}
                <button
                  type="button"
                  className="wf-linkbtn text-xs"
                  disabled={busy}
                  onClick={() => {
                    if (!window.confirm('Excluir esta mensagem de vez?')) return;
                    void send(m, { method: 'DELETE' }, 'Mensagem excluída.');
                  }}
                >
                  Excluir
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {page.messages.length ? null : <Empty>Nenhuma mensagem aqui.</Empty>}

      <section className="wf-block" aria-labelledby="inbox-ready">
        <div className="wf-block__head">
          <h2 id="inbox-ready">Textos prontos</h2>
          <button
            type="button"
            className="wf-btn wf-btn--ghost wf-btn--sm"
            onClick={() => setEdit({ id: null, title: '', text: '' })}
          >
            Texto novo
          </button>
        </div>
        {replies.list.length ? (
          <ul className="wf-lines">
            {replies.list.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  className="wf-lines__name"
                  onClick={() => setEdit({ id: r.id, title: r.data.title, text: r.data.text })}
                >
                  {r.data.title}
                  <small>{r.data.text.slice(0, 90)}</small>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>
            Guarde aqui as respostas que você repete: o media kit, pedir detalhes, dizer que agora
            não.
          </Empty>
        )}
      </section>

      {edit ? (
        <EditDialog
          title={edit.id ? 'Texto pronto' : 'Texto pronto novo'}
          onClose={() => setEdit(null)}
          onSave={async () => {
            const title = edit.title.trim();
            if (!title) return 'Dê um nome curto ao texto.';
            if (!edit.text.trim()) return 'Escreva o texto.';
            const data = { title, text: edit.text };
            return edit.id ? replies.change(edit.id, data) : !!(await replies.add(data));
          }}
          onDelete={edit.id ? () => replies.remove(edit.id!) : undefined}
        >
          <F label="Nome" wide>
            <input
              className="wf-input"
              maxLength={40}
              placeholder="Media kit"
              value={edit.title}
              onChange={(e) => setEdit({ ...edit, title: e.target.value })}
            />
          </F>
          <F label="Texto" wide>
            <textarea
              className="wf-input"
              rows={8}
              maxLength={1500}
              value={edit.text}
              onChange={(e) => setEdit({ ...edit, text: e.target.value })}
            />
          </F>
        </EditDialog>
      ) : null}
    </div>
  );
}
