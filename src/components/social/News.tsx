'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { IconClose } from '@/components/ui/icons';
import { QuickAdd } from '@/components/panel/bits';
import { ColorBar, Dot, Empty, NoticeLine, useColors } from '@/components/panel/Colors';
import { EditDialog, F } from '@/components/panel/EditDialog';
import { useNotice, usePrefs, useRecords } from '@/components/panel/records';
import { NEWS_SOURCES, SUBREDDITS } from '@/lib/feeds/sources';
import type { FeedView, Headline } from '@/lib/feeds/types';
import { diffDays, nearDay, today } from '@/lib/panel/days';
import type { PersonalPrefs } from '@/lib/personal/schema';
import { CASE_CHECKS, CASE_KINDS, PLACES, type CaseKind, type PlaceId } from '@/lib/social/options';
import type { SocialData, SocialRecord } from '@/lib/social/schema';
import { caseHooks } from '@/lib/social/templates';
import { FeedStamp, RefreshButton, useFeeds } from './feed-bits';

type Case = SocialRecord<'case'>;
type CaseData = SocialData<'case'>;
const PERIODS = [
  [1, 'Hoje'],
  [7, '7 dias'],
  [30, '30 dias'],
] as const;
const kindLabel = (k: CaseKind) => CASE_KINDS.find((x) => x.id === k)!.label;
const placeLabel = (p: PlaceId) => PLACES.find((x) => x.id === p)!.label;
const sourceLabel = (id: string) => NEWS_SOURCES.find((s) => s.id === id)?.label ?? id;

/** One from Brazil, one from the world, and so on: half and half while both have cases. */
function halves(list: Headline[]): Headline[] {
  const br = list.filter((h) => h.place === 'brasil');
  const out = list.filter((h) => h.place === 'mundo');
  return Array.from({ length: Math.max(br.length, out.length) }, (_, i) => [br[i], out[i]])
    .flat()
    .filter((h) => h !== undefined);
}

/** "https://www.reddit.com/r/UnresolvedMysteries/comments/1abc/the_lost_hiker/" → a title */
function titleFromLink(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return null;
    const slug = u.pathname.split('/').filter(Boolean).at(-1) ?? '';
    const text = decodeURIComponent(slug)
      .replace(/\.\w{2,5}$/, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    const title = /\p{L}{3}/u.test(text) ? text : u.hostname.replace(/^www\./, '');
    return `${title.charAt(0).toUpperCase()}${title.slice(1)}`.slice(0, 200);
  } catch {
    return null;
  }
}

