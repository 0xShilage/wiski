'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/passkey-client';
import { dayMonth, nearDay, timeNow, today } from '@/lib/panel/days';
import type { SocialAccountView } from '@/lib/social/numbers';
import { networkLabel, networkWith, type NetworkId } from '@/lib/social/options';

/** "Atualizados às 14:05", "Atualizados ontem, às 22:10" */
export function readAt(at: string, now: string): string {
  const d = new Date(at);
  const day = today(d);
  return `Atualizados ${day === now ? '' : `${nearDay(day, now).toLowerCase()}, `}às ${timeNow(d)}`;
}

/** What to know before pressing "Conectar". */
const BEFORE: Record<NetworkId, string> = {
  instagram: 'A conta precisa ser profissional (Criador ou Empresa).',
  tiktok: 'Entre com a conta do canal quando o TikTok pedir, e deixe todas as permissões ligadas.',
  youtube: 'Escolha o canal quando o Google perguntar, e deixe as duas permissões marcadas.',
  twitch: 'É o canal do site, ninguém precisa entrar.',
};
const REFUSED: Record<NetworkId, string> = {
  instagram: 'Veja se a conta continua profissional (Criador ou Empresa).',
  tiktok: 'Conecte de novo e deixe todas as permissões ligadas.',
  youtube: 'Veja se a conta tem um canal, e se as duas APIs do YouTube estão ligadas no Google.',
  twitch: 'O site tenta de novo sozinho.',
};

/** The state of one network's connection, and the one thing to do about it, if any. */
export function Connection({
  account: a,
  now,
  canConnect,
  fail,
}: {
  account: SocialAccountView;
  now: string;
  /** the Streamer and the Desenvolvedor */
  canConnect: boolean;
  fail: (text: string) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const name = networkLabel(a.network);

  // just connected: the worker brings the first numbers within a minute
  const reading = a.state === 'lendo';
  useEffect(() => {
    if (!reading) return;
    let left = 24;
    const timer = window.setInterval(() => {
      if (left-- > 0) router.refresh();
      else window.clearInterval(timer);
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [reading, router]);

  async function change(method: 'POST' | 'DELETE') {
    setBusy(true);
    const r = await adminFetch(`/api/v1/admin/social-accounts/${a.network}`, { method });
    setBusy(false);
    setSure(false);
    if (r.ok) router.refresh();
    else fail(r.problem.detail);
  }

  const connect = (label: string) =>
    !canConnect ? (
      <p>Só o Streamer ou o Desenvolvedor conecta.</p>
    ) : a.network === 'twitch' ? (
      <button
        type="button"
        className="wf-btn wf-btn--neon wf-btn--sm"
        disabled={busy}
        onClick={() => void change('POST')}
      >
        {busy ? 'Conectando…' : label}
      </button>
    ) : (
      // a full page load: the network's own page opens
      <a
        href={`/api/auth/social/${a.network}/start`}
        className="wf-btn wf-btn--neon wf-btn--sm"
        rel="nofollow"
      >
        {label}
      </a>
    );

  if (a.state === 'ligada' || a.state === 'falha' || reading) {
    return (
      <div className="wf-conn">
        <p role={reading ? 'status' : undefined}>
          {reading
            ? 'Lendo os primeiros números. Eles aparecem aqui em um minuto.'
            : a.state === 'falha'
              ? `${name} não respondeu da última vez. O site tenta de novo sozinho.`
              : `${readAt(a.at!, now)}, de hora em hora.`}
          {a.renewBy ? ` A permissão acaba em ${dayMonth(a.renewBy)}.` : ''}
        </p>
        {a.renewBy ? connect('Renovar') : null}
        {!canConnect ? null : sure ? (
          <span className="wf-conn__sure">
            Parar de ler? Os números de até agora ficam.
            <button
              type="button"
              className="wf-linkbtn"
              disabled={busy}
              onClick={() => void change('DELETE')}
            >
              Desconectar
            </button>
            <button type="button" className="wf-linkbtn" onClick={() => setSure(false)}>
              Voltar
            </button>
          </span>
        ) : (
          <button type="button" className="wf-linkbtn" onClick={() => setSure(true)}>
            Desconectar
          </button>
        )}
      </div>
    );
  }
  return (
    <section className="wf-block" aria-label={`Conexão com ${name}`}>
      <div className="wf-block__head">
        <h2>
          {a.state === 'sem-app'
            ? `Falta o aplicativo ${networkWith('do', a.network)}`
            : a.state === 'desligada'
              ? `Conecte ${networkWith('o', a.network)}`
              : a.state === 'renovar'
                ? `A permissão ${networkWith('do', a.network)} acabou`
                : `${name} recusou a leitura`}
        </h2>
      </div>
      <p>
        {a.state === 'sem-app'
          ? 'O Desenvolvedor cria o aplicativo uma vez no site da rede e guarda as chaves no servidor. O passo a passo está no guia de instalação, parte 3.2.'
          : a.state === 'desligada'
            ? `Uma vez só, e os seguidores, as views e os posts passam a chegar sozinhos. ${BEFORE[a.network]}`
            : a.state === 'renovar'
              ? `Os números de até agora continuam aqui. ${BEFORE[a.network]}`
              : REFUSED[a.network]}
      </p>
      {a.state === 'sem-app'
        ? null
        : connect(
            a.state === 'desligada'
              ? `Conectar ${networkWith('o', a.network)}`
              : 'Conectar de novo',
          )}
    </section>
  );
}
