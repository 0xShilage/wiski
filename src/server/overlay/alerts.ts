import 'server-only';
import { z } from 'zod';
import type { Role } from '@/generated/prisma/client';
import { formatBRL } from '@/lib/catalog/pricing';
import { chatSafe } from '@/lib/stream-safe';
import { audit } from '../audit/audit';
import { botSay } from '../chat/bot';
import { db } from '../db';
import { getEnv } from '../env';
import { logger } from '../log';
import { redis } from '../redis';

/**
 * "Novo patrocínio" extras (2026-11-09): a Brazilian Portuguese voice reads each sponsorship and
 * the StreamElements bot thanks the sponsor in chat (STREAMELEMENTS_JWT). Both can be switched off
 * in Overlays; both only ever get text that went through `streamSafe` (no links, no swear words).
 *
 * The voice (2026-12-20): ElevenLabs (ELEVENLABS_API_KEY) when set, with one of the voices in the
 * account (the menu lists them; the free plan can't use Voice Library voices through the API);
 * Google Cloud Text-to-Speech (GOOGLE_TTS_API_KEY) as the fallback when ElevenLabs is unset or
 * fails. It is made on the server when the alert is published and kept in Redis for 10 minutes
 * under the alert's id; the overlay fetches it with its overlay cookie. No key reaches a browser.
 * A failed synthesis or chat post is logged and skipped: the alert still shows with the chime, and
 * the last voice failure is kept for a week so Admin › Overlays can say why it went quiet.
 */
type Ctx = { actor: { id: string; role: Role }; requestId: string | null };

/** Google voices (the fallback). */
export const VOICES = [
  { id: 'pt-BR-Neural2-A', label: 'Feminina (Neural2 A)' },
  { id: 'pt-BR-Neural2-C', label: 'Feminina (Neural2 C)' },
  { id: 'pt-BR-Neural2-B', label: 'Masculina (Neural2 B)' },
  { id: 'pt-BR-Wavenet-A', label: 'Feminina (WaveNet A)' },
  { id: 'pt-BR-Wavenet-B', label: 'Masculina (WaveNet B)' },
] as const;
const voiceIds = VOICES.map((v) => v.id) as [string, ...string[]];

/** ElevenLabs models: Flash costs half the credits per character. */
export const ELEVEN_MODELS = [
  { id: 'eleven_multilingual_v2', label: 'Mais natural (1 crédito por letra)' },
  { id: 'eleven_flash_v2_5', label: 'Econômica (meio crédito por letra)' },
] as const;
const elevenModelIds = ELEVEN_MODELS.map((m) => m.id) as [
  (typeof ELEVEN_MODELS)[number]['id'],
  ...(typeof ELEVEN_MODELS)[number]['id'][],
];
const elevenVoiceId = z.string().regex(/^[a-z0-9]{20}$/i);

const SETTING = 'alerts';
export const alertSettingsSchema = z
  .object({
    voice: z.boolean(),
    /** the Google voice */
    voiceName: z.enum(voiceIds),
    /** the ElevenLabs voice; null: the first voice in the account */
    elevenVoiceId: elevenVoiceId.nullable(),
    elevenModel: z.enum(elevenModelIds),
    chat: z.boolean(),
  })
  .strict();
export type AlertSettings = z.infer<typeof alertSettingsSchema>;
const DEFAULTS: AlertSettings = {
  voice: true,
  voiceName: 'pt-BR-Neural2-A',
  elevenVoiceId: null,
  elevenModel: 'eleven_multilingual_v2',
  chat: true,
};
/** settings saved before 2026-12-20 have no ElevenLabs fields */
const storedSchema = alertSettingsSchema.partial({ elevenVoiceId: true, elevenModel: true });

export type VoiceProvider = 'elevenlabs' | 'google';
export type VoiceFailure = {
  at: string;
  provider: VoiceProvider;
  code: string;
  status: number;
  /** the fallback (Google) read the alert instead */
  fellBack: boolean;
};

export async function getAlertSettings(): Promise<
  AlertSettings & {
    voiceReady: boolean;
    chatReady: boolean;
    provider: VoiceProvider | null;
    fallback: boolean;
    lastVoiceFailure: VoiceFailure | null;
  }
