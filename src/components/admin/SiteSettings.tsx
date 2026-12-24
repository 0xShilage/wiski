'use client';

import { useState } from 'react';
import { NoticeLine } from '@/components/panel/Colors';
import { useNotice } from '@/components/panel/records';
import { ACCESS_PLACES, LEVELS, levelOf, type AccessPlace, type Level } from '@/lib/admin/access';
import { adminFetch } from '@/lib/passkey-client';
import type { TeamAccess } from '@/server/admin/access';
import type { HealthItem } from '@/server/admin/health';

type Settings = { ordersOpen: boolean; closedText: string };
const STATE_PT = {
  ok: { label: 'Funcionando', color: 'verde' },
  atencao: { label: 'Precisa de atenção', color: 'ambar' },
  erro: { label: 'Com problema', color: 'coral' },
  desligado: { label: 'Desligado', color: 'claro' },
} as const;

/** Site › Ajustes (2026-12-24): the pause, how the site is doing, and who on the team sees what. */
export function SiteSettings({
  settings: initial,
  health: initialHealth,
  team: initialTeam,
}: {
  settings: Settings;
  health: HealthItem[];
  /** null for a moderator: only the Streamer and the Desenvolvedor see the table */
  team: TeamAccess | null;
}) {
  const { notice, say, fail, clear } = useNotice();
  const [busy, setBusy] = useState(false);
  const [s, setS] = useState(initial);
  const [text, setText] = useState(initial.closedText);
  const [sure, setSure] = useState(false);
  const [health, setHealth] = useState(initialHealth);
  const [team, setTeam] = useState(initialTeam);

  async function save(body: { ordersOpen: boolean; closedText?: string }, done: string) {
    setBusy(true);
    clear();
    const r = await adminFetch<{ settings: Settings }>('/api/v1/admin/settings', {
      method: 'PUT',
      body,
    });
    setBusy(false);
    setSure(false);
    if (!r.ok) return fail(r.problem.errors?.[0]?.message ?? r.problem.detail);
    setS(r.data.settings);
    setText(r.data.settings.closedText);
    say(done);
  }

  async function test() {
    setBusy(true);
    clear();
    const r = await adminFetch<{ health: HealthItem[] }>('/api/v1/admin/health', { method: 'GET' });
    setBusy(false);
    if (!r.ok) return fail(r.problem.detail);
    setHealth(r.data.health);
    const bad = r.data.health.filter((h) => h.state === 'erro' || h.state === 'atencao').length;
    say(
      bad
        ? `Tudo testado agora: ${bad === 1 ? '1 item precisa' : `${bad} itens precisam`} de atenção.`
        : 'Tudo testado agora, sem nenhum problema.',
    );
  }

  async function allow(user: TeamAccess[number], place: AccessPlace, level: Level) {
    setBusy(true);
    clear();
    const r = await adminFetch<{ team: TeamAccess }>('/api/v1/admin/team-access', {
      method: 'PUT',
      body: { userId: user.id, place, level },
    });
    setBusy(false);
    if (!r.ok) return fail(r.problem.detail);
    setTeam(r.data.team);
    const what = ACCESS_PLACES.find((p) => p.id === place)!.label;
    say(
      `@${user.username} em ${what}: ${LEVELS.find((l) => l.id === level)!.label.toLowerCase()}.`,
    );
  }

  return (
    <div className="wf-stack">
      <NoticeLine notice={notice} />

      <section className="wf-block" aria-labelledby="set-pay">
        <div className="wf-block__head">
          <h2 id="set-pay">Patrocínios</h2>
          <span className="wf-state" data-cor={s.ordersOpen ? 'verde' : 'ambar'}>
            {s.ordersOpen ? 'Abertos' : 'Pausados'}
          </span>
        </div>
        <p className="wf-empty">
          {s.ordersOpen
            ? 'As pessoas podem pedir filmes e ajudar nas vaquinhas.'
            : 'O site mostra a mensagem abaixo no lugar do botão de pagar. O que já foi pago não muda.'}
        </p>
        <form
          className="wf-quick"
          onSubmit={(e) => {
            e.preventDefault();
            void save({ ordersOpen: s.ordersOpen, closedText: text }, 'Mensagem da pausa salva.');
          }}
        >
          <label className="wf-f">
            <span>O que aparece no lugar do botão, na pausa</span>
            <input
              className="wf-input"
              maxLength={140}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          {text === s.closedText ? null : (
            <button type="submit" className="wf-btn wf-btn--ghost wf-btn--sm" disabled={busy}>
              Salvar a mensagem
            </button>
          )}
        </form>
        {sure ? (
          <div className="wf-warnbox">
            <p>
              Pausar agora? Ninguém consegue gerar um Pix novo. Os que já foram gerados continuam
              valendo.
            </p>
            <div className="wf-bar">
              <button
                type="button"
                className="wf-btn wf-btn--neon wf-btn--sm"
                disabled={busy}
                onClick={() =>
                  void save({ ordersOpen: false, closedText: text }, 'Patrocínios pausados.')
                }
              >
                Pausar
              </button>
              <button
                type="button"
                className="wf-btn wf-btn--ghost wf-btn--sm"
                onClick={() => setSure(false)}
              >
                Voltar
              </button>
            </div>
          </div>
        ) : (
          <div className="wf-bar">
            <button
              type="button"
              className={`wf-btn wf-btn--sm ${s.ordersOpen ? 'wf-btn--ghost' : 'wf-btn--neon'}`}
              disabled={busy}
              onClick={() =>
                s.ordersOpen
                  ? setSure(true)
                  : void save({ ordersOpen: true }, 'Patrocínios abertos.')
              }
            >
              {s.ordersOpen ? 'Pausar patrocínios' : 'Abrir de novo'}
            </button>
          </div>
        )}
      </section>

      <section className="wf-block" aria-labelledby="set-health">
        <div className="wf-block__head">
          <h2 id="set-health">Saúde do site</h2>
          <button
            type="button"
            className="wf-btn wf-btn--ghost wf-btn--sm"
            disabled={busy}
            onClick={() => void test()}
          >
            Testar tudo
          </button>
        </div>
        <ul className="wf-lines">
          {health.map((h) => (
            <li key={h.id}>
              <span className="wf-dot" data-cor={STATE_PT[h.state].color} aria-hidden />
              <span className="wf-lines__name">
                {h.label}
                <small>{h.note}</small>
              </span>
              <span className="wf-state" data-cor={STATE_PT[h.state].color}>
                {STATE_PT[h.state].label}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {team ? (
        <section className="wf-block" aria-labelledby="set-team">
          <h2 id="set-team">Quem pode o quê</h2>
          <p className="wf-empty">
            Só o Streamer e o Desenvolvedor veem e mudam isto. Reembolsos e cargos ficam sempre com
            eles. Vida pessoal nunca aparece para outra pessoa.
          </p>
          {team.length ? (
            <div
              className="wf-tablebox"
              tabIndex={0}
              role="region"
              aria-label="O que cada moderador pode"
            >
              <table className="wf-table2 wf-who">
                <thead>
                  <tr>
                    <th scope="col">Área</th>
                    {team.map((m) => (
                      <th scope="col" key={m.id}>
                        @{m.username}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ACCESS_PLACES.map((p) => (
                    <tr key={p.id}>
                      <th scope="row">{p.label}</th>
                      {team.map((m) => (
                        <td key={m.id}>
                          <select
                            className="wf-input"
                            aria-label={`${p.label}, @${m.username}`}
                            value={levelOf(m.access, p.id)}
                            disabled={busy}
                            onChange={(e) => void allow(m, p.id, e.target.value as Level)}
                          >
                            {LEVELS.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.label}
                              </option>
                            ))}
                          </select>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="wf-empty">
              Nenhum moderador ainda. O cargo é dado em Comunidade, na página Pessoas.
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}
