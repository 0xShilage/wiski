'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { isEpisodic } from '@/lib/catalog/kinds';
import { HeroCarousel } from '@/components/catalog/HeroCarousel';
import { IconClose } from '@/components/ui/icons';
import { AGE_LABEL, AGE_RATINGS } from '@/lib/catalog/age-rating';
import {
  DEFAULT_CAMPAIGN_DAYS,
  formatBRL,
  franchiseGoalCents,
  MANUAL_PRICE_MAX_CENTS,
  MANUAL_PRICE_MIN_CENTS,
  moviePriceCents,
  seriesGoalCents,
} from '@/lib/catalog/pricing';
import type { PublicItem } from '@/lib/catalog/types';
import { parseYoutubeId } from '@/lib/catalog/youtube';
import type { Picture } from '@/lib/media';
import type { Problem } from '@/lib/api-fetch';
import { adminFetch } from '@/lib/passkey-client';
import { MediaDrop } from './MediaDrop';
import { type WikiFill, WikidataFill } from './WikidataFill';
import {
  type AdminItem,
  type AdminListItem,
  emptyForm,
  fieldsFrom,
  type Form,
  formFrom,
  centsToReais,
  KIND_UI,
  type Kind,
  reaisToCents,
} from './types';
import type { StaffRole } from '@/lib/roles';

type Msg = { kind: 'ok' | 'err'; text: string; conflict?: boolean } | null;

const relTime = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  return `há ${Math.floor(s / 86400)} d`;
};
const chars = (s: string) => Array.from(s).length;
const NOTE: Record<string, string> = { create: 'criado', save: 'salvo' };
const noteLabel = (n: string) =>
  n.startsWith('revert:') ? `revertido para v${n.slice(7)}` : (NOTE[n] ?? n);
const WHEN = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});
/** "dom., 16/11, 20:00" */
const fmtWhen = (iso: string) => WHEN.format(new Date(iso));

/** The title's state, in one line at the top of Ações (2026-11-18). */
const STATUS_LINE: Record<AdminItem['status'], string> = {
  DRAFT: 'Rascunho: ainda não está no site',
  ACTIVE: 'No ar',
  SPONSORED: 'Patrocinado: na fila da live',
  FUNDED: 'Meta atingida: na fila da live',
  WATCHED: 'Assistido',
  ARCHIVED: 'Arquivado: fora do site e da fila',
};
/** A time as a datetime-local value in Brasília ("2026-11-16T20:00"). */
const spLocal = (ms: number) => new Date(ms - 3 * 3_600_000).toISOString().slice(0, 16);