> {
  const row = await db().appSetting.findUnique({ where: { key: SETTING } });
  const parsed = storedSchema.safeParse(row?.value);
  const saved = parsed.success ? parsed.data : DEFAULTS;
  const env = getEnv();
  const provider = env.ELEVENLABS_API_KEY ? 'elevenlabs' : env.GOOGLE_TTS_API_KEY ? 'google' : null;
  return {
    ...saved,
    elevenVoiceId: saved.elevenVoiceId ?? null,
    elevenModel: saved.elevenModel ?? DEFAULTS.elevenModel,
    voiceReady: provider !== null,
    chatReady: !!env.STREAMELEMENTS_JWT,
    provider,
    fallback: provider === 'elevenlabs' && !!env.GOOGLE_TTS_API_KEY,
    lastVoiceFailure: provider ? await lastVoiceFailure() : null,
  };
}

export async function setAlertSettings(ctx: Ctx, next: AlertSettings) {
  await db().$transaction(async (t) => {
    await t.appSetting.upsert({
      where: { key: SETTING },
      create: { key: SETTING, value: next },
      update: { value: next },
    });
    await audit(
      {
        action: 'alerts.update',
        actor: ctx.actor,
        requestId: ctx.requestId,
        targetType: 'AppSetting',
        targetId: SETTING,
        metadata: next,
      },
      t,
    );
  });
  return getAlertSettings();
}

// ── the voice ────────────────────────────────────────────────────────────────

export const TTS_TTL_SECONDS = 600;
const ttsKey = (alertId: string) => `wf:tts:${alertId}`;
const FAILURE_KEY = 'wf:tts:last-failure';
const VOICES_KEY = 'wf:tts:eleven-voices';
const TTS_URL = 'https://texttospeech.googleapis.com/v1/text:synthesize';
const ELEVEN_API = 'https://api.elevenlabs.io/v1';

/** 2550 → "25 reais e 50 centavos", 100 → "1 real", 50 → "50 centavos" (for the voice). */
export function spokenBRL(cents: number): string {
  const reais = Math.floor(cents / 100);
  const c = cents % 100;
  const r = reais ? `${reais.toLocaleString('pt-BR')} ${reais === 1 ? 'real' : 'reais'}` : '';
  const ct = c ? `${c} ${c === 1 ? 'centavo' : 'centavos'}` : '';
  return [r, ct].filter(Boolean).join(' e ');
}

type Line = {
  sponsor: string | null;
  title: string;
  /** what they paid (2026-11-16); null: an alert without an amount */
  amountCents?: number | null;
  /** a share of a campaign rather than a whole movie */
  contribution?: boolean;
};

/**
 * What the voice says: "Tia Lu patrocinou Duna com 30 reais! Que filme lindo." / "Tia Lu
 * contribuiu com 25 reais para Dark!"
 */
export function spokenLine(p: Line & { message: string | null }): string {
  const who = p.sponsor ? p.sponsor.replace(/^@/, '') : 'Alguém anônimo';
  const msg = p.message?.trim();
  const amount = p.amountCents ? spokenBRL(p.amountCents) : null;
  const what = !amount
    ? `patrocinou ${p.title}`
    : p.contribution
      ? `contribuiu com ${amount} para ${p.title}`
      : `patrocinou ${p.title} com ${amount}`;
  return `${who} ${what}!${msg ? ` ${msg}` : ''}`.slice(0, 400);
}

type VoiceChoice = Pick<AlertSettings, 'voiceName' | 'elevenVoiceId' | 'elevenModel'>;
type Attempt = { mp3: Buffer } | { code: string; status: number };

/**
 * The spoken alert as MP3 bytes, or null (no key, every provider failed or was slow). ElevenLabs
 * first when its key is set, then Google when its key is set. The last failure is remembered for
 * Admin › Overlays (also when the fallback read the alert) and cleared once the first provider
 * works again.
 */
