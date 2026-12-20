'use client';
import { useId, useState } from 'react';
import { fmtDateTime } from '@/lib/admin/types';
import { adminFetch } from '@/lib/passkey-client';

type VoiceFailure = {
  at: string;
  provider: 'elevenlabs' | 'google';
  code: string;
  status: number;
  fellBack: boolean;
};
type Option = { id: string; label: string };

export type AlertSettingsView = {
  voice: boolean;
  voiceName: string;
  elevenVoiceId: string | null;
  elevenModel: string;
  chat: boolean;
  voiceReady: boolean;
  chatReady: boolean;
  provider: 'elevenlabs' | 'google' | null;
  fallback: boolean;
  lastVoiceFailure: VoiceFailure | null;
};

/** Why the voice went quiet, in words (codes from ElevenLabs, or the HTTP status). */
function failureText(f: { provider: 'elevenlabs' | 'google'; code: string; status: number }) {
  const eleven: Record<string, string> = {
    quota_exceeded: 'os créditos do mês da ElevenLabs acabaram',
    invalid_api_key: 'a ElevenLabs recusou a chave',
    missing_permissions:
      'falta permissão na chave da ElevenLabs (“Text to Speech” para a voz, “Voices: read” para a lista)',
    payment_required:
      'a voz escolhida exige um plano pago da ElevenLabs (no plano gratuito, use uma voz padrão ou criada com “Voice Design”)',
    api_key_id_used_as_api_key:
      'foi colada a identificação da chave, não a chave (a chave começa com sk_ e só aparece ao ser criada)',
    voice_not_found: 'a voz escolhida não existe mais na conta da ElevenLabs',
    detected_unusual_activity: 'a ElevenLabs bloqueou o plano gratuito por atividade incomum',
    no_voices: 'não há vozes na conta da ElevenLabs',
    http_401: 'a ElevenLabs recusou a chave',
    http_402:
      'a voz escolhida exige um plano pago da ElevenLabs (no plano gratuito, use uma voz padrão ou criada com “Voice Design”)',
    http_429: 'a ElevenLabs pediu para esperar (muitos pedidos)',
  };
  const google: Record<string, string> = {
    http_403: 'o Google recusou (faturamento desligado ou API desativada)',
    http_429: 'o limite do Google foi atingido',
  };
  const common: Record<string, string> = {
    timeout: 'demorou demais para responder',
    network: 'não foi possível conectar',
    bad_audio: 'o áudio voltou vazio',
  };
  const known = (f.provider === 'elevenlabs' ? eleven : google)[f.code] ?? common[f.code];
  return known ?? `erro ${f.status || f.code}`;
}

/**
 * "Alerta de patrocínio" (2026-11-09): the chime always plays; the voice reads the name, the title
 * and the message; the StreamElements bot thanks the sponsor in chat. 2026-12-20: the voice is
 * ElevenLabs when its key is set (a voice from the account and a model), with Google as the
 * fallback; the last failure says why the voice went quiet. "Testar alerta" sends a sample to
 * every "Novo patrocínio" source (never to chat).
 */