export function News({
  now,
  prefs: initialPrefs,
  cases: initialCases,
  watch: initialWatch,
  off: initialOff,
  feed,
  openId,
}: {
  now: string;
  prefs: PersonalPrefs;
  cases: Case[];
  watch: SocialRecord<'watch'>[];
  off: SocialRecord<'source'>[];
  feed: FeedView<'cases'>;
  openId: string | null;
}) {
  const router = useRouter();
  const { page, setPage } = usePrefs(initialPrefs, 'noticias');
  const { notice, say, fail } = useNotice();
  const { feeds, busy, refresh } = useFeeds({ cases: feed }, fail);
  const cases = useRecords<CaseData>('social/case', initialCases, fail);
  const watch = useRecords<SocialData<'watch'>>('social/watch', initialWatch, fail);
  const off = useRecords<SocialData<'source'>>('social/source', initialOff, fail);
  const posts = useRecords<SocialData<'post'>>('social/post', [], fail);
  const [days, setDays] = useState<number>(7);
  const [kind, setKind] = useState<CaseKind | null>(null);
  const [place, setPlace] = useState<PlaceId | null>(null);
  const [tab, setTab] = useState<'novas' | 'casos'>(openId ? 'casos' : 'novas');
  const [openCase, setOpenCase] = useState<string | null>(openId);
  const [more, setMore] = useState(20);
  const [edit, setEdit] = useState<CaseData | null>(null);
  const noMinors = !!page.hidden?.includes('menores');
  const colors = useColors(
    [
      { id: 'tipo', label: 'Tipo', values: [...CASE_KINDS] },
      { id: 'lugar', label: 'Lugar', values: [...PLACES] },
      {
        id: 'fonte',
        label: 'Fonte',
        values: NEWS_SOURCES.map((s) => ({ id: s.id, label: s.label })),
      },
    ],
    page,
    setPage,
  );

  const all = feeds.cases.data?.items ?? [];
  const passes = (h: { kind: CaseKind | null; place: PlaceId; minor: boolean }) =>
    (!kind || h.kind === kind) && (!place || h.place === place) && !(noMinors && h.minor);
  const fresh = all.filter(
    (h) => passes(h) && (h.source === 'fbi' || diffDays(today(new Date(h.at)), now) < days),
  );
  const shown = place ? fresh : halves(fresh);
  const saved = [...cases.list].reverse().filter((c) => passes(c.data));
  const followed = new Set(cases.list.flatMap((c) => c.data.sources.map((s) => s.url)));
  const open = cases.list.find((c) => c.id === openCase);
  const painted = cases.list.filter((c) => c.data.color);
  const item = (c: Case) => ({
    color: c.data.color,
    tags: { tipo: c.data.kind, lugar: c.data.place, fonte: null },
  });

  const headline = (h: Headline) => ({
    key: h.url,
    tags: { tipo: h.kind, lugar: h.place, fonte: h.source },
  });

  async function follow(h: Headline) {
    const c = await cases.add({
      title: h.title,
      place: h.place,
      kind: h.kind ?? 'misterio',
      summary: h.text,
      minor: h.minor,
      sources: [{ title: `${sourceLabel(h.source)}: ${h.title}`.slice(0, 200), url: h.url }],
    });
    if (c) {
      setOpenCase(c.id);
      setTab('casos');
      say('Caso guardado.');
    }
  }
  async function makeVideo(c: Case) {
    const p = await posts.add({
      title: c.data.title.slice(0, 120),
      format: 'curto',
      stage: 'gravar',
      networks: ['instagram', 'tiktok', 'youtube'],
      hook: caseHooks(c.data.title, true)[0]!.text.slice(0, 200),
      script: [c.data.summary, c.data.timeline].filter(Boolean).join('\n\n').slice(0, 6000),
      caption: `Fontes: ${c.data.sources.map((s) => s.title.split(':')[0]).join(', ')}`.slice(
        0,
        2200,
      ),
      hashtags: '#casoreal #truecrimebrasil',
      caseId: c.id,
    });
    if (!p) return;
    await cases.change(c.id, { status: 'video' });
    router.push(`/admin/criar-post?post=${p.id}`);
  }

  return (
    <>
      <div className="wf-bar">
        <p className="wf-muted">
          Homicídios, desaparecimentos e mistérios que podem virar vídeo, metade do Brasil e metade
          do mundo.
        </p>
        <div className="wf-bar__end">
          <FeedStamp view={feeds.cases} />
          <RefreshButton busy={busy} onClick={() => void refresh(['cases'])} />
        </div>
      </div>
      <ColorBar
        colors={colors}
        painted={painted.length}
        onClear={() => painted.forEach((c) => void cases.change(c.id, { color: null }))}
      />
      <NoticeLine notice={notice} />
      <div className="wf-bar wf-filters">
        <div className="wf-pick" role="group" aria-label="Mostrar">
          <button type="button" aria-pressed={tab === 'novas'} onClick={() => setTab('novas')}>
            Manchetes
          </button>
          <button type="button" aria-pressed={tab === 'casos'} onClick={() => setTab('casos')}>
            Meus casos ({cases.list.length})
          </button>
        </div>
        {tab === 'novas' ? (
          <div className="wf-pick" role="group" aria-label="Período">
            {PERIODS.map(([d, label]) => (
              <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}>
                {label}
              </button>
            ))}
          </div>
        ) : null}
        <div className="wf-achips" role="group" aria-label="Tipo e lugar">
          {CASE_KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              aria-pressed={kind === k.id}
              onClick={() => setKind(kind === k.id ? null : k.id)}
            >
              {k.label}
            </button>
          ))}
          {PLACES.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={place === p.id}
              onClick={() => setPlace(place === p.id ? null : p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <label className="wf-f--check">
          <input
            type="checkbox"
            checked={noMinors}
            onChange={(e) => setPage({ hidden: e.target.checked ? ['menores'] : [] })}
          />
          Esconder casos com menores
        </label>
      </div>

      <div className="wf-split2">
        <div className="wf-stack">
          {tab === 'novas' ? (
            <section aria-label="Manchetes" className="wf-stack">
              {shown.length ? (
                <ul className="wf-cases">
                  {shown.slice(0, more).map((h) => (
                    <li key={h.url} data-cor={colors.colorOf(headline(h))}>
                      {colors.manual ? (
                        <Dot colors={colors} item={headline(h)} name={h.title} />
                      ) : null}
                      <div>
                        <a href={h.url} target="_blank" rel="noopener noreferrer">
                          {h.title}
                        </a>
                        <small>
                          {[
                            sourceLabel(h.source),
                            h.source === 'fbi'
                              ? 'caso aberto'
                              : nearDay(today(new Date(h.at)), now),
                            placeLabel(h.place),
                            h.kind ? kindLabel(h.kind).toLowerCase() : null,
                            h.minor ? 'envolve menor de idade' : null,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </small>
                      </div>
                      {followed.has(h.url) ? (
                        <span className="wf-muted text-sm">Guardado</span>
                      ) : (
                        <button
                          type="button"
                          className="wf-btn wf-btn--ghost wf-btn--sm"
                          disabled={cases.busy}
                          onClick={() => void follow(h)}
                        >
                          Guardar<span className="sr-only">: {h.title}</span>
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>
                  {all.length
                    ? 'Nenhum caso com esses filtros. Aumente o período ou mostre todos os lugares.'
                    : 'Nenhuma manchete ainda. O painel busca a cada meia hora, ou use “Buscar agora”.'}
                </Empty>
              )}
              {shown.length > more ? (
                <button type="button" className="wf-linkbtn" onClick={() => setMore(more + 30)}>
                  Mostrar mais
                </button>
              ) : null}
            </section>
          ) : saved.length ? (
            <ul className="wf-cases" aria-label="Meus casos">
              {saved.map((c) => (
                <li key={c.id} data-cor={colors.colorOf(item(c))}>
                  <button
                    type="button"
                    className="wf-lines__name"
                    aria-pressed={openCase === c.id}
                    onClick={() => {
                      if (colors.manual) {
                        void cases.change(c.id, {
                          color: c.data.color === colors.tint ? null : colors.tint,
                        });
                      } else setOpenCase(c.id);
                    }}
                  >
                    {c.data.title}
                    <small>
                      {kindLabel(c.data.kind)}, {placeLabel(c.data.place)}, {c.data.checks.length}{' '}
                      de {CASE_CHECKS.length} conferidos
                      {c.data.status === 'video' ? ', já virou vídeo' : ''}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Guarde uma manchete, ou cole o link de um caso que você achou.</Empty>
          )}
        </div>

        <div className="wf-stack">
          {open ? (
            <section className="wf-block" aria-label="Caso aberto">
              <div className="wf-block__head">
                <h2>{open.data.title}</h2>
                <Dot
                  colors={colors}
                  item={item(open)}
                  name={open.data.title}
                  onPaint={(color) => void cases.change(open.id, { color })}
                />
              </div>
              {open.data.minor ? (
                <p className="wf-warnbox">
                  Este caso envolve menor de idade. Não mostre nome, rosto nem escola.
                </p>
              ) : null}
              {open.data.summary ? <p className="wf-pre">{open.data.summary}</p> : null}
              {open.data.timeline ? (
                <>
                  <h3>O que aconteceu</h3>
                  <ul className="wf-timeline">
                    {open.data.timeline
                      .split('\n')
                      .filter((l) => l.trim())
                      .map((l, i) => (
                        <li key={i}>{l}</li>
                      ))}
                  </ul>
                </>
              ) : null}
              <h3>Fontes</h3>
              {open.data.sources.length ? (
                <ul className="wf-links2">
                  {open.data.sources.map((s) => (
                    <li key={s.url}>
                      <a href={s.url} target="_blank" rel="noopener noreferrer">
                        {s.title}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Nenhuma fonte ainda.</Empty>
              )}
              <h3>Um caso, três vídeos</h3>
              <ul className="wf-lines wf-lines--tight">
                {caseHooks(open.data.title, true).map((x) => (
                  <li key={x.network}>
                    <span className="wf-lines__name">
                      {x.network}, {x.time}
                      <small>“{x.text}”</small>
                    </span>
                  </li>
                ))}
              </ul>
              <fieldset className="wf-checks">
                <legend>Antes de gravar</legend>
                {CASE_CHECKS.map((k) => (
                  <label key={k.id}>
                    <input
                      type="checkbox"
                      checked={open.data.checks.includes(k.id)}
                      onChange={(e) =>
                        void cases.change(open.id, {
                          checks: e.target.checked
                            ? [...open.data.checks, k.id]
                            : open.data.checks.filter((x) => x !== k.id),
                        })
                      }
                    />
                    {k.label}
                  </label>
                ))}
              </fieldset>
              <div className="wf-block__acts">
                <button
                  type="button"
                  className="wf-btn wf-btn--neon wf-btn--sm"
                  disabled={posts.busy}
                  onClick={() => void makeVideo(open)}
                >
                  Fazer vídeo
                </button>
                <button
                  type="button"
                  className="wf-btn wf-btn--ghost wf-btn--sm"
                  onClick={() => setEdit(open.data)}
                >
                  Editar o caso
                </button>
              </div>
            </section>
          ) : null}

          <section className="wf-block">
            <div className="wf-block__head">
              <h2>Casos do Reddit</h2>
            </div>
            <p className="wf-muted text-sm">
              O Reddit não deixa o site ler os posts sozinho. Abra o que mais subiu na semana e cole
              aqui o link do caso que gostou.
            </p>
            <ul className="wf-chiplinks">
              {SUBREDDITS.map((s) => (
                <li key={s}>
                  <a
                    href={`https://www.reddit.com/r/${s}/top/?t=week`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    r/{s}
                  </a>
                </li>
              ))}
            </ul>
            <QuickAdd
              label="Link de um caso"
              placeholder="https://www.reddit.com/r/…"
              max={500}
              onAdd={async (url) => {
                const title = titleFromLink(url);
                if (!title) {
                  fail('Cole o endereço inteiro, começando com https://');
                  return false;
                }
                const reddit = /(?:^|\.)reddit\.com$/.test(new URL(url).hostname);
                const c = await cases.add({
                  title,
                  place: 'mundo',
                  kind: 'misterio',
                  sources: [{ title: reddit ? `Reddit: ${title}`.slice(0, 200) : title, url }],
                });
                if (c) {
                  setOpenCase(c.id);
                  setTab('casos');
                  setEdit(c.data);
                }
                return !!c;
              }}
            />
          </section>

          <section className="wf-block">
            <div className="wf-block__head">
              <h2>Acompanhar sempre</h2>
            </div>
            <p className="wf-muted text-sm">
              Uma manchete com estas palavras entra na lista, mesmo que não fale em crime.
            </p>
            {watch.list.length ? (
              <ul className="wf-chiplinks">
                {watch.list.map((w) => (
                  <li key={w.id}>
                    <button
                      type="button"
                      aria-label={`Parar de acompanhar ${w.data.title}`}
                      onClick={() => void watch.remove(w.id)}
                    >
                      {w.data.title}
                      <IconClose className="wf-ico" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <QuickAdd
              label="Novo assunto"
              placeholder="pessoa sem identificação"
              max={60}
              onAdd={async (title) => !!(await watch.add({ title }))}
            />
          </section>

          <section className="wf-block">
            <fieldset className="wf-checks">
              <legend>De onde vêm os casos</legend>
              {NEWS_SOURCES.map((s) => {
                const row = off.list.find((o) => o.data.source === s.id);
                const state = feeds.cases.data?.sources.find((x) => x.id === s.id);
                return (
                  <label key={s.id}>
                    <input
                      type="checkbox"
                      checked={!row}
                      onChange={() =>
                        row ? void off.remove(row.id) : void off.add({ source: s.id })
                      }
                    />
                    <span>
                      {s.label}
                      <small>
                        {s.note}
                        {state && !state.ok && !row ? '. Não respondeu na última busca' : ''}
                      </small>
                    </span>
                  </label>
                );
              })}
            </fieldset>
            <a
              className="wf-linkbtn"
              href="https://www.gov.br/pt-br/servicos/consultar-pessoa-desaparecida"
              target="_blank"
              rel="noopener noreferrer"
            >
              Consultar pessoas desaparecidas no gov.br
            </a>
          </section>
        </div>
      </div>

      {edit && open ? (
        <EditDialog
          title="Caso"
          onClose={() => setEdit(null)}
          onDelete={async () => {
            const ok = await cases.remove(open.id);
            if (ok) setOpenCase(null);
            return ok;
          }}
          onSave={async () => {
            if (!edit.title.trim()) return 'Dê um nome ao caso.';
            const sources = edit.sources.filter((s) => s.url.trim());
            if (sources.some((s) => !/^https:\/\/\S+\.\S+/.test(s.url))) {
              return 'O endereço de cada fonte começa com https://';
            }
            return cases.change(open.id, {
              ...edit,
              title: edit.title.trim(),
              sources: sources.map((s) => ({
                url: s.url.trim(),
                title: s.title.trim() || new URL(s.url).hostname.replace(/^www\./, ''),
              })),
            });
          }}
        >
          <F label="Nome do caso" wide>
            <input
              className="wf-input"
              autoFocus
              maxLength={200}
              value={edit.title}
              onChange={(e) => setEdit({ ...edit, title: e.target.value })}
            />
          </F>
          <F label="Tipo">
            <select
              className="wf-input"
              value={edit.kind}
              onChange={(e) => setEdit({ ...edit, kind: e.target.value as CaseKind })}
            >
              {CASE_KINDS.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.label}
                </option>
              ))}
            </select>
          </F>
          <F label="Lugar">
            <select
              className="wf-input"
              value={edit.place}
              onChange={(e) => setEdit({ ...edit, place: e.target.value as PlaceId })}
            >
              {PLACES.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.label}
                </option>
              ))}
            </select>
          </F>
          <F label="Resumo" wide>
            <textarea
              className="wf-input"
              rows={4}
              maxLength={2000}
              value={edit.summary}
              onChange={(e) => setEdit({ ...edit, summary: e.target.value })}
            />
          </F>
          <F label="O que aconteceu, uma data por linha" wide>
            <textarea
              className="wf-input"
              rows={4}
              maxLength={3000}
              placeholder="12/3/2019: vista pela última vez na rodoviária"
              value={edit.timeline}
              onChange={(e) => setEdit({ ...edit, timeline: e.target.value })}
            />
          </F>
          {edit.sources.map((s, i) => {
            const set = (patch: Partial<typeof s>) =>
              setEdit({
                ...edit,
                sources: edit.sources.map((x, j) => (j === i ? { ...x, ...patch } : x)),
              });
            return (
              <div key={i} className="wf-f is-wide wf-pair">
                <F label={`Fonte ${i + 1}`}>
                  <input
                    className="wf-input"
                    maxLength={200}
                    value={s.title}
                    onChange={(e) => set({ title: e.target.value })}
                  />
                </F>
                <F label="Endereço">
                  <input
                    className="wf-input"
                    type="url"
                    maxLength={500}
                    value={s.url}
                    onChange={(e) => set({ url: e.target.value })}
                  />
                </F>
              </div>
            );
          })}
          {edit.sources.length < 12 ? (
            <button
              type="button"
              className="wf-btn wf-btn--ghost wf-btn--sm"
              onClick={() =>
                setEdit({ ...edit, sources: [...edit.sources, { title: '', url: 'https://' }] })
              }
            >
              Mais uma fonte
            </button>
          ) : null}
          <label className="wf-f--check is-wide">
            <input
              type="checkbox"
              checked={edit.minor}
              onChange={(e) => setEdit({ ...edit, minor: e.target.checked })}
            />
            Envolve menor de idade
          </label>
        </EditDialog>
      ) : null}
    </>
  );
}
