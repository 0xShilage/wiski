'use client';
import { useId, useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { birthdayLabel, isValidBirthday, MONTHS_PT } from '@/lib/birthdays';
import { adminFetch } from '@/lib/passkey-client';
import type { AdminBirthday } from '@/server/community/birthdays';

type Toast = { ok: boolean; text: string } | null;

const when = (n: number) => (n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`);

/**
 * Admin › Aniversários (2026-12-18): the team sets a viewer's birthday (day and month, never the
 * year) by @username, and removes it. Everyone set shows on the public "Aniversários" tab.
 */
export function BirthdaysPanel({ initial }: { initial: AdminBirthday[] }) {
  const id = useId();
  const [list, setList] = useState(initial);
  const [username, setUsername] = useState('');
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<Toast>(null);

  async function put(name: string, date: { month: number; day: number } | null) {
    setBusy(true);
    setToast(null);
    const r = await adminFetch<{ birthdays: AdminBirthday[] }>('/api/v1/admin/birthdays', {
      method: 'PUT',
      body: { username: name, date },
    });
    setBusy(false);
    if (r.ok) {
      setList(r.data.birthdays);
      return true;
    }
    const first = r.problem.errors?.[0]?.message;
    setToast({ ok: false, text: first ? `${r.problem.detail} ${first}` : r.problem.detail });
    return false;
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const name = username.trim().replace(/^@/, '');
    const m = Number(month);
    const d = Number(day);
    if (!isValidBirthday(m, d)) {
      setToast({ ok: false, text: 'Esse dia não existe nesse mês.' });
      return;
    }
    if (await put(name, { month: m, day: d })) {
      setToast({ ok: true, text: `Aniversário de @${name} salvo: ${birthdayLabel(m, d)}.` });
      setUsername('');
      setDay('');
      setMonth('');
    }
  }

  return (
    <>
      <form className="wf-ops-card wf-bday-admin" onSubmit={save} aria-labelledby={`${id}-h`}>
        <h2 id={`${id}-h`}>Marcar um aniversário</h2>
        <p className="wf-muted m-0 text-sm">
          Só dia e mês, nunca o ano. Se a pessoa já tiver um aniversário salvo, ele é trocado.
        </p>
        <div className="wf-bday-admin__row">
          <label className="wf-field">
            <span>Nome de usuário</span>
            <input
              className="wf-input"
              name="username"
              autoComplete="off"
              spellCheck={false}
              placeholder="@nome"
              required
              maxLength={21}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label className="wf-field">
            <span>Dia</span>
            <input
              className="wf-input"
              name="day"
              type="number"
              inputMode="numeric"
              min={1}
              max={31}
              required
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
          <label className="wf-field">
            <span>Mês</span>
            <select
              className="wf-input"
              name="month"
              required
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            >
              <option value="" disabled>
                Escolha
              </option>
              {MONTHS_PT.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="wf-btn wf-btn--neon" disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar aniversário'}
          </button>
        </div>
        {toast ? (
          <p
            role="status"
            className={toast.ok ? 'wf-toast wf-toast--ok' : 'wf-toast wf-toast--err'}
          >
            {toast.text}
          </p>
        ) : null}
      </form>

      <section className="wf-ops-card" aria-labelledby={`${id}-l`}>
        <h2 id={`${id}-l`}>Aniversários salvos ({list.length})</h2>
        {list.length ? (
          <ul className="wf-bday-admin__list">
            {list.map((b) => (
              <li key={b.username}>
                <Avatar avatarKey={b.avatarKey} size={32} alt="" />
                <span className="wf-bday-admin__name">@{b.username}</span>
                <span>
                  {birthdayLabel(b.month, b.day)}
                  <span className="wf-muted"> · {when(b.inDays)}</span>
                  {b.listed ? null : (
                    <span className="wf-muted"> · conta suspensa, não aparece</span>
                  )}
                </span>
                <button
                  type="button"
                  className="wf-linkbtn text-xs"
                  disabled={busy}
                  onClick={async () => {
                    if (!window.confirm(`Tirar o aniversário de @${b.username}?`)) return;
                    if (await put(b.username, null)) {
                      setToast({ ok: true, text: `Aniversário de @${b.username} removido.` });
                    }
                  }}
                >
                  Tirar
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="wf-muted text-sm">Nenhum aniversário salvo ainda.</p>
        )}
      </section>
    </>
  );
}
