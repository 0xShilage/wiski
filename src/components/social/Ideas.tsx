'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ColorBar, Dot, Empty, NoticeLine, useColors } from '@/components/panel/Colors';
import { EditDialog, F } from '@/components/panel/EditDialog';
import { useNotice, usePrefs, useRecords } from '@/components/panel/records';
import type { PersonalPrefs } from '@/lib/personal/schema';
import { FORMATS, formatLabel, type FormatId } from '@/lib/social/options';
import type { SocialData, SocialRecord } from '@/lib/social/schema';
import { TEMPLATES } from '@/lib/social/templates';
import type { SiteIdea } from '@/server/social/site-ideas';

type Idea = SocialRecord<'idea'>;
const STATUS = [
  { id: 'nova', label: 'Nova', color: 'lavanda' },
  { id: 'boa', label: 'Aprovada', color: 'verde' },
  { id: 'usada', label: 'Já virou post', color: 'claro' },
] as const;

export function Ideas({
  prefs: initialPrefs,
  ideas: initial,
  fromSite,
}: {
  prefs: PersonalPrefs;
  ideas: Idea[];
  fromSite: SiteIdea[];
}) {
  const router = useRouter();
  const { page, setPage } = usePrefs(initialPrefs, 'ideias');
  const { notice, say, fail } = useNotice();
  const ideas = useRecords<SocialData<'idea'>>('social/idea', initial, fail);
  const posts = useRecords<SocialData<'post'>>('social/post', [], fail);
  const [text, setText] = useState('');
  const [used, setUsed] = useState(false);
  const [edit, setEdit] = useState<{
    id: string;
    title: string;
    hook: string;
    note: string;
    format: FormatId;
  } | null>(null);
  const colors = useColors(
    [
      { id: 'formato', label: 'Formato', values: [...FORMATS] },
      { id: 'estado', label: 'Estado', values: [...STATUS] },
    ],
    page,
    setPage,
  );
  const item = (i: Idea) => ({
    color: i.data.color,
    tags: { formato: i.data.format, estado: i.data.status },
  });
  const list = [...ideas.list]
    .reverse()
    .filter((i) => used || i.data.status !== 'usada')
    .sort((a, b) => Number(b.data.status === 'boa') - Number(a.data.status === 'boa'));
  const painted = ideas.list.filter((i) => i.data.color);
  const known = new Set(ideas.list.map((i) => i.data.title));

  async function toPost(i: Idea) {
    const p = await posts.add({
      title: i.data.title.slice(0, 120),
      hook: i.data.hook,
      format: i.data.format,
    });
    if (!p) return;
    await ideas.change(i.id, { status: 'usada' });
    router.push(`/admin/criar-post?post=${p.id}`);
  }

  return (
    <>
      <ColorBar
        colors={colors}
        painted={painted.length}
        onClear={() => painted.forEach((i) => void ideas.change(i.id, { color: null }))}
      />
      <NoticeLine notice={notice} />
      <div className="wf-split2">
        <section className="wf-block" aria-labelledby="id-banco">
          <div className="wf-block__head">
            <h2 id="id-banco">Banco de ideias</h2>
            {ideas.list.some((i) => i.data.status === 'usada') ? (
              <button type="button" className="wf-linkbtn" onClick={() => setUsed(!used)}>
                {used ? 'Esconder as que viraram post' : 'Mostrar as que viraram post'}
              </button>
            ) : null}
          </div>
          <form
            className="wf-ideabox"
            onSubmit={(e) => {
              e.preventDefault();
              const title = text.trim();
              if (!title) return;
              void ideas.add({ title: title.slice(0, 160) }).then((ok) => {
                if (ok) {
                  setText('');
                  say('Ideia guardada.');
                }
              });
            }}
          >
            <F label="Teve uma ideia do nada? Ela fica aqui até virar post." wide>
              <textarea
                className="wf-input"
                rows={2}
                maxLength={160}
                placeholder="Anote do jeito que vier"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </F>
            <button type="submit" className="wf-btn wf-btn--neon wf-btn--sm">
              Guardar
            </button>
          </form>
          {list.length ? (
            <ul className="wf-lines">
              {list.map((i) => (
                <li key={i.id}>
                  <Dot
                    colors={colors}
                    item={item(i)}
                    name={i.data.title}
                    onPaint={(color) => void ideas.change(i.id, { color })}
                  />
                  <button
                    type="button"
                    className="wf-lines__name"
                    onClick={() =>
                      setEdit({
                        id: i.id,
                        title: i.data.title,
                        hook: i.data.hook,
                        note: i.data.note,
                        format: i.data.format,
                      })
                    }
                  >
                    {i.data.title}
                    <small>
                      {formatLabel(i.data.format)},{' '}
                      {STATUS.find((s) => s.id === i.data.status)!.label.toLowerCase()}
                    </small>
                  </button>
                  {i.data.status === 'usada' ? null : (
                    <span className="wf-lines__steps">
                      <button
                        type="button"
                        aria-pressed={i.data.status === 'boa'}
                        onClick={() =>
                          void ideas.change(i.id, {
                            status: i.data.status === 'boa' ? 'nova' : 'boa',
                          })
                        }
                      >
                        {i.data.status === 'boa' ? 'Aprovada' : 'Aprovar'}
                      </button>
                      <button type="button" disabled={posts.busy} onClick={() => void toPost(i)}>
                        Criar post
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Nenhuma ideia guardada.</Empty>
          )}
        </section>
        <section className="wf-block" aria-labelledby="id-site">
          <div className="wf-block__head">
            <h2 id="id-site">Ideias que o site dá</h2>
          </div>
          <p className="wf-muted text-sm">
            Da próxima live, da Fila, das vaquinhas e das estreias.
          </p>
          {fromSite.length ? (
            <ul className="wf-lines">
              {fromSite.map((s) => (
                <li key={s.id}>
                  <span className="wf-lines__name">
                    {s.title}
                    <small>{s.why}</small>
                  </span>
                  {known.has(s.title) ? (
                    <span className="wf-muted text-sm">Guardada</span>
                  ) : (
                    <button
                      type="button"
                      className="wf-btn wf-btn--ghost wf-btn--sm"
                      disabled={ideas.busy}
                      onClick={() =>
                        void ideas.add({
                          title: s.title.slice(0, 160),
                          hook: s.hook.slice(0, 200),
                          note: s.why,
                          format: s.why.startsWith('Carrossel')
                            ? 'carrossel'
                            : s.why.startsWith('Story')
                              ? 'story'
                              : s.why.startsWith('Corte')
                                ? 'corte'
                                : 'curto',
                        })
                      }
                    >
                      Guardar
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Nada por enquanto. Marque uma live para começar.</Empty>
          )}
        </section>
      </div>
      <section aria-labelledby="id-modelos" className="wf-models">
        <h2 id="id-modelos">Modelos que funcionam</h2>
        <ul>
          {TEMPLATES.map((t) => (
            <li key={t.id} className="wf-block">
              <h3>{t.label}</h3>
              <p>{t.hint}</p>
              <p className="wf-muted text-sm">
                {t.group === 'caso' ? 'Casos reais' : 'Cinema e séries'},{' '}
                {formatLabel(t.format).toLowerCase()}
              </p>
              <button
                type="button"
                className="wf-btn wf-btn--ghost wf-btn--sm"
                onClick={() => router.push(`/admin/criar-post?modelo=${t.id}`)}
              >
                Usar este<span className="sr-only">: {t.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      {edit ? (
        <EditDialog
          title="Ideia"
          onClose={() => setEdit(null)}
          onDelete={() => ideas.remove(edit.id)}
          onSave={async () => {
            const { id, ...rest } = edit;
            if (!rest.title.trim()) return 'Escreva a ideia.';
            return ideas.change(id, rest);
          }}
        >
          <F label="Ideia" wide>
            <textarea
              className="wf-input"
              rows={2}
              maxLength={160}
              value={edit.title}
              onChange={(e) => setEdit({ ...edit, title: e.target.value.replace(/\n/g, ' ') })}
            />
          </F>
          <F label="Primeira frase do vídeo" wide>
            <input
              className="wf-input"
              maxLength={200}
              value={edit.hook}
              onChange={(e) => setEdit({ ...edit, hook: e.target.value })}
            />
          </F>
          <F label="Formato">
            <select
              className="wf-input"
              value={edit.format}
              onChange={(e) => setEdit({ ...edit, format: e.target.value as FormatId })}
            >
              {FORMATS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </F>
          <F label="Anotação" wide>
            <textarea
              className="wf-input"
              rows={3}
              maxLength={600}
              value={edit.note}
              onChange={(e) => setEdit({ ...edit, note: e.target.value })}
            />
          </F>
        </EditDialog>
      ) : null}
    </>
  );
}
