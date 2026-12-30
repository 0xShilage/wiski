'use client';

import { useState } from 'react';
import { IconClose } from '@/components/ui/icons';
import { Empty, NoticeLine } from '@/components/panel/Colors';
import { F } from '@/components/panel/EditDialog';
import { useNotice, useRecords } from '@/components/panel/records';
import { Notes } from '@/components/personal/Notes';
import { COLORS } from '@/lib/panel/colors';
import { nearDay } from '@/lib/panel/days';
import { fold } from '@/lib/admin/nav';
import {
  CASE_CHECKS,
  FORMATS,
  NETWORKS,
  stageLabel,
  type FormatId,
  type NetworkId,
} from '@/lib/social/options';
import type { PersonalRecordView } from '@/lib/personal/schema';
import type { SocialData, SocialRecord } from '@/lib/social/schema';
import { drawSlide } from '@/lib/social/slide-image';
import { TEMPLATES, type Template } from '@/lib/social/templates';

type Post = SocialData<'post'>;
type Draft = Pick<
  Post,
  'title' | 'networks' | 'format' | 'hook' | 'script' | 'caption' | 'hashtags' | 'slides' | 'caseId'
>;
const TABS = [
  ['roteiro', 'Roteiro'],
  ['slides', 'Slides'],
  ['legenda', 'Legenda'],
] as const;
const EMPTY: Draft = {
  title: '',
  networks: ['instagram', 'tiktok'],
  format: 'curto',
  hook: '',
  script: '',
  caption: '',
  hashtags: '',
  slides: [],
  caseId: null,
};
const pick = (p: Post): Draft => ({
  title: p.title,
  networks: p.networks,
  format: p.format,
  hook: p.hook,
  script: p.script,
  caption: p.caption,
  hashtags: p.hashtags,
  slides: p.slides,
  caseId: p.caseId,
});
const fill = (t: Template): Draft => ({
  ...EMPTY,
  title: t.label,
  format: t.format,
  hook: t.hook,
  script: t.script,
  slides: t.slides ?? [],
  caption: t.caption,
  hashtags: t.hashtags,
});
/** What Portuguese speech takes: about 2.4 words a second, read for a video. */
const seconds = (text: string) =>
  Math.round(
    (text
      .replace(/^\d+ s:/gm, '')
      .split(/\s+/)
      .filter(Boolean).length || 0) / 2.4,
  );