export async function synthesize(text: string, choice: VoiceChoice): Promise<Buffer | null> {
  const env = getEnv();
  if (!text.trim()) return null;
  const tries: [VoiceProvider, () => Promise<Attempt>][] = [];
  const eleven = env.ELEVENLABS_API_KEY;
  const google = env.GOOGLE_TTS_API_KEY;
  if (eleven) tries.push(['elevenlabs', () => elevenTts(eleven, text, choice)]);
  if (google) tries.push(['google', () => googleTts(google, text, choice.voiceName)]);
  let failure: VoiceFailure | null = null;
  for (const [provider, run] of tries) {
    let r: Attempt;
    try {
      r = await run();
    } catch (err) {
      const timeout = err instanceof Error && err.name === 'TimeoutError';
      r = { code: timeout ? 'timeout' : 'network', status: 0 };
    }
    if ('mp3' in r) {
      if (failure) {
        logger.warn({ ...failure, fellBack: true }, 'tts failed, fallback used');
        await rememberVoiceFailure({ ...failure, fellBack: true });
      } else await clearVoiceFailure();
      return r.mp3;
    }
    // the first failure is the one worth reporting (the provider in use)
    failure ??= { at: new Date().toISOString(), provider, ...r, fellBack: false };
  }
  if (failure) {
    logger.warn({ ...failure }, 'tts failed');
    await rememberVoiceFailure(failure);
  }
  return null;
}

const okMp3 = (b: Buffer): Attempt =>
  b.length > 0 && b.length < 2_000_000 ? { mp3: b } : { code: 'bad_audio', status: 200 };

/** ElevenLabs' error code ("quota_exceeded", "voice_not_found", …) from an error body. */
async function elevenError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { detail?: { status?: unknown; code?: unknown } };
    const code = body.detail?.status ?? body.detail?.code;
    if (typeof code === 'string' && /^[a-z0-9_]{1,60}$/.test(code)) return code;
  } catch {
    /* not JSON */
  }
  return `http_${res.status}`;
}

