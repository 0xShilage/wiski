'use client';

import { useState } from 'react';
import { EditDialog, F } from '@/components/panel/EditDialog';
import type { Records } from '@/components/panel/records';
import { adminFetch } from '@/lib/passkey-client';
import type { CalendarAnswer } from '@/lib/personal/google';
import {
  FORMATS,
  NETWORKS,
  STAGES,
  type FormatId,
  type NetworkId,
  type StageId,
} from '@/lib/social/options';
import type { SocialData } from '@/lib/social/schema';

type Post = SocialData<'post'>;
export type PostDraft = { id?: string } & Partial<Post>;

const num = (s: string) => {
  const t = s.replace(/[.\s]/g, '');
  return t === '' ? null : /^\d{1,10}$/.test(t) ? Number(t) : undefined;
};

/** A post's facts: what, where, when, which step, and its numbers once it is up. */
export function PostDialog({
  draft,
  posts,
  google,
  onClose,
  say,
}: {
  draft: PostDraft;
  posts: Records<Post>;
  /** the person has Google Calendário on */
  google: boolean;
  onClose: () => void;
  say: (text: string) => void;
}) {
  const [d, setD] = useState({
    title: draft.title ?? '',
    networks: draft.networks ?? (['instagram', 'tiktok'] as NetworkId[]),
    stage: draft.stage ?? ('ideia' as StageId),
    format: draft.format ?? ('curto' as FormatId),
    day: draft.day ?? '',
    time: draft.time ?? '',
    url: draft.url ?? '',
    views: draft.views?.toString() ?? '',
    likes: draft.likes?.toString() ?? '',
    comments: draft.comments?.toString() ?? '',
  });
  const [toGoogle, setToGoogle] = useState(false);
  const up = d.stage === 'publicado';

  async function save(): Promise<boolean | string> {
    if (!d.title.trim()) return 'Dê um nome ao post.';
    if (d.time && !d.day) return 'Escolha o dia também.';
    if ((d.stage === 'agendado' || up) && !d.day) return 'Escolha o dia do post.';
    if (d.url && !/^https:\/\/\S+\.\S+/.test(d.url)) return 'O link precisa começar com https://';
    const [views, likes, comments] = [num(d.views), num(d.likes), num(d.comments)];
    if (views === undefined || likes === undefined || comments === undefined) {
      return 'Nos números, escreva só algarismos.';
    }
    const { id, ...rest } = draft;
    const data: Partial<Post> = {
      ...rest,
      title: d.title.trim(),
      networks: d.networks,
      stage: d.stage,
      format: d.format,
      day: d.day || null,
      time: d.time || null,
      url: d.url || null,
      views,
      likes,
      comments,
    };
    const ok = id ? await posts.change(id, data) : !!(await posts.add(data));
    if (!ok) return false;
    if (toGoogle && d.day) {
      const q = new URLSearchParams({ from: d.day, to: d.day });
      const r = await adminFetch<CalendarAnswer>(`/api/v1/admin/personal-calendar?${q}`);
      const calendar = r.ok
        ? (r.data.calendars.find((c) => c.primary) ?? r.data.calendars[0])
        : null;
      const sent =
        calendar &&
        (await adminFetch('/api/v1/admin/personal-calendar', {
          method: 'POST',
          body: {
            calendarId: calendar.id,
            title: `Post: ${data.title}`,
            day: d.day,
            start: d.time || null,
            end: null,
          },
        }));
      say(
        sent && sent.ok
          ? 'Post salvo e posto no seu Google Calendário.'
          : 'Post salvo. O Google Calendário não respondeu, tente de novo por ele.',
      );
    } else say(id ? 'Post salvo.' : 'Post criado.');
    return true;
  }

  return (
    <EditDialog
      title={draft.id ? 'Post' : 'Novo post'}
      onClose={onClose}
      onSave={save}
      onDelete={draft.id ? () => posts.remove(draft.id!) : undefined}
    >
      <F label="Nome" wide>
        <input
          className="wf-input"
          autoFocus
          maxLength={120}
          value={d.title}
          onChange={(e) => setD({ ...d, title: e.target.value })}
        />
      </F>
      <div className="wf-f is-wide wf-achips" role="group" aria-label="Redes">
        {NETWORKS.map((n) => (
          <button
            key={n.id}
            type="button"
            aria-pressed={d.networks.includes(n.id)}
            onClick={() =>
              setD({
                ...d,
                networks: d.networks.includes(n.id)
                  ? d.networks.filter((x) => x !== n.id)
                  : [...d.networks, n.id],
              })
            }
          >
            {n.label}
          </button>
        ))}
      </div>
      <F label="Formato">
        <select
          className="wf-input"
          value={d.format}
          onChange={(e) => setD({ ...d, format: e.target.value as FormatId })}
        >
          {FORMATS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </F>
      <F label="Etapa">
        <select
          className="wf-input"
          value={d.stage}
          onChange={(e) => setD({ ...d, stage: e.target.value as StageId })}
        >
          {STAGES.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </F>
      <F label="Dia">
        <input
          className="wf-input"
          type="date"
          value={d.day}
          onChange={(e) => setD({ ...d, day: e.target.value })}
        />
      </F>
      <F label="Hora">
        <input
          className="wf-input"
          type="time"
          value={d.time}
          onChange={(e) => setD({ ...d, time: e.target.value })}
        />
      </F>
      {up ? (
        <>
          <F label="Link do post" wide>
            <input
              className="wf-input"
              type="url"
              placeholder="https://"
              maxLength={500}
              value={d.url}
              onChange={(e) => setD({ ...d, url: e.target.value })}
            />
          </F>
          {(
            [
              ['views', 'Views'],
              ['likes', 'Curtidas'],
              ['comments', 'Comentários'],
            ] as const
          ).map(([k, label]) => (
            <F key={k} label={label}>
              <input
                className="wf-input"
                inputMode="numeric"
                maxLength={13}
                value={d[k]}
                onChange={(e) => setD({ ...d, [k]: e.target.value })}
              />
            </F>
          ))}
        </>
      ) : null}
      {google && d.day && !up ? (
        <label className="wf-f--check is-wide">
          <input
            type="checkbox"
            checked={toGoogle}
            onChange={(e) => setToGoogle(e.target.checked)}
          />
          Pôr também no meu Google Calendário
        </label>
      ) : null}
    </EditDialog>
  );
}