export function PostMaker({
  now,
  posts: initial,
  cases,
  openId,
  template,
  notes,
}: {
  now: string;
  posts: SocialRecord<'post'>[];
  cases: SocialRecord<'case'>[];
  openId: string | null;
  template: string | null;
  /** the person's own notes and lists */
  notes: PersonalRecordView<'note'>[];
}) {
  const { notice, say, fail } = useNotice();
  const posts = useRecords<Post>('social/post', initial, fail);
  const start = posts.list.find((p) => p.id === openId);
  const from = TEMPLATES.find((t) => t.id === template);
  const [id, setId] = useState<string | null>(start?.id ?? null);
  const [d, setD] = useState<Draft>(start ? pick(start.data) : from ? fill(from) : EMPTY);
  const [saved, setSaved] = useState(JSON.stringify(start ? pick(start.data) : EMPTY));
  const [tab, setTab] = useState<(typeof TABS)[number][0]>(
    (start?.data.format ?? from?.format) === 'carrossel' ? 'slides' : 'roteiro',
  );
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(d) !== saved;
  const current = posts.list.find((p) => p.id === id);
  const theCase = cases.find((c) => c.id === d.caseId);
  const missing = theCase
    ? CASE_CHECKS.filter(
        (c) => !theCase.data.checks.includes(c.id) && (c.id !== 'menor' || theCase.data.minor),
      )
    : [];
  const holes = [
    d.title,
    d.hook,
    d.script,
    d.caption,
    ...d.slides.flatMap((s) => [s.title, s.text]),
  ]
    .join(' ')
    .match(/\[[^\]]{1,60}\]/g);
  const caption = [d.caption, d.hashtags].filter(Boolean).join('\n\n');

  const put = (patch: Partial<Draft>) => setD({ ...d, ...patch });
  function load(next: Draft, nextId: string | null) {
    if (
      dirty &&
      (d.title || d.script || d.caption) &&
      !window.confirm('Sair sem salvar este post?')
    ) {
      return;
    }
    setD(next);
    setId(nextId);
    setSaved(JSON.stringify(nextId ? next : EMPTY));
    setTab(next.format === 'carrossel' ? 'slides' : 'roteiro');
  }
  async function save() {
    if (!d.title.trim()) {
      fail('Dê um nome ao post.');
      return;
    }
    setBusy(true);
    const slides = d.slides.filter((s) => s.title.trim() || s.text.trim());
    const data = { ...d, title: d.title.trim(), slides };
    let ok = true;
    if (id) ok = await posts.change(id, data);
    else {
      const p = await posts.add({ ...data, stage: 'gravar' });
      if (p) setId(p.id);
      ok = !!p;
    }
    setBusy(false);
    if (ok) {
      setD(data);
      setSaved(JSON.stringify(data));
      say('Salvo. O dia e a hora ficam no Calendário.');
    }
  }
  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      say(`${what} copiada.`);
    } catch {
      fail('O navegador não deixou copiar. Selecione o texto e copie.');
    }
  }
  async function download(only?: number) {
    setBusy(true);
    const css = getComputedStyle(document.documentElement);
    const display = css.getPropertyValue('--font-display').trim() || 'serif';
    const sans = css.getPropertyValue('--font-sans').trim() || 'sans-serif';
    const boxes = document.querySelectorAll<HTMLElement>('.wf-slides > li');
    const name =
      fold(d.title || 'post')
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 40) || 'post';
    for (const [i, s] of d.slides.entries()) {
      if (only !== undefined && only !== i) continue;
      const blob = await drawSlide(s, {
        background: getComputedStyle(boxes[i]!).getPropertyValue('--cor').trim() || '#e5dded',
        display,
        sans,
        n: i + 1,
        of: d.slides.length,
      });
      if (!blob) {
        fail('O navegador não conseguiu desenhar os slides.');
        break;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${name}-${i + 1}.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      await new Promise((r) => setTimeout(r, 250)); // browsers drop downloads that come together
    }
    setBusy(false);
  }

  const open = posts.list
    .filter((p) => !['publicado'].includes(p.data.stage))
    .sort((a, b) => (a.data.day ?? '9999').localeCompare(b.data.day ?? '9999'));

  return (
    <>
      <NoticeLine notice={notice} />
      <div className="wf-split2 wf-split2--left wf-split2--notes">
        <aside className="wf-maker__side">
          <section className="wf-block">
            <div className="wf-block__head">
              <h2>Começar de um modelo</h2>
            </div>
            <ul className="wf-lines wf-lines--tight">
              {TEMPLATES.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    className="wf-lines__name"
                    onClick={() => load({ ...fill(t), caseId: d.caseId }, null)}
                  >
                    {t.label}
                    <small>{t.hint}</small>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <section className="wf-block">
            <div className="wf-block__head">
              <h2>Posts em andamento</h2>
            </div>
            {open.length ? (
              <ul className="wf-lines wf-lines--tight">
                {open.slice(0, 12).map((p) => (
                  <li key={p.id} aria-current={p.id === id ? 'true' : undefined}>
                    <button
                      type="button"
                      className="wf-lines__name"
                      onClick={() => load(pick(p.data), p.id)}
                    >
                      {p.data.title}
                      <small>
                        {stageLabel(p.data.stage)}
                        {p.data.day ? `, ${nearDay(p.data.day, now)}` : ''}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Nenhum ainda.</Empty>
            )}
          </section>
        </aside>
        <section className="wf-block wf-maker" aria-label="O post">
          <div className="wf-bar">
            <p className="wf-muted">
              {current
                ? `${stageLabel(current.data.stage)}${current.data.day ? `, ${nearDay(current.data.day, now)}` : ''}`
                : 'Post novo'}
              {dirty ? ', com mudanças por salvar' : ''}
            </p>
            <div className="wf-bar__end">
              {id ? (
                <button
                  type="button"
                  className="wf-btn wf-btn--ghost wf-btn--sm"
                  onClick={() => load(EMPTY, null)}
                >
                  Começar outro
                </button>
              ) : null}
              <button
                type="button"
                className="wf-btn wf-btn--neon wf-btn--sm"
                disabled={busy}
                onClick={() => void save()}
              >
                {busy ? 'Um instante…' : 'Salvar'}
              </button>
            </div>
          </div>
          <F label="Nome do post" wide>
            <input
              className="wf-input"
              maxLength={120}
              value={d.title}
              onChange={(e) => put({ title: e.target.value })}
            />
          </F>
          <div className="wf-bar">
            <div className="wf-achips" role="group" aria-label="Redes">
              {NETWORKS.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  aria-pressed={d.networks.includes(n.id)}
                  onClick={() =>
                    put({
                      networks: d.networks.includes(n.id)
                        ? d.networks.filter((x: NetworkId) => x !== n.id)
                        : [...d.networks, n.id],
                    })
                  }
                >
                  {n.label}
                </button>
              ))}
            </div>
            <label className="wf-inline">
              Formato
              <select
                className="wf-input"
                value={d.format}
                onChange={(e) => put({ format: e.target.value as FormatId })}
              >
                {FORMATS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {theCase ? (
            <div className="wf-warnbox">
              <p>
                Caso real: <b>{theCase.data.title}</b>.{' '}
                {missing.length
                  ? `Falta conferir ${missing.length} ${missing.length === 1 ? 'item' : 'itens'} antes de gravar.`
                  : 'Tudo conferido.'}
              </p>
              {missing.length ? (
                <ul>
                  {missing.map((m) => (
                    <li key={m.id}>{m.label}</li>
                  ))}
                </ul>
              ) : null}
              <a href={`/admin/noticias?caso=${theCase.id}`}>Abrir o caso</a>
            </div>
          ) : null}
          {holes ? (
            <p className="wf-muted text-sm">
              Troque o que está entre colchetes: {[...new Set(holes)].slice(0, 5).join(' ')}
              {new Set(holes).size > 5 ? ' e outros' : ''}
            </p>
          ) : null}
          <div className="wf-pick" role="group" aria-label="Partes do post">
            {TABS.map(([t, label]) => (
              <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>
                {label}
              </button>
            ))}
          </div>

          {tab === 'roteiro' ? (
            <>
              <F label="Primeira frase, a que segura a pessoa" wide>
                <input
                  className="wf-input"
                  maxLength={200}
                  value={d.hook}
                  onChange={(e) => put({ hook: e.target.value })}
                />
              </F>
              <F label="Roteiro" wide>
                <textarea
                  className="wf-input"
                  rows={14}
                  maxLength={6000}
                  value={d.script}
                  onChange={(e) => put({ script: e.target.value })}
                />
              </F>
              <p className="wf-muted text-sm" aria-live="polite">
                Lido em voz alta, dá perto de {seconds(`${d.hook} ${d.script}`)} s.
              </p>
            </>
          ) : tab === 'slides' ? (
            <>
              {d.slides.length ? (
                <ol className="wf-slides">
                  {d.slides.map((s, i) => {
                    const set = (patch: Partial<typeof s>) =>
                      put({ slides: d.slides.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                    return (
                      <li key={i} data-cor={COLORS[i % COLORS.length]!.id}>
                        <textarea
                          aria-label={`Título do slide ${i + 1}`}
                          className="wf-slides__title"
                          rows={3}
                          maxLength={80}
                          value={s.title}
                          onChange={(e) => set({ title: e.target.value })}
                        />
                        <textarea
                          aria-label={`Texto do slide ${i + 1}`}
                          rows={3}
                          maxLength={240}
                          value={s.text}
                          onChange={(e) => set({ text: e.target.value })}
                        />
                        <div>
                          <button type="button" disabled={busy} onClick={() => void download(i)}>
                            Baixar<span className="sr-only"> o slide {i + 1}</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Tirar o slide ${i + 1}`}
                            onClick={() => put({ slides: d.slides.filter((_, j) => j !== i) })}
                          >
                            <IconClose className="wf-ico" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <Empty>Nenhum slide. Comece pela capa.</Empty>
              )}
              <div className="wf-block__acts">
                {d.slides.length < 12 ? (
                  <button
                    type="button"
                    className="wf-btn wf-btn--ghost wf-btn--sm"
                    onClick={() => put({ slides: [...d.slides, { title: '', text: '' }] })}
                  >
                    Mais um slide
                  </button>
                ) : null}
                {d.slides.length ? (
                  <button
                    type="button"
                    className="wf-btn wf-btn--ghost wf-btn--sm"
                    disabled={busy}
                    onClick={() => void download()}
                  >
                    Baixar todos em PNG
                  </button>
                ) : null}
              </div>
              <p className="wf-muted text-sm">
                Cada slide sai com 1080 × 1350, pronto para postar.
              </p>
            </>
          ) : (
            <>
              <F label="Legenda" wide>
                <textarea
                  className="wf-input"
                  rows={9}
                  maxLength={2200}
                  value={d.caption}
                  onChange={(e) => put({ caption: e.target.value })}
                />
              </F>
              <F label="Hashtags" wide>
                <input
                  className="wf-input"
                  maxLength={400}
                  value={d.hashtags}
                  onChange={(e) => put({ hashtags: e.target.value })}
                />
              </F>
              <div className="wf-block__acts">
                <button
                  type="button"
                  className="wf-btn wf-btn--ghost wf-btn--sm"
                  disabled={!caption}
                  onClick={() => void copy(caption, 'Legenda')}
                >
                  Copiar a legenda
                </button>
              </div>
              <p className="wf-muted text-sm">
                {caption.length} de 2.200 caracteres, o limite do Instagram.
              </p>
            </>
          )}
        </section>
        <Notes
          place="posts"
          title="Listas e anotações"
          hint="Ficam aqui em qualquer post e salvam sozinhas. Só você vê."
          empty="Ideias de gancho, lista de gravação, o que não esquecer."
          lists
          initial={notes}
          fail={fail}
        />
      </div>
    </>
  );
}