/** The editor panel (11 §4): every field, live price/goal, trailer check, images, actions. */
export function ItemEditor({
  kind,
  item,
  newSlot,
  drafts,
  onChanged,
  onDeleted,
}: {
  kind: Kind;
  item: AdminItem | null;
  newSlot: number | null;
  role: StaffRole | 'USER';
  drafts: AdminListItem[];
  /** after any successful write: the fresh item (or null to just reload the board) */
  onChanged: (item: AdminItem | null) => void;
  onDeleted: () => void;
}) {
  const [form, setForm] = useState<Form>(() => (item ? formFrom(item) : emptyForm(newSlot)));
  const [pics, setPics] = useState<Record<'poster' | 'backdrop' | 'logo', Picture | null>>(() => ({
    poster: item?.media.poster ?? null,
    backdrop: item?.media.backdrop ?? null,
    logo: item?.media.logo ?? null,
  }));
  /** MOVIE (2026-11-14): the extra backgrounds' previews, in the order of form.extraBackdropIds */
  const [extraPics, setExtraPics] = useState<(Picture | null)[]>(
    () => item?.media.extraBackdrops ?? [],
  );
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  /** where the last message shows: next to the Ações panel or under the form (2026-11-18) */
  const [msgAt, setMsgAt] = useState<'acts' | 'form'>('form');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [goal, setGoal] = useState('');
  const [days, setDays] = useState(String(DEFAULT_CAMPAIGN_DAYS));
  const [replaceWith, setReplaceWith] = useState('');
  const [offDate, setOffDate] = useState('');
  /** "Já pago" (2026-11-02): amount and public name typed in the "No ar" panel; null = closed */
  const [paid, setPaid] = useState<{ amount: string; name: string } | null>(null);
  const preview = useRef<HTMLDialogElement>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [loadedVersion, setLoadedVersion] = useState(item?.version ?? 0);
  /** "Preencher com o Wikidata" (2026-11-15): the form before the fill (Desfazer), the item used,
   *  and the Wikipedia summary shown as a reference beside the synopsis */
  const [beforeFill, setBeforeFill] = useState<Form | null>(null);
  const [filledFrom, setFilledFrom] = useState<string | null>(null);
  const [reference, setReference] = useState<WikiFill['summary']>(null);
  /** "Agendar publicação" (2026-11-15): the date and time typed (Brasília) */
  const [when, setWhen] = useState('');
  /** "Agendar publicação" in Ações starts open when something is scheduled (or went wrong) */
  const [schedOpen, setSchedOpen] = useState(() => !!item?.publishAt || !!item?.publishError);

  // A new version from the server (save, revert, another action) replaces the form — unless the
  // moderator has unsaved edits, which are never overwritten silently. (State adjusted during
  // render, React's pattern for state derived from props.)
  if (item && item.version !== loadedVersion && !dirty) {
    setLoadedVersion(item.version);
    setForm(formFrom(item));
    setPics({ poster: item.media.poster, backdrop: item.media.backdrop, logo: item.media.logo });
    setExtraPics(item.media.extraBackdrops);
  }

  useEffect(() => {
    const d = preview.current;
    if (!d) return;
    if (previewOpen && !d.open) d.showModal();
    if (!previewOpen && d.open) d.close();
  }, [previewOpen]);

  const fid = useId();
  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setDirty(true);
  };
  const isNew = !item;
  const status = item?.status ?? 'DRAFT';
  const isDraft = status === 'DRAFT';
  const live = !isDraft && status !== 'ARCHIVED';
  const ui = KIND_UI[kind];

  const runtime = Number(form.runtimeMinutes);
  const manualCents = kind === 'MOVIE' ? reaisToCents(form.manualPrice) : null;
  const manualValid =
    manualCents === null ||
    (Number.isInteger(manualCents) &&
      manualCents >= MANUAL_PRICE_MIN_CENTS &&
      manualCents <= MANUAL_PRICE_MAX_CENTS);
  const formulaCents = useMemo(() => {
    try {
      return moviePriceCents(runtime);
    } catch {
      return null;
    }
  }, [runtime]);
  const money = useMemo(() => {
    try {
      if (kind === 'MOVIE') {
        if (manualCents !== null && manualValid)
          return { label: 'Preço manual', cents: manualCents };
        return { label: 'Preço calculado', cents: moviePriceCents(runtime) };
      }
      if (isEpisodic(kind))
        return { label: 'Meta pela fórmula', cents: seriesGoalCents(Number(form.seasonCount)) };
      const films = form.films
        .filter((f) => f.title.trim())
        .map((f) => ({ runtimeMinutes: Number(f.runtimeMinutes) }));
      return { label: 'Meta pela fórmula', cents: franchiseGoalCents(films) };
    } catch {
      return null;
    }
  }, [kind, runtime, manualCents, manualValid, form.seasonCount, form.films]);
  const ytId = form.trailer.trim() ? parseYoutubeId(form.trailer) : null;

  function applyFill(fill: WikiFill) {
    const f = fill.fields;
    const num = (n: number | null, keep: string) => (n ? String(n) : keep);
    setBeforeFill(form);
    setFilledFrom(fill.id);
    setReference(fill.summary);
    setForm((cur) => ({
      ...cur,
      title: f.title || cur.title,
      originalTitle: f.originalTitle ?? cur.originalTitle,
      year: num(f.year, cur.year),
      runtimeMinutes:
        kind === 'FRANCHISE' ? cur.runtimeMinutes : num(f.runtimeMinutes, cur.runtimeMinutes),
      ageRating: (AGE_RATINGS as readonly string[]).includes(f.ageRating ?? '')
        ? (f.ageRating as Form['ageRating'])
        : cur.ageRating,
      genres: f.genres.length ? f.genres.join(', ') : cur.genres,
      director: f.director ?? cur.director,
      cast: f.cast.length ? f.cast.join(', ') : cur.cast,
      trailer: f.trailer ? `https://youtu.be/${f.trailer}` : cur.trailer,
      ...(isEpisodic(kind)
        ? {
            seasonCount: num(f.seasonCount, cur.seasonCount),
            episodeCount: num(f.episodeCount, cur.episodeCount),
            seasonsLabel: f.seasonsLabel ?? cur.seasonsLabel,
          }
        : {}),
      films:
        kind === 'FRANCHISE' && f.franchiseEntries.length
          ? f.franchiseEntries.map((e) => ({
              title: e.title,
              year: e.year ? String(e.year) : '',
              runtimeMinutes: e.runtimeMinutes ? String(e.runtimeMinutes) : '',
            }))
          : cur.films,
      wikidataId: fill.id,
    }));
    setErrors({});
    setDirty(true);
  }

  /** "Agendar publicação": the typed Brasília time (fixed −03:00, no DST since 2019) → UTC. */
  async function schedule(at: string | null) {
    const current = at && (dirty || isNew) ? await save() : item;
    if (!current) return;
    let publishAt: string | null = null;
    if (at) {
      const d = new Date(`${at}:00-03:00`);
      if (Number.isNaN(d.getTime())) {
        setErrors({ publishAt: 'Escolha o dia e a hora.' });
        return;
      }
      publishAt = d.toISOString();
    }
    const data = await call<{ item: AdminItem }>(
      `/api/v1/admin/catalog/items/${current.id}/schedule`,
      { method: 'PUT', body: { expectedVersion: current.version, publishAt } },
      at ? 'Publicação agendada.' : 'Agendamento cancelado.',
    );
    if (data) {
      setWhen('');
      onChanged(data.item);
    }
  }

  function fail(p: Problem) {
    const fieldErrors: Record<string, string> = {};
    for (const e of p.errors ?? [])
      fieldErrors[e.path.replace(/^fields\./, '').split('.')[0]!] = e.message;
    setErrors(fieldErrors);
    setMsg({ kind: 'err', text: p.detail, conflict: p.code === 'VERSION_CONFLICT' });
  }

  async function call<T>(path: string, init: Parameters<typeof adminFetch>[1], ok: string) {
    setBusy(true);
    setMsg(null);
    setErrors({});
    const res = await adminFetch<T>(path, init);
    setBusy(false);
    if (!res.ok) {
      fail(res.problem);
      return null;
    }
    setMsg({ kind: 'ok', text: ok });
    return res.data;
  }

  /** Save; returns the fresh item (null on failure). */
  async function save(): Promise<AdminItem | null> {
    if (!manualValid) {
      setErrors({ manualPriceCents: 'De R$ 5 a R$ 2.000 (ex.: 60 ou 59,90), ou vazio.' });
      setMsg({ kind: 'err', text: 'Alguns campos estão inválidos.' });
      return null;
    }
    const fields = fieldsFrom(form, kind, isDraft);
    const data = isNew
      ? await call<{ item: AdminItem }>(
          '/api/v1/admin/catalog/items',
          {
            method: 'POST',
            body: {
              kind,
              ...fields,
              runtimeMinutes:
                kind === 'FRANCHISE'
                  ? Math.max(
                      1,
                      form.films.reduce((s, f) => s + (Number(f.runtimeMinutes) || 0), 0),
                    )
                  : Number(form.runtimeMinutes) || 0,
            },
          },
          'Rascunho criado.',
        )
      : await call<{ item: AdminItem }>(
          `/api/v1/admin/catalog/items/${item.id}`,
          { method: 'PATCH', body: { expectedVersion: item.version, fields } },
          live ? 'Alterações publicadas (no ar).' : 'Rascunho salvo.',
        );
    if (data) {
      setDirty(false);
      onChanged(data.item);
    }
    return data?.item ?? null;
  }

  async function publish() {
    const current = dirty || isNew ? await save() : item;
    if (!current) return;
    const data = await call<{ item: AdminItem }>(
      `/api/v1/admin/catalog/items/${current.id}/publish`,
      { method: 'POST', body: { expectedVersion: current.version } },
      'Publicado: o filme já aparece no carrossel.',
    );
    if (data) onChanged(data.item);
  }

  /** The goal typed in "Abrir campanha" (R$), or undefined for the formula. */
  const typedGoalCents = goal.trim() ? Math.round(Number(goal.replace(',', '.')) * 100) : undefined;

  async function openCampaign(notify = true): Promise<AdminItem | null> {
    const current = dirty || isNew ? await save() : item;
    if (!current) return null;
    const data = await call<{ item: AdminItem }>(
      `/api/v1/admin/campaigns/${current.id}/open`,
      {
        method: 'POST',
        body: {
          expectedVersion: current.version,
          days: Number(days),
          ...(typedGoalCents ? { goalCents: typedGoalCents } : {}),
        },
      },
      'Campanha aberta.',
    );
    if (data && notify) onChanged(data.item);
    return data?.item ?? null;
  }

  async function simple(
    path: string,
    body: unknown,
    ok: string,
    confirmText?: string,
  ): Promise<boolean> {
    if (confirmText && !window.confirm(confirmText)) return false;
    const data = await call<{ item?: AdminItem }>(
      path,
      { method: 'POST', ...(body === undefined ? {} : { body }) },
      ok,
    );
    if (data) onChanged(data.item ?? null);
    return !!data;
  }

  /**
   * What a "Já pago" can still add: the whole movie, what the campaign has free, or — for a series
   * or franchise still in draft (2026-11-03) — the goal its campaign would open with (typed, else
   * the formula): "Já pago" then opens the campaign and registers the payment.
   */
  const draftCampaign = isDraft && kind !== 'MOVIE';
  const draftGoalCents =
    typedGoalCents && Number.isInteger(typedGoalCents) && typedGoalCents > 0
      ? typedGoalCents
      : (money?.cents ?? null);
  // a movie (crowdfunded since 2026-12-18): what its vaquinha has free, or its whole goal while
  // nobody contributed yet (the "Já pago" opens it)
  const paidRoom = !item
    ? null
    : kind === 'MOVIE' && !item.campaign
      ? status === 'ACTIVE' && !item.reserved && item.priceCents
        ? Math.ceil(item.priceCents / 100) * 100
        : null
      : draftCampaign
        ? draftGoalCents
        : item.campaign &&
            (item.campaign.state === 'OPEN' || item.campaign.state === 'PAUSED') &&
            status === 'ACTIVE'
          ? Math.max(
              0,
              item.campaign.goalCents - item.campaign.raisedCents - item.campaign.reservedCents,
            ) || null
          : null;

  async function registerPaid() {
    if (!item || !paid || paidRoom === null) return;
    const cents = reaisToCents(paid.amount);
    const max = paidRoom;
    if (cents === null || !Number.isInteger(cents) || cents < 1 || cents > max) {
      setErrors({ paidAmount: `Informe de R$ 0,01 até ${formatBRL(max)}.` });
      return;
    }
    const question = draftCampaign
      ? `Abrir a campanha de “${item.fields.title}” com meta de ${formatBRL(paidRoom)} e registrar ${formatBRL(cents)} como já pago? ${cents === paidRoom ? 'A meta fica batida e o título entra na fila.' : 'O título entra no ar com esse valor arrecadado.'}`
      : `Registrar ${formatBRL(cents)} de contribuição para “${item.fields.title}” como já pago? ${cents === paidRoom ? 'A meta fica batida e o título entra na fila.' : 'O valor entra na vaquinha.'}`;
    if (!window.confirm(question)) return;
    // a draft series/franchise: its campaign opens first (same goal and deadline as "Abrir campanha")
    const target = draftCampaign ? await openCampaign(false) : item;
    if (!target) return;
    const done = await call(
      '/api/v1/admin/orders/manual',
      {
        method: 'POST',
        body: {
          itemId: target.id,
          amountCents: cents,
          ...(paid.name.trim() ? { sponsorName: paid.name } : {}),
          idempotencyKey: crypto.randomUUID(),
        },
      },
      'Pagamento registrado: o título entrou na fila.',
    );
    if (!done) {
      // the campaign opened but the payment wasn't registered: show the open campaign (its own
      // "Já pago" in "No ar" can retry)
      if (target !== item) onChanged(target);
      return;
    }
    setPaid(null);
    const fresh = await adminFetch<{ item: AdminItem }>(`/api/v1/admin/catalog/items/${target.id}`);
    onChanged(fresh.ok ? fresh.data.item : target);
  }

  const previewItem: PublicItem = {
    id: item?.id ?? 'preview',
    kind,
    slug: item?.slug ?? 'previa',
    slot: 1,
    title: form.title || 'Sem título',
    originalTitle: form.originalTitle || null,
    year: Number(form.year) || null,
    runtimeMinutes: runtime || 1,
    ageRating: form.ageRating || null,
    genres: form.genres
      .split(',')
      .map((g) => g.trim())
      .filter(Boolean),
    synopsis: form.synopsis,
    director: form.director || null,
    cast: [],
    seasonsLabel: form.seasonsLabel || null,
    seasonCount: Number(form.seasonCount) || null,
    episodeCount: Number(form.episodeCount) || null,
    trailerYoutubeId: ytId,
    posterTitle: kind !== 'MOVIE' || form.posterTitle,
    poster: pics.poster,
    accent: null,
    palette: [],
    parts: [],
    backdrop: pics.backdrop,
    backdrops: [pics.backdrop, ...(kind === 'MOVIE' ? extraPics : [])].filter(
      (p): p is Picture => p !== null,
    ),
    logo: pics.logo,
    state: 'ACTIVE',
    watchedAt: null,
    offStream: false,
    isNew: false,
    priceCents: kind === 'MOVIE' && money ? money.cents : null,
    manualPrice: kind === 'MOVIE' && manualCents !== null && manualValid,
    sponsorName: null,
    campaign: null,
    films: [],
  };

  const err = (k: string) =>
    errors[k] ? (
      <span className="wf-hint wf-hint--err" id={`e-${k}`}>
        {errors[k]}
      </span>
    ) : null;
  const inv = (k: string) =>
    errors[k] ? { 'aria-invalid': true as const, 'aria-describedby': `e-${k}` } : {};
  const missing = item?.missing ?? [];

  /**
   * MOVIE (2026-11-14): "Mais fundos" — up to four more backgrounds after the main one; the movie's
   * page fades between them. Each can be swapped, moved earlier or removed; a free slot adds one.
   */
  function extraBackdrops() {
    const ids = form.extraBackdropIds;
    const put = (next: string[], pics: (Picture | null)[]) => {
      set('extraBackdropIds', next);
      setExtraPics(pics);
    };
    return (
      <div className="wf-extra-backdrops" role="group" aria-labelledby={`${fid}-extras`}>
        <span id={`${fid}-extras`} className="wf-extra-backdrops__title">
          Mais fundos · até 4 (a página do filme alterna entre eles, com um esmaecer suave)
        </span>
        {!form.backdropId ? (
          <span className="wf-hint">Envie primeiro o fundo principal.</span>
        ) : (
          <div className="wf-extra-backdrops__grid">
            {ids.map((id, i) => (
              <div key={id} className="wf-extra-backdrops__slot">
                <MediaDrop
                  role="BACKDROP"
                  label={`Fundo ${i + 2}`}
                  hint="16:9, mínimo 1920×1080"
                  className="wf-drop--backdrop"
                  picture={extraPics[i] ?? null}
                  onUploaded={(nid, p) =>
                    put(
                      ids.map((x, j) => (j === i ? nid : x)),
                      ids.map((_, j) => (j === i ? p : (extraPics[j] ?? null))),
                    )
                  }
                  onClear={() =>
                    put(
                      ids.filter((_, j) => j !== i),
                      extraPics.filter((_, j) => j !== i),
                    )
                  }
                />
                {i > 0 ? (
                  <button
                    type="button"
                    className="wf-linkbtn text-xs"
                    onClick={() => {
                      const order = [...ids.keys()];
                      [order[i - 1], order[i]] = [order[i]!, order[i - 1]!];
                      put(
                        order.map((j) => ids[j]!),
                        order.map((j) => extraPics[j] ?? null),
                      );
                    }}
                  >
                    ← Antes<span className="sr-only"> (fundo {i + 2})</span>
                  </button>
                ) : null}
              </div>
            ))}
            {ids.length < 4 ? (
              <MediaDrop
                key={`add-${ids.length}`}
                role="BACKDROP"
                label="+ Adicionar fundo"
                hint="16:9, mínimo 1920×1080"
                className="wf-drop--backdrop wf-drop--add"
                picture={null}
                onUploaded={(nid, p) => {
                  if (nid === form.backdropId || ids.includes(nid)) return; // the same image again
                  put([...ids, nid], [...extraPics, p]);
                }}
                onClear={() => {}}
              />
            ) : null}
          </div>
        )}
      </div>
    );
  }

  /** The "Já pago" form (amount + public name), in "No ar" or, for a draft campaign, "Abrir campanha". */
  const paidForm =
    paid && paidRoom !== null ? (
      <div className="wf-form mt-3" role="group" aria-label="Registrar pagamento fora do site">
        <p className="full wf-hint m-0">
          Pago fora do site (Pix direto, combinado na live): o título entra na fila sem Pix, e-mail
          ou alerta.
          {kind === 'MOVIE'
            ? ''
            : draftCampaign
              ? ` A campanha abre agora com meta de ${formatBRL(paidRoom)} e prazo de ${days} dias.`
              : ` Faltam ${formatBRL(paidRoom)} na campanha.`}
        </p>
        <label className="wf-field">
          Valor recebido (R$)
          <input
            className="wf-input"
            inputMode="decimal"
            autoComplete="off"
            maxLength={12}
            value={paid.amount}
            onChange={(e) => setPaid({ ...paid, amount: e.target.value })}
            {...inv('paidAmount')}
          />
          {err('paidAmount')}
        </label>
        <label className="wf-field">
          Nome público (opcional)
          <input
            className="wf-input"
            autoComplete="off"
            maxLength={24}
            placeholder="vazio = Anônimo"
            value={paid.name}
            onChange={(e) => setPaid({ ...paid, name: e.target.value })}
          />
        </label>
        <div className="full wf-actions mt-0">
          <button
            type="button"
            className="wf-btn wf-btn--neon wf-btn--sm"
            disabled={busy}
            onClick={() => void registerPaid()}
          >
            {draftCampaign ? 'Abrir e registrar como pago' : 'Registrar como pago'}
          </button>
          <button
            type="button"
            className="wf-btn wf-btn--ghost wf-btn--sm"
            disabled={busy}
            onClick={() => setPaid(null)}
          >
            Cancelar
          </button>
        </div>
      </div>
    ) : null;

  const toast = msg ? (
    <div
      role={msg.kind === 'err' ? 'alert' : 'status'}
      className={`wf-toast wf-toast--${msg.kind}`}
    >
      {msg.text}{' '}
      {msg.conflict ? (
        <button type="button" className="wf-linkbtn" onClick={() => onChanged(null)}>
          Recarregar
        </button>
      ) : null}
    </div>
  ) : null;
  const statusLine =
    STATUS_LINE[status] + (item?.slot ? ` · vaga ${String(item.slot).padStart(2, '0')}` : '');

  return (
    <div>
      <div className="wf-editor__head">
        <h2>
          {isNew ? ui.nova : `Editar ${ui.one}`}
          {form.slot || item?.slot
            ? ` · vaga ${String(item?.slot ?? form.slot).padStart(2, '0')}`
            : ''}
        </h2>
        {item ? (
          <span className="wf-hint">
            versão {item.version} · salvo {relTime(item.updatedAt)}
            {dirty ? ' · alterações não salvas' : ''}
          </span>
        ) : null}
      </div>
      {live ? (
        <p className="wf-hint mt-2">
          Este título está no ar: salvar publica as alterações na hora (o histórico permite
          reverter).
        </p>
      ) : null}

      {/*
        Ações (2026-11-18): everything beyond editing the fields, at the top, only what applies to
        this title — with the reason when something doesn't (e.g. "fora da live" on a sponsored
        movie). The forms open in place (native <details>).
      */}
      {item ? (
        <section
          className="wf-acts"
          aria-labelledby="acoes"
          onClickCapture={() => setMsgAt('acts')}
        >
          <div className="wf-acts__head">
            <h3 id="acoes">Ações</h3>
            <span className="wf-hint">{statusLine}</span>
          </div>
          {msgAt === 'acts' ? toast : null}
          {live ? (
            <div className="wf-actions mt-0">
              {status !== 'WATCHED' &&
              item.campaign &&
              item.campaign.state !== 'FUNDED' &&
              item.campaign.state !== 'SCHEDULED' ? (
                // 2026-12-15: a series or franchise is watched only after its goal
                <span className="wf-hint">
                  Dá para marcar como assistido quando a campanha atingir a meta.
                </span>
              ) : status !== 'WATCHED' ? (
                <button
                  type="button"
                  className="wf-btn wf-btn--ghost wf-btn--sm"
                  disabled={busy}
                  onClick={() =>
                    void simple(
                      `/api/v1/admin/catalog/items/${item.id}/watched`,
                      undefined,
                      'Marcado como assistido.',
                      'Marcar como assistido na live? As avaliações serão liberadas.',
                    )
                  }
                >
                  Marcar como assistido
                </button>
              ) : (
                <button
                  type="button"
                  className="wf-btn wf-btn--ghost wf-btn--sm"
                  disabled={busy}
                  onClick={() =>
                    void simple(
                      `/api/v1/admin/catalog/items/${item.id}/unwatched`,
                      { expectedVersion: item.version },
                      'Voltou para a fila.',
                      'Desmarcar como assistido? O título volta para a fila da live (se tiver patrocínio ou meta atingida).',
                    )
                  }
                >
                  Desmarcar assistido
                </button>
              )}
              {paidRoom !== null && !paid ? (
                <button
                  type="button"
                  className="wf-btn wf-btn--ghost wf-btn--sm"
                  disabled={busy}
                  onClick={() => {
                    setErrors({});
                    setPaid({ amount: centsToReais(paidRoom), name: '' });
                  }}
                >
                  Já pago
                </button>
              ) : null}
            </div>
          ) : null}
          {live && paidRoom !== null && !paid ? (
            <p className="wf-hint m-0">
              Pago fora do site? “Já pago” registra o valor e, com a meta completa, o título entra
              na fila.
            </p>
          ) : null}
          {status === 'ARCHIVED' ? (
            <div className="wf-actions mt-0">
              <button
                type="button"
                className="wf-btn wf-btn--neon wf-btn--sm"
                disabled={busy}
                onClick={() =>
                  void simple(
                    `/api/v1/admin/catalog/items/${item.id}/restore`,
                    { expectedVersion: item.version },
                    'O título voltou.',
                    `Trazer “${item.fields.title}” de volta? Ele volta para onde estava: ${item.watchedAt ? 'Assistidos' : 'o site, na primeira vaga livre (sem vaga, fica nos rascunhos)'}.`,
                  )
                }
              >
                Trazer de volta
              </button>
              <span className="wf-hint">Para editar, traga o título de volta primeiro.</span>
            </div>
          ) : null}
          {live ? paidForm : null}
          <div className="wf-acts__list">
            {isDraft && kind === 'MOVIE' ? (
              <details
                className="wf-act"
                open={schedOpen}
                onToggle={(e) => setSchedOpen(e.currentTarget.open)}
              >
                <summary>
                  <span id="agendar" className="wf-act__title">
                    Agendar publicação
                  </span>
                  <span className="wf-act__hint">
                    {item.publishAt
                      ? `Entra no ar ${fmtWhen(item.publishAt)}`
                      : 'Entra no ar sozinho no dia e hora marcados'}
                  </span>
                </summary>
                <section aria-labelledby="agendar" className="wf-act__body">
                  {item?.publishError ? (
                    <p role="alert" className="wf-toast wf-toast--err">
                      A publicação agendada não aconteceu: {item.publishError}
                    </p>
                  ) : null}
                  {item?.publishAt ? (
                    <p className="wf-sched m-0 mt-2">
                      <span>
                        Entra no ar sozinho{' '}
                        <b className="text-lavender">{fmtWhen(item.publishAt)}</b> (horário de
                        Brasília).
                      </span>{' '}
                      <button
                        type="button"
                        className="wf-linkbtn"
                        disabled={busy}
                        onClick={() => void schedule(null)}
                      >
                        Cancelar agendamento
                      </button>
                    </p>
                  ) : (
                    <div className="wf-form mt-3">
                      <p className="full wf-hint m-0">
                        O filme precisa estar completo. Na hora marcada ele entra na vaga planejada
                        (ou na primeira livre) e aparece no carrossel.
                      </p>
                      <label className="wf-field">
                        Dia e hora (Brasília)
                        <input
                          type="datetime-local"
                          className="wf-input"
                          value={when}
                          min={spLocal(Date.now() + 3 * 60_000)}
                          max={spLocal(Date.now() + 89 * 86_400_000)}
                          onChange={(e) => setWhen(e.target.value)}
                          {...inv('publishAt')}
                        />
                        {err('publishAt')}
                      </label>
                      <div className="wf-field self-end">
                        <button
                          type="button"
                          className="wf-btn wf-btn--ghost"
                          disabled={busy || !when}
                          onClick={() => void schedule(when)}
                        >
                          Agendar
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              </details>
            ) : null}
            {isDraft && kind !== 'MOVIE' ? (
              <details className="wf-act">
                <summary>
                  <span id="abrir" className="wf-act__title">
                    Abrir campanha
                  </span>
                  <span className="wf-act__hint">
                    Publica com meta e prazo, ou registra “Já pago”
                  </span>
                </summary>
                <section aria-labelledby="abrir" className="wf-act__body">
                  <div className="wf-form">
                    <label className="wf-field">
                      Meta (R$, vazio = fórmula{money ? ` ${formatBRL(money.cents)}` : ''})
                      <input
                        className="wf-input"
                        inputMode="decimal"
                        value={goal}
                        onChange={(e) => setGoal(e.target.value)}
                      />
                    </label>
                    <label className="wf-field">
                      Prazo (dias)
                      <input
                        className="wf-input"
                        inputMode="numeric"
                        value={days}
                        onChange={(e) => setDays(e.target.value)}
                      />
                    </label>
                    <div className="full">
                      <button
                        type="button"
                        className="wf-btn wf-btn--neon"
                        disabled={busy}
                        onClick={() => void openCampaign()}
                      >
                        Abrir campanha
                      </button>
                      {paidRoom !== null && !paid ? (
                        <button
                          type="button"
                          className="wf-btn wf-btn--ghost ml-2"
                          disabled={busy}
                          onClick={() => {
                            setErrors({});
                            setPaid({ amount: centsToReais(paidRoom), name: '' });
                          }}
                        >
                          Já pago
                        </button>
                      ) : null}
                    </div>
                    {paidForm ? <div className="full">{paidForm}</div> : null}
                  </div>
                </section>
              </details>
            ) : null}
            {live ? (
              <details className="wf-act">
                <summary>
                  <span id="substituir" className="wf-act__title">
                    {status === 'WATCHED' ? 'Arquivar' : 'Tirar do ar ou substituir'}
                  </span>
                  <span className="wf-act__hint">
                    O título sai do site e não entra na fila; um rascunho pode ocupar a vaga
                  </span>
                </summary>
                <section aria-labelledby="substituir" className="wf-act__body">
                  <div className="wf-actions mt-0">
                    <select
                      className="wf-input max-w-64"
                      aria-label="Rascunho que entra na vaga"
                      value={replaceWith}
                      onChange={(e) => setReplaceWith(e.target.value)}
                    >
                      <option value="">
                        {status === 'WATCHED' ? 'Só arquivar' : 'Só tirar do ar'}
                      </option>
                      {drafts.map((d) => (
                        <option key={d.id} value={d.id}>
                          Substituir por: {d.title}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="wf-btn wf-btn--ghost wf-btn--sm"
                      disabled={busy}
                      onClick={() =>
                        void simple(
                          `/api/v1/admin/catalog/items/${item.id}/replace`,
                          { replacementId: replaceWith || null },
                          'Fora do ar: está em Arquivados.',
                          status === 'WATCHED'
                            ? `Arquivar “${item.fields.title}”? Ele continua em Assistidos.`
                            : `Tirar “${item.fields.title}” do ar? Ele sai do site e não entra na fila.${paidRoom === null ? '' : ' Para pôr na fila, cancele e use “Já pago”.'}`,
                        ).then((done) => {
                          if (done) onDeleted();
                        })
                      }
                    >
                      {replaceWith
                        ? 'Substituir'
                        : status === 'WATCHED'
                          ? 'Arquivar'
                          : 'Tirar do ar'}
                    </button>
                  </div>
                </section>
              </details>
            ) : null}
            {live && item.campaign ? (
              <div className="wf-act wf-act--static grid gap-2 text-sm">
                <p className="m-0">
                  Campanha: {formatBRL(item.campaign.raisedCents)} de{' '}
                  {formatBRL(item.campaign.goalCents)} · prazo{' '}
                  {new Intl.DateTimeFormat('pt-BR', {
                    dateStyle: 'short',
                    timeZone: 'America/Sao_Paulo',
                  }).format(new Date(item.campaign.deadlineAt))}
                  {item.campaign.extensions
                    ? ` · ${item.campaign.extensions} prorrogação(ões)`
                    : ''}
                </p>
                {item.campaign.state === 'OPEN' || item.campaign.state === 'PAUSED' ? (
                  <div className="wf-actions mt-0">
                    <button
                      type="button"
                      className="wf-btn wf-btn--ghost wf-btn--sm"
                      disabled={busy}
                      onClick={() => {
                        const d = window.prompt('Prorrogar por quantos dias?', '7');
                        if (d && /^\d{1,3}$/.test(d))
                          void simple(
                            `/api/v1/admin/campaigns/${item.id}/extend`,
                            { days: Number(d) },
                            'Prazo prorrogado (aparece no site).',
                          );
                      }}
                    >
                      Prorrogar prazo
                    </button>
                    <button
                      type="button"
                      className="wf-btn wf-btn--ghost wf-btn--sm"
                      disabled={busy}
                      onClick={() => {
                        const v = window.prompt('Nova meta em reais (menor que a atual):', '');
                        if (v && /^\d{1,7}$/.test(v))
                          void simple(
                            `/api/v1/admin/campaigns/${item.id}/goal`,
                            { goalCents: Number(v) * 100 },
                            'Meta atualizada.',
                          );
                      }}
                    >
                      Baixar meta
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
            {status !== 'WATCHED' && status !== 'ARCHIVED' ? (
              item.offStreamBlock ? (
                <div className="wf-act wf-act--static">
                  <span className="wf-act__title">Já assistiu fora da live?</span>
                  <span className="wf-act__hint">{item.offStreamBlock}</span>
                </div>
              ) : (
                <details className="wf-act">
                  <summary>
                    <span id="fora-live" className="wf-act__title">
                      Já assistiu fora da live?
                    </span>
                    <span className="wf-act__hint">Vai direto para Assistidos, sem patrocínio</span>
                  </summary>
                  <section aria-labelledby="fora-live" className="wf-act__body">
                    <p className="wf-muted m-0 text-sm">
                      {status === 'ACTIVE'
                        ? 'Tira o filme da vaga e registra direto em Assistidos, sem patrocínio. Aparece com a marca “fora da live”.'
                        : 'Registra este título direto em Assistidos, sem vaga nem patrocínio. Aparece com a marca “fora da live”.'}
                    </p>
                    <div className="wf-form mt-3">
                      <label className="wf-field">
                        Quando assistiu (opcional)
                        <input
                          type="date"
                          className="wf-input"
                          value={offDate}
                          max={new Date().toLocaleDateString('en-CA', {
                            timeZone: 'America/Sao_Paulo',
                          })}
                          onChange={(e) => setOffDate(e.target.value)}
                        />
                      </label>
                      <div className="full">
                        <button
                          type="button"
                          className="wf-btn wf-btn--ghost"
                          disabled={busy}
                          onClick={() =>
                            void simple(
                              `/api/v1/admin/catalog/items/${item.id}/watched-offstream`,
                              { expectedVersion: item.version, watchedOn: offDate || null },
                              'Registrado em Assistidos (fora da live).',
                              status === 'ACTIVE'
                                ? `Registrar “${item.fields.title}” como assistido fora da live? Ele sai da vaga e vai direto para Assistidos.`
                                : `Registrar “${item.fields.title}” como assistido fora da live? Vai direto para Assistidos.`,
                            )
                          }
                        >
                          Registrar como assistido
                        </button>
                      </div>
                    </div>
                  </section>
                </details>
              )
            ) : null}
            {isDraft && !item.publishedAt ? (
              <div className="wf-act wf-act--static">
                <button
                  type="button"
                  className="wf-linkbtn"
                  onClick={async () => {
                    if (!window.confirm('Excluir este rascunho?')) return;
                    const res = await adminFetch(`/api/v1/admin/catalog/items/${item.id}`, {
                      method: 'DELETE',
                    });
                    if (res.ok) onDeleted();
                    else fail(res.problem);
                  }}
                >
                  Excluir rascunho
                </button>
              </div>
            ) : null}
          </div>
        </section>
      ) : (
        <p className="wf-hint mt-3">
          Salve o rascunho para ver as ações: agendar a publicação, registrar como assistido fora da
          live e outras.
        </p>
      )}

      {isDraft ? (
        <WikidataFill
          kind={kind}
          initialQuery={form.title}
          filledId={filledFrom}
          onFill={applyFill}
          onUndo={
            beforeFill
              ? () => {
                  setForm(beforeFill);
                  setBeforeFill(null);
                  setFilledFrom(null);
                  setReference(null);
                }
              : null
          }
        />
      ) : null}

      <form
        onClickCapture={() => setMsgAt('form')}
        className="wf-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        noValidate
      >
        <label className="wf-field full">
          Título
          <input
            className="wf-input"
            value={form.title}
            maxLength={120}
            required
            onChange={(e) => set('title', e.target.value)}
            {...inv('title')}
          />
          {err('title')}
        </label>
        <label className="wf-field">
          Título original
          <input
            className="wf-input"
            value={form.originalTitle}
            maxLength={120}
            onChange={(e) => set('originalTitle', e.target.value)}
          />
        </label>
        <label className="wf-field">
          Ano
          <input
            className="wf-input"
            inputMode="numeric"
            value={form.year}
            maxLength={4}
            onChange={(e) => set('year', e.target.value)}
            {...inv('year')}
          />
          {err('year')}
        </label>
        {kind !== 'FRANCHISE' ? (
          <label className="wf-field">
            {kind === 'MOVIE' ? 'Duração (minutos)' : 'Duração total (minutos)'}
            <input
              className="wf-input"
              inputMode="numeric"
              value={form.runtimeMinutes}
              maxLength={5}
              onChange={(e) => set('runtimeMinutes', e.target.value)}
              {...inv('runtimeMinutes')}
            />
            {err('runtimeMinutes')}
          </label>
        ) : null}
        <label className="wf-field">
          Classificação indicativa
          <select
            className="wf-input"
            value={form.ageRating}
            onChange={(e) => set('ageRating', e.target.value as Form['ageRating'])}
            {...inv('ageRating')}
          >
            <option value="">Escolha…</option>
            {AGE_RATINGS.map((r) => (
              <option key={r} value={r}>
                {r === 'L' ? 'L — livre' : `${AGE_LABEL[r]} anos`}
              </option>
            ))}
          </select>
          {err('ageRating')}
        </label>
        {kind === 'MOVIE' ? (
          <label className="wf-field">
            Preço manual (R$)
            <input
              inputMode="decimal"
              autoComplete="off"
              maxLength={12}
              placeholder={
                formulaCents ? `vazio = ${formatBRL(formulaCents)}` : 'vazio = automático'
              }
              value={form.manualPrice}
              onChange={(e) => set('manualPrice', e.target.value)}
              aria-describedby={`${fid}-mp`}
              {...inv('manualPriceCents')}
            />
            <span className="wf-hint" id={`${fid}-mp`}>
              Substitui o preço pela duração. Vazio = automático.
            </span>
            {err('manualPriceCents')}
          </label>
        ) : null}
        {money ? (
          <p className="full m-0 text-sm" aria-live="polite">
            {money.label}: <b className="text-lavender">{formatBRL(money.cents)}</b>
          </p>
        ) : null}

        {isEpisodic(kind) ? (
          <>
            <label className="wf-field">
              Temporadas incluídas
              <input
                className="wf-input"
                value={form.seasonsLabel}
                maxLength={60}
                placeholder="Temporadas 1–3"
                onChange={(e) => set('seasonsLabel', e.target.value)}
                {...inv('seasonsLabel')}
              />
              {err('seasonsLabel')}
            </label>
            <label className="wf-field">
              Nº de temporadas (meta)
              <input
                className="wf-input"
                inputMode="numeric"
                value={form.seasonCount}
                maxLength={3}
                onChange={(e) => set('seasonCount', e.target.value)}
                {...inv('seasonCount')}
              />
              {err('seasonCount')}
            </label>
            <label className="wf-field">
              Episódios
              <input
                className="wf-input"
                inputMode="numeric"
                value={form.episodeCount}
                maxLength={5}
                onChange={(e) => set('episodeCount', e.target.value)}
              />
            </label>
          </>
        ) : null}

        {kind === 'FRANCHISE' ? (
          <fieldset className="wf-field full m-0 border-0 p-0">
            <legend className="mb-2">
              Filmes da franquia (meta = soma do preço de cada filme)
            </legend>
            <ol className="wf-films-edit m-0 list-none p-0">
              {form.films.map((f, i) => (
                <li key={i}>
                  <input
                    className="wf-input"
                    aria-label={`Filme ${i + 1}: título`}
                    value={f.title}
                    maxLength={120}
                    onChange={(e) =>
                      set(
                        'films',
                        form.films.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)),
                      )
                    }
                  />
                  <input
                    className="wf-input"
                    aria-label={`Filme ${i + 1}: ano`}
                    inputMode="numeric"
                    placeholder="Ano"
                    value={f.year}
                    maxLength={4}
                    onChange={(e) =>
                      set(
                        'films',
                        form.films.map((x, j) => (j === i ? { ...x, year: e.target.value } : x)),
                      )
                    }
                  />
                  <input
                    className="wf-input"
                    aria-label={`Filme ${i + 1}: duração em minutos`}
                    inputMode="numeric"
                    placeholder="min"
                    value={f.runtimeMinutes}
                    maxLength={3}
                    onChange={(e) =>
                      set(
                        'films',
                        form.films.map((x, j) =>
                          j === i ? { ...x, runtimeMinutes: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <button
                    type="button"
                    className="wf-linkbtn"
                    onClick={() =>
                      set(
                        'films',
                        form.films.filter((_, j) => j !== i),
                      )
                    }
                  >
                    Remover<span className="sr-only"> filme {i + 1}</span>
                  </button>
                </li>
              ))}
            </ol>
            <button
              type="button"
              className="wf-btn wf-btn--ghost wf-btn--sm mt-2 justify-self-start"
              onClick={() =>
                set('films', [...form.films, { title: '', year: '', runtimeMinutes: '' }])
              }
            >
              + Adicionar filme
            </button>
            {err('franchiseEntries')}
          </fieldset>
        ) : null}

        <label className="wf-field full">
          Gêneros (separados por vírgula)
          <input
            className="wf-input"
            value={form.genres}
            placeholder="Ficção científica, Aventura"
            onChange={(e) => set('genres', e.target.value)}
            {...inv('genres')}
          />
          {err('genres')}
        </label>
        <label className="wf-field full">
          <span className="wf-field__row">
            <span>Sinopse</span>
            <span
              aria-live="polite"
              className={chars(form.synopsis) > 600 ? 'wf-hint--err' : 'wf-hint'}
            >
              {chars(form.synopsis)} / 600
            </span>
          </span>
          <textarea
            className="wf-input"
            value={form.synopsis}
            rows={4}
            onChange={(e) => set('synopsis', e.target.value)}
            {...inv('synopsis')}
          />
          {err('synopsis')}
        </label>
        {reference ? (
          <aside className="wf-wd-ref full" aria-label="Resumo da Wikipédia (referência)">
            <p className="wf-wd-ref__label">
              Resumo da Wikipédia — só para consulta: escreva a sinopse com suas palavras (o texto
              da Wikipédia tem licença CC BY-SA).
            </p>
            <p className="wf-wd-ref__text">{reference.text}</p>
            <a
              className="wf-linkbtn text-xs"
              href={reference.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir na Wikipédia
            </a>
          </aside>
        ) : null}
        <label className="wf-field">
          Direção
          <input
            className="wf-input"
            value={form.director}
            maxLength={160}
            onChange={(e) => set('director', e.target.value)}
          />
        </label>
        <label className="wf-field">
          Elenco principal (vírgulas)
          <input
            className="wf-input"
            value={form.cast}
            onChange={(e) => set('cast', e.target.value)}
            {...inv('cast')}
          />
          {err('cast')}
        </label>
        <label className="wf-field full">
          Trailer (link do YouTube)
          <input
            className={`wf-input ${ytId ? 'is-valid' : ''}`}
            value={form.trailer}
            maxLength={300}
            placeholder="https://youtu.be/…"
            onChange={(e) => set('trailer', e.target.value)}
            aria-invalid={form.trailer.trim() && !ytId ? true : undefined}
            aria-describedby="trailer-hint"
          />
          <span
            id="trailer-hint"
            className={`wf-hint ${form.trailer.trim() ? (ytId ? 'wf-hint--ok' : 'wf-hint--err') : ''}`}
          >
            {!form.trailer.trim()
              ? 'Opcional. Só o ID do vídeo é guardado.'
              : ytId
                ? `✓ ID válido (${ytId}) · o player só carrega quando o visitante clica`
                : 'Link do YouTube inválido.'}
          </span>
        </label>
        {isDraft ? (
          <label className="wf-field">
            Vaga planejada
            <input
              className="wf-input"
              inputMode="numeric"
              value={form.slot}
              maxLength={2}
              onChange={(e) => set('slot', e.target.value)}
              {...inv('slot')}
            />
            {err('slot')}
          </label>
        ) : null}

        <div className="wf-field full">
          <span>
            Imagens · JPEG, PNG, WebP ou AVIF (SVG não é aceito); imagens grandes são reduzidas
            automaticamente
          </span>
          <div className="wf-drops">
            <div className="wf-drop-col">
              <MediaDrop
                role="POSTER"
                label="Pôster 2:3"
                hint="mínimo 600×900"
                className="wf-drop--poster"
                picture={pics.poster}
                onUploaded={(id, p) => {
                  set('posterId', id);
                  setPics((x) => ({ ...x, poster: p }));
                }}
                onClear={() => {
                  set('posterId', null);
                  setPics((x) => ({ ...x, poster: null }));
                }}
              />
              {kind === 'MOVIE' ? (
                <label className="wf-check" htmlFor={`${fid}-ptitle`}>
                  <input
                    id={`${fid}-ptitle`}
                    type="checkbox"
                    checked={form.posterTitle}
                    onChange={(e) => set('posterTitle', e.target.checked)}
                    aria-describedby={`${fid}-ptitle-hint`}
                  />
                  <span>Adicionar texto?</span>
                </label>
              ) : null}
              {kind === 'MOVIE' ? (
                <small id={`${fid}-ptitle-hint`} className="wf-hint">
                  {form.posterTitle
                    ? 'O nome aparece sobre o pôster no carrossel.'
                    : 'Sem texto: o pôster já traz o título.'}
                </small>
              ) : null}
            </div>
            <MediaDrop
              role="BACKDROP"
              label="Fundo 16:9 · mín. 1920×1080"
              hint="mínimo 1920×1080"
              className="wf-drop--backdrop"
              picture={pics.backdrop}
              onUploaded={(id, p) => {
                set('backdropId', id);
                setPics((x) => ({ ...x, backdrop: p }));
              }}
              onClear={() => {
                set('backdropId', null);
                setPics((x) => ({ ...x, backdrop: null }));
              }}
            />
            <MediaDrop
              role="LOGO"
              label="Logo do título (PNG transparente, opcional)"
              hint="mínimo 480 px de largura, com transparência"
              className="wf-drop--logo"
              picture={pics.logo}
              onUploaded={(id, p) => {
                set('logoId', id);
                setPics((x) => ({ ...x, logo: p }));
              }}
              onClear={() => {
                set('logoId', null);
                setPics((x) => ({ ...x, logo: null }));
              }}
            />
          </div>
          {kind === 'MOVIE' ? extraBackdrops() : null}
          {err('posterId') ?? err('backdropId') ?? err('extraBackdropIds') ?? err('logoId')}
          <span className="wf-hint">
            Toda imagem é reconvertida no servidor e os metadados (EXIF/GPS) são removidos.
          </span>
        </div>

        {isDraft && missing.length && !dirty ? (
          <p className="full wf-hint">
            Falta para publicar:{' '}
            {missing.map((m) => m.message.replace(/\.$/, '').toLowerCase()).join(' · ')}.
          </p>
        ) : null}

        <div className="wf-actions full">
          <button
            type="button"
            className="wf-btn wf-btn--ghost"
            onClick={() => setPreviewOpen(true)}
          >
            Ver como visitante
          </button>
          {status === 'ARCHIVED' ? null : (
            <button type="submit" className="wf-btn wf-btn--ghost" disabled={busy}>
              {live ? 'Salvar alterações' : 'Salvar rascunho'}
            </button>
          )}
          {isDraft && kind === 'MOVIE' ? (
            <button
              type="button"
              className="wf-btn wf-btn--neon"
              disabled={busy}
              onClick={() => void publish()}
            >
              Publicar
            </button>
          ) : null}
        </div>
      </form>

      {msgAt === 'form' ? toast : null}

      {item?.revisions.length ? (
        <section className="wf-history" aria-labelledby="historico">
          <h3 id="historico" className="text-base font-semibold">
            Histórico
          </h3>
          <ol>
            {item.revisions.map((r) => (
              <li key={r.version}>
                <span>
                  v{r.version} ·{' '}
                  {new Intl.DateTimeFormat('pt-BR', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                    timeZone: 'America/Sao_Paulo',
                  }).format(new Date(r.createdAt))}{' '}
                  · {r.editor} · {noteLabel(r.note)}
                </span>
                {r.version !== item.version ? (
                  <button
                    type="button"
                    className="wf-linkbtn"
                    disabled={busy}
                    onClick={() =>
                      void simple(
                        `/api/v1/admin/catalog/items/${item.id}/revert`,
                        { expectedVersion: item.version, toVersion: r.version },
                        `Revertido para a versão ${r.version}.`,
                        `Reverter o conteúdo para a versão ${r.version}? (cria uma nova versão)`,
                      )
                    }
                  >
                    Reverter<span className="sr-only"> para a versão {r.version}</span>
                  </button>
                ) : (
                  <span className="wf-hint">atual</span>
                )}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <dialog
        ref={preview}
        className="wf-preview"
        data-tema="escuro"
        aria-label="Prévia: como o visitante vê"
        onClose={() => setPreviewOpen(false)}
      >
        <div className="wf-preview__bar">
          <button
            type="button"
            className="wf-btn wf-btn--ghost wf-btn--sm"
            onClick={() => setPreviewOpen(false)}
          >
            Fechar prévia <IconClose />
          </button>
        </div>
        {previewOpen ? <HeroCarousel items={[previewItem]} label="Prévia" preview /> : null}
      </dialog>
    </div>
  );
}