export function AlertSettingsPanel({
  initial,
  voices,
  elevenVoices,
  elevenModels,
}: {
  initial: AlertSettingsView;
  voices: readonly Option[];
  /** the voices in the ElevenLabs account; null when ElevenLabs isn't the voice in use */
  elevenVoices: { ok: true; voices: Option[] } | { ok: false; code: string } | null;
  elevenModels: readonly Option[];
}) {
  const id = useId();
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(next: AlertSettingsView) {
    setBusy(true);
    setToast(null);
    const r = await adminFetch<{ alerts: AlertSettingsView }>('/api/v1/admin/alerts', {
      method: 'PUT',
      body: {
        voice: next.voice,
        voiceName: next.voiceName,
        elevenVoiceId: next.elevenVoiceId,
        elevenModel: next.elevenModel,
        chat: next.chat,
      },
    });
    setBusy(false);
    if (r.ok) {
      setS(r.data.alerts);
      setToast({ ok: true, text: 'Salvo.' });
    } else setToast({ ok: false, text: r.problem.detail });
  }

  async function test() {
    setBusy(true);
    setToast(null);
    const r = await adminFetch<{ voice: boolean }>('/api/v1/admin/alerts/test', {
      method: 'POST',
    });
    setBusy(false);
    setToast(
      r.ok
        ? {
            ok: true,
            text: r.data.voice
              ? 'Alerta de teste enviado, com voz.'
              : 'Alerta de teste enviado (sem voz).',
          }
        : { ok: false, text: r.problem.detail },
    );
  }

  const eleven = s.provider === 'elevenlabs';
  const accountVoices = elevenVoices?.ok ? elevenVoices.voices : [];
  const savedMissing =
    !!s.elevenVoiceId && elevenVoices?.ok && !accountVoices.some((v) => v.id === s.elevenVoiceId);
  const googleSelect = (label: string) => (
    <label className="wf-field" htmlFor={`${id}-voice`}>
      <span>{label}</span>
      <select
        id={`${id}-voice`}
        className="wf-input"
        value={s.voiceName}
        disabled={busy}
        onChange={(e) => void save({ ...s, voiceName: e.target.value })}
      >
        {voices.map((v) => (
          <option key={v.id} value={v.id}>
            {v.label}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <section className="wf-ops-card" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>Alerta de patrocínio</h2>
      <p className="wf-muted m-0 text-sm">
        Cada patrocínio (pelo site ou “Já pago”) aparece no overlay “Novo patrocínio” com o nome — o
        @ de quem está logado ou o nome digitado por quem não tem conta — e a mensagem, toca um
        sininho e pode ser lido em voz alta. Links e palavrões são tirados antes de ir para a live.
        No OBS, marque “Controlar áudio via OBS” na fonte do overlay para o som entrar na live.
      </p>
      {toast ? (
        <p role="status" className={toast.ok ? 'wf-toast wf-toast--ok' : 'wf-toast wf-toast--err'}>
          {toast.text}
        </p>
      ) : null}
      <div className="wf-ops-form mt-3">
        <label className="wf-switch full">
          <input
            type="checkbox"
            checked={s.voice}
            disabled={busy || !s.voiceReady}
            onChange={(e) => void save({ ...s, voice: e.target.checked })}
          />
          Ler o patrocínio em voz alta (português do Brasil)
        </label>
        {s.voiceReady ? (
          <p className="wf-hint full m-0">
            {eleven
              ? `Voz da ElevenLabs${s.fallback ? ', com o Google de reserva se ela falhar' : ''}.`
              : 'Voz do Google Text-to-Speech.'}
          </p>
        ) : (
          <p className="wf-hint full m-0">
            Falta a chave da ElevenLabs (ELEVENLABS_API_KEY) ou do Google Text-to-Speech
            (GOOGLE_TTS_API_KEY) no servidor. Sem uma delas, só o sininho toca.
          </p>
        )}
        {s.voice && s.lastVoiceFailure ? (
          <p className="wf-hint wf-hint--err full m-0">
            A voz {s.lastVoiceFailure.provider === 'elevenlabs' ? 'da ElevenLabs' : 'do Google'}{' '}
            falhou em {fmtDateTime(s.lastVoiceFailure.at)}: {failureText(s.lastVoiceFailure)}.{' '}
            {s.lastVoiceFailure.fellBack
              ? 'O Google leu o alerta no lugar.'
              : 'Nesse alerta só o sininho tocou.'}{' '}
            O aviso some quando a voz voltar a funcionar.
          </p>
        ) : null}
        {eleven ? (
          <>
            <label className="wf-field" htmlFor={`${id}-eleven`}>
              <span>Voz</span>
              <select
                id={`${id}-eleven`}
                className="wf-input"
                value={s.elevenVoiceId ?? ''}
                disabled={busy}
                onChange={(e) => void save({ ...s, elevenVoiceId: e.target.value || null })}
              >
                <option value="">Automática (a primeira da conta)</option>
                {savedMissing ? (
                  <option value={s.elevenVoiceId ?? ''}>Voz salva (não está mais na conta)</option>
                ) : null}
                {!elevenVoices?.ok && s.elevenVoiceId ? (
                  <option value={s.elevenVoiceId}>Voz salva</option>
                ) : null}
                {accountVoices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="wf-field" htmlFor={`${id}-model`}>
              <span>Modelo</span>
              <select
                id={`${id}-model`}
                className="wf-input"
                value={s.elevenModel}
                disabled={busy}
                onChange={(e) => void save({ ...s, elevenModel: e.target.value })}
              >
                {elevenModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
            {elevenVoices && !elevenVoices.ok ? (
              <p className="wf-hint wf-hint--err full m-0">
                Não consegui listar as vozes da conta da ElevenLabs (
                {failureText({ provider: 'elevenlabs', code: elevenVoices.code, status: 0 })}).
              </p>
            ) : (
              <p className="wf-hint full m-0">
                A lista mostra as vozes da conta da ElevenLabs. Para uma voz brasileira, adicione-a
                em “My Voices” no site da ElevenLabs (no plano gratuito, só as vozes padrão e as
                criadas com “Voice Design” funcionam por aqui). A lista atualiza em até 10 minutos.
              </p>
            )}
            {s.fallback ? googleSelect('Voz reserva (Google)') : null}
          </>
        ) : s.voiceReady ? (
          googleSelect('Voz')
        ) : null}
        <label className="wf-switch full">
          <input
            type="checkbox"
            checked={s.chat}
            disabled={busy || !s.chatReady}
            onChange={(e) => void save({ ...s, chat: e.target.checked })}
          />
          Agradecer no chat pelo bot do StreamElements: “Fulano patrocinou Título com R$ 30,00!
          Muito obrigada por seu apoio 🍿🎥” (ou “contribuiu com R$ 25,00 para…”, numa campanha)
        </label>
        {s.chatReady ? null : (
          <p className="wf-hint full m-0">
            Falta o JWT do StreamElements no servidor (STREAMELEMENTS_JWT).
          </p>
        )}
        <span className="wf-ops-actions full">
          <button
            type="button"
            className="wf-btn wf-btn--sm wf-btn--ghost"
            disabled={busy}
            onClick={() => void test()}
          >
            Testar alerta
          </button>
        </span>
      </div>
    </section>
  );
}