async function elevenTts(key: string, text: string, choice: VoiceChoice): Promise<Attempt> {
  let voiceId = choice.elevenVoiceId;
  if (!voiceId) {
    const list = await elevenVoices();
    if (!list.ok) return { code: list.code, status: 0 };
    voiceId = list.voices[0]?.id ?? null;
    if (!voiceId) return { code: 'no_voices', status: 0 };
  }
  const res = await fetch(
    `${ELEVEN_API}/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'audio/mpeg', 'xi-api-key': key },
      body: JSON.stringify({
        text,
        model_id: choice.elevenModel,
        // only the Flash/Turbo models take a language; Multilingual reads it from the text
        ...(choice.elevenModel === 'eleven_flash_v2_5' ? { language_code: 'pt' } : {}),
      }),
      signal: AbortSignal.timeout(8_000),
    },
  );
  if (!res.ok) return { code: await elevenError(res), status: res.status };
  return okMp3(Buffer.from(await res.arrayBuffer()));
}

async function googleTts(key: string, text: string, voiceName: string): Promise<Attempt> {
  const call = (voice: Record<string, string>) =>
    fetch(TTS_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        input: { text },
        voice: { languageCode: 'pt-BR', ...voice },
        audioConfig: { audioEncoding: 'MP3', speakingRate: 1.05 },
      }),
      signal: AbortSignal.timeout(5_000),
    });
  let res = await call({ name: voiceName });
  // a voice Google retired: ask for any Brazilian female voice instead
  if (res.status === 400) res = await call({ ssmlGender: 'FEMALE' });
  if (!res.ok) return { code: `http_${res.status}`, status: res.status };
  const body = (await res.json()) as { audioContent?: unknown };
  if (typeof body.audioContent !== 'string') return { code: 'bad_audio', status: res.status };
  return okMp3(Buffer.from(body.audioContent, 'base64'));
}

export type ElevenVoice = { id: string; label: string };

const GENDER: Record<string, string> = { female: 'feminina', male: 'masculina' };

/**
 * The voices in the ElevenLabs account (premade, designed, or added from the library), for the
 * menu in Admin › Overlays. Cached 10 minutes; needs "Voices: read" on the key.
 */
export async function elevenVoices(): Promise<
  { ok: true; voices: ElevenVoice[] } | { ok: false; code: string }
> {
  const key = getEnv().ELEVENLABS_API_KEY;
  if (!key) return { ok: false, code: 'no_key' };
  try {
    const cached = await redis().get(VOICES_KEY);
    if (cached) return { ok: true, voices: JSON.parse(cached) as ElevenVoice[] };
  } catch {
    /* fetch them */
  }
  try {
    const res = await fetch(`${ELEVEN_API}/voices`, {
      headers: { 'xi-api-key': key },
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return { ok: false, code: await elevenError(res) };
    const body = (await res.json()) as { voices?: unknown };
    const voices: ElevenVoice[] = [];
    for (const v of Array.isArray(body.voices) ? body.voices : []) {
      const x = v as { voice_id?: unknown; name?: unknown; labels?: Record<string, unknown> };
      const id = elevenVoiceId.safeParse(x.voice_id);
      if (!id.success || typeof x.name !== 'string') continue;
      const extra = [
        typeof x.labels?.gender === 'string' ? (GENDER[x.labels.gender] ?? null) : null,
        typeof x.labels?.accent === 'string' ? x.labels.accent : null,
      ].filter(Boolean);
      const name = x.name.slice(0, 60);
      voices.push({ id: id.data, label: extra.length ? `${name} (${extra.join(', ')})` : name });
    }
    try {
      await redis().set(VOICES_KEY, JSON.stringify(voices), 'EX', 600);
    } catch {
      /* uncached is fine */
    }
    return { ok: true, voices };
  } catch (err) {
    return {
      ok: false,
      code: err instanceof Error && err.name === 'TimeoutError' ? 'timeout' : 'network',
    };
  }
}

async function rememberVoiceFailure(f: VoiceFailure) {
  try {
    await redis().set(FAILURE_KEY, JSON.stringify(f), 'EX', 7 * 86_400);
  } catch {
    /* best effort */
  }
}

async function clearVoiceFailure() {
  try {
    await redis().del(FAILURE_KEY);
  } catch {
    /* best effort */
  }
}

async function lastVoiceFailure(): Promise<VoiceFailure | null> {
  try {
    const raw = await redis().get(FAILURE_KEY);
    return raw ? (JSON.parse(raw) as VoiceFailure) : null;
  } catch {
    return null;
  }
}

export async function storeVoice(alertId: string, mp3: Buffer): Promise<boolean> {
  try {
    await redis().set(ttsKey(alertId), mp3, 'EX', TTS_TTL_SECONDS);
    return true;
  } catch {
    return false;
  }
}

export async function voiceOf(alertId: string): Promise<Buffer | null> {
  try {
    return await redis().getBuffer(ttsKey(alertId));
  } catch {
    return null;
  }
}

// ── the chat ─────────────────────────────────────────────────────────────────

/**
 * "Tia Lu patrocinou Duna com R$ 30,00! Muito obrigada por seu apoio 🍿🎥" — or, for a share of a
 * campaign, "Tia Lu contribuiu com R$ 25,00 para Dark! …" (the amount since 2026-11-16).
 */
export function chatLine(p: Line): string {
  const who = p.sponsor ?? 'Alguém';
  const amount = p.amountCents ? formatBRL(p.amountCents) : null;
  const what = !amount
    ? `patrocinou ${p.title}`
    : p.contribution
      ? `contribuiu com ${amount} para ${p.title}`
      : `patrocinou ${p.title} com ${amount}`;
  return chatSafe(`${who} ${what}! Muito obrigada por seu apoio 🍿🎥`);
}

/**
 * Posts one line through the StreamElements bot, once per `dedupeKey` (a webhook retried, or the
 * worker and the app both noticing the same payment, never thanks twice).
 */
export async function sayInChat(dedupeKey: string, line: string): Promise<boolean> {
  if (!getEnv().STREAMELEMENTS_JWT || !line) return false;
  try {
    const first = await redis().set(`wf:se:said:${dedupeKey}`, '1', 'EX', 86_400, 'NX');
    if (first !== 'OK') return false;
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.name : 'unknown' }, 'chat announce failed');
    return false;
  }
  return (await botSay(line)).ok;
}
