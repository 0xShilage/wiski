'use client';

import { useState } from 'react';
import { IconClose } from '@/components/ui/icons';
import { EditDialog } from '@/components/panel/EditDialog';
import { nextColor, type ColorDimension } from '@/lib/panel/colors';
import { fold } from '@/lib/admin/nav';
import type { Area, PersonalPrefs } from '@/lib/personal/schema';

export const areaDim = (areas: Area[]): ColorDimension => ({
  id: 'area',
  label: 'Área',
  values: areas,
});
export const areaLabel = (areas: Area[], id: string | null) =>
  areas.find((a) => a.id === id)?.label ?? 'Sem área';

export function AreaSelect({
  areas,
  value,
  onChange,
}: {
  areas: Area[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <select className="wf-input" value={value} onChange={(e) => onChange(e.target.value)}>
      {areas.some((a) => a.id === value) ? null : <option value={value}>Sem área</option>}
      {areas.map((a) => (
        <option key={a.id} value={a.id}>
          {a.label}
        </option>
      ))}
    </select>
  );
}

const slug = (label: string, taken: string[]) => {
  const base =
    fold(label)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24) || 'area';
  let id = base;
  for (let i = 2; taken.includes(id); i++) id = `${base}-${i}`;
  return id;
};

/** "Áreas": the parts of your life the whole space is organized by. Rename, recolor, add, remove. */
export function AreasButton({
  areas,
  setNow,
  onSaved,
}: {
  areas: Area[];
  setNow: (patch: Partial<PersonalPrefs>) => Promise<boolean>;
  onSaved: (areas: Area[]) => void;
}) {
  const [draft, setDraft] = useState<(Area & { fresh?: boolean })[] | null>(null);
  return (
    <>
      <button
        type="button"
        className="wf-btn wf-btn--ghost wf-btn--sm"
        onClick={() => setDraft(areas)}
      >
        Áreas
      </button>
      {draft ? (
        <EditDialog
          title="Suas áreas"
          onClose={() => setDraft(null)}
          onSave={async () => {
            const kept = draft.filter((a) => a.label.trim());
            if (!kept.length) return 'Deixe pelo menos uma área.';
            const ids = areas.map((a) => a.id);
            const next = kept.map(({ fresh, ...a }) => {
              if (!fresh) return { ...a, label: a.label.trim() };
              const id = slug(a.label, ids);
              ids.push(id);
              return { ...a, id, label: a.label.trim() };
            });
            if (!(await setNow({ areas: next }))) return 'Não deu para salvar. Tente de novo.';
            onSaved(next);
            return true;
          }}
        >
          <ul className="wf-arealist">
            {draft.map((a, i) => {
              const put = (patch: Partial<Area>) =>
                setDraft(draft.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    className="wf-dot"
                    data-cor={a.color}
                    aria-label={`Trocar a cor de ${a.label || 'nova área'}`}
                    onClick={() => put({ color: nextColor(a.color) })}
                  />
                  <input
                    className="wf-input"
                    aria-label="Nome da área"
                    maxLength={24}
                    value={a.label}
                    onChange={(e) => put({ label: e.target.value })}
                  />
                  <button
                    type="button"
                    className="wf-icobtn"
                    aria-label={`Tirar ${a.label || 'nova área'}`}
                    onClick={() => setDraft(draft.filter((_, j) => j !== i))}
                  >
                    <IconClose className="wf-ico" />
                  </button>
                </li>
              );
            })}
          </ul>
          {draft.length < 12 ? (
            <button
              type="button"
              className="wf-btn wf-btn--ghost wf-btn--sm"
              onClick={() =>
                setDraft([
                  ...draft,
                  {
                    id: `novo-${draft.length}-${Date.now()}`,
                    label: '',
                    color: nextColor(draft.at(-1)?.color ?? 'claro'),
                    fresh: true,
                  },
                ])
              }
            >
              Mais uma área
            </button>
          ) : null}
          <p className="wf-muted text-sm">
            Tirar uma área não apaga nada: o que era dela fica sem área.
          </p>
        </EditDialog>
      ) : null}
    </>
  );
}
