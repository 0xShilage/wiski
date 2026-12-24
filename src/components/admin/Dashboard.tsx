'use client';
import { useCallback, useState } from 'react';
import { IconPlus } from '@/components/ui/icons';
import { adminFetch } from '@/lib/passkey-client';
import { BulkAdd } from './BulkAdd';
import { CatalogList } from './CatalogList';
import { ItemEditor } from './ItemEditor';
import { AdminNav } from './AdminNav';
import type { AdminCounts, AdminSection } from '@/lib/admin/nav';
import { LIVE_LIMIT } from '@/lib/catalog/pricing';
import { AdminHead } from './AdminTabs';
import { SlotBoard } from './SlotBoard';
import { type AdminItem, type AdminListItem, KIND_UI, type Kind, tileState } from './types';
import type { StaffRole } from '@/lib/roles';

type Counts = Record<Kind, number>;
const KINDS: Kind[] = ['MOVIE', 'SERIES', 'FRANCHISE', 'ANIME'];

/**
 * /admin/catalogo (11 §4, design §4): the kinds with their live counts, the slot board and the editor.
 * State lives here; every call goes through adminFetch (passkey re-check inline, step-up prompts).
 */
export function Dashboard({
  initialKind,
  initialItems,
  initialCounts,
  initialItem,
  user,
  ops = { waiting: 0, attention: 0, unread: 0, suggestions: 0, roleta: 0, campaigns: 0 },
  hidden = [],
  startNew: startsNew = false,
  initialAll = null,
}: {
  initialKind: Kind;
  initialItems: AdminListItem[];
  initialCounts: Counts;
  initialItem: AdminItem | null;
  user: { username: string; role: StaffRole | 'USER' };
  /** the menu's badges (moderation, orders, contact…) */
  ops?: AdminCounts;
  /** sections out of season (2026-12-19) */
  hidden?: AdminSection[];
  /** ?novo=1 (2026-12-24, "Criar › Título"): open with an empty form */
  startNew?: boolean;
  /** ?ver=lista (2026-12-24): every title, for the list; null = the posters */
  initialAll?: AdminListItem[] | null;
}) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const [items, setItems] = useState(initialItems);
  const [counts, setCounts] = useState(initialCounts);
  const [item, setItem] = useState<AdminItem | null>(initialItem);
  const [newSlot, setNewSlot] = useState<number | null | undefined>(
    startsNew && !initialItem ? null : undefined,
  );
  const [editorKey, setEditorKey] = useState(0);
  /** "Adicionar vários" (2026-11-15) open in the editor column */
  const [bulk, setBulk] = useState(false);
  const [all, setAll] = useState(initialAll);
  const [announce, setAnnounce] = useState('');
  const [boardError, setBoardError] = useState<string | null>(null);

  const listing = all !== null;
  const syncUrl = useCallback(
    (k: Kind, id: string | null, asList = listing) => {
      const q = new URLSearchParams({
        tipo: KIND_UI[k].tipo,
        ...(id ? { item: id } : {}),
        ...(asList ? { ver: 'lista' } : {}),
      });
      window.history.replaceState(null, '', `/admin/catalogo?${q.toString()}`);
    },
    [listing],
  );
  const loadAll = useCallback(async () => {
    const res = await adminFetch<{ counts: Counts; items: AdminListItem[] }>(
      '/api/v1/admin/catalog/items',
    );
    if (res.ok) {
      setAll(res.data.items);
      setCounts(res.data.counts);
    } else setBoardError(res.problem.detail);
  }, []);

  const reload = useCallback(
    async (k: Kind) => {
      if (listing) void loadAll();
      const res = await adminFetch<{ counts: Counts; items: AdminListItem[] }>(
        `/api/v1/admin/catalog/items?kind=${k}`,
      );
      if (res.ok) {
        setItems(res.data.items);
        setCounts(res.data.counts);
      }
    },
    [listing, loadAll],
  );

  const open = useCallback(
    async (id: string, k: Kind = kind) => {
      const res = await adminFetch<{ item: AdminItem }>(`/api/v1/admin/catalog/items/${id}`);
      if (res.ok) {
        setBulk(false);
        setItem(res.data.item);
        setNewSlot(undefined);
        setEditorKey((x) => x + 1);
        syncUrl(k, id);
      }
    },
    [kind, syncUrl],
  );

  /** from the list: a title of any kind */
  const openAny = async (id: string, k: Kind) => {
    if (k !== kind) {
      setKind(k);
      setItems([]);
      void reload(k);
    }
    await open(id, k);
  };

  const switchKind = async (k: Kind) => {
    setBulk(false);
    setKind(k);
    setItem(null);
    setNewSlot(undefined);
    setItems([]);
    syncUrl(k, null);
    await reload(k);
  };

  const startNew = (slot: number | null) => {
    setBulk(false);
    setItem(null);
    setNewSlot(slot);
    setEditorKey((x) => x + 1);
    syncUrl(kind, null);
  };

  const move = async (id: string, to: number) => {
    const a = items.find((i) => i.id === id);
    if (!a?.slot || a.slot === to) return;
    const b = items.find((i) => i.slot === to && i.status === 'ACTIVE');
    const slots = [{ id: a.id, slot: to }, ...(b ? [{ id: b.id, slot: a.slot }] : [])];
    setBoardError(null);
    const res = await adminFetch('/api/v1/admin/catalog/slots', {
      method: 'PUT',
      body: { kind, slots },
    });
    if (res.ok) {
      setAnnounce(
        `${a.title} movido para a vaga ${to}${b ? `; ${b.title} foi para a vaga ${a.slot}` : ''}.`,
      );
      await reload(kind);
      if (item?.id === a.id || item?.id === b?.id) await open(item!.id);
    } else {
      setBoardError(res.problem.detail);
    }
  };

  const drafts = items.filter((i) => i.status === 'DRAFT' && i.id !== item?.id);
  const editing = item !== null || newSlot !== undefined;
  const states = new Set(items.map(tileState));

  return (
    <div className="wf-admin">
      <AdminNav active="catalogo" counts={ops} hidden={hidden} user={user} />

      <section className="wf-admin__board" aria-labelledby="board-title">
        <AdminHead
          active="catalogo"
          title={listing ? 'Lista' : KIND_UI[kind].many}
          counts={ops}
          hidden={hidden}
          headingId="board-title"
          actions={
            <div className="wf-admin__head-actions">
              <button
                type="button"
                className="wf-btn wf-btn--ghost wf-btn--sm"
                onClick={() => {
                  if (listing) setAll(null);
                  else void loadAll();
                  syncUrl(kind, item?.id ?? null, !listing);
                }}
              >
                {listing ? 'Ver como pôsteres' : 'Ver como lista'}
              </button>
              <button
                type="button"
                className="wf-btn wf-btn--ghost wf-btn--sm"
                aria-pressed={bulk}
                onClick={() => {
                  setItem(null);
                  setNewSlot(undefined);
                  setBulk(true);
                  syncUrl(kind, null);
                }}
              >
                Adicionar vários
              </button>
              <button
                type="button"
                className="wf-btn wf-btn--neon wf-btn--sm"
                onClick={() => startNew(null)}
              >
                <IconPlus /> {KIND_UI[kind].nova}
              </button>
            </div>
          }
        />
        {all ? (
          <CatalogList
            items={all}
            selectedId={item?.id ?? null}
            onOpen={(id, k) => void openAny(id, k)}
            onChanged={loadAll}
          />
        ) : (
          <>
            <div className="wf-admin__head">
              <nav aria-label="Tipos de título" className="wf-achips">
                {KINDS.map((k) => (
                  <a
                    key={k}
                    href={`/admin/catalogo?tipo=${KIND_UI[k].tipo}`}
                    aria-current={k === kind ? 'page' : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      void switchKind(k);
                    }}
                  >
                    {KIND_UI[k].many}{' '}
                    <small>
                      {counts[k] ?? 0}/{LIVE_LIMIT[k]}
                    </small>
                  </a>
                ))}
              </nav>
            </div>
            <ul className="wf-legend" aria-label="Legenda">
              <li className="s-ACTIVE">Ativo</li>
              {kind === 'MOVIE' ? (
                <>
                  <li className="s-RESERVED">Reservado (Pix pendente)</li>
                  <li className="s-SPONSORED">Meta atingida</li>
                  {states.has('PAUSED') ? (
                    <li className="s-RESERVED">Pausada (prazo encerrado)</li>
                  ) : null}
                </>
              ) : (
                <>
                  <li className="s-FUNDED">Meta atingida</li>
                  {states.has('PAUSED') ? (
                    <li className="s-RESERVED">Pausada (prazo encerrado)</li>
                  ) : null}
                </>
              )}
              <li className="s-WATCHED">Assistido → substituir</li>
              <li className="s-DRAFT">Rascunho</li>
              <li className="list-none before:hidden">
                Arraste (ou Alt + setas) para mudar a ordem
              </li>
            </ul>
            {boardError ? (
              <p role="alert" className="wf-toast wf-toast--err">
                {boardError}
              </p>
            ) : null}
            <SlotBoard
              kind={kind}
              items={items}
              selectedId={item?.id ?? null}
              onSelect={(id) => void open(id)}
              onNew={startNew}
              onMove={(id, to) => void move(id, to)}
            />
          </>
        )}
        <p className="sr-only" aria-live="polite">
          {announce}
        </p>
      </section>

      <section className="wf-admin__editor" aria-label="Editor">
        {bulk ? (
          <BulkAdd
            key={kind}
            kind={kind}
            onOpen={(id) => void open(id)}
            onDone={() => void reload(kind)}
            onClose={() => setBulk(false)}
          />
        ) : editing ? (
          <ItemEditor
            key={editorKey}
            kind={kind}
            item={item}
            newSlot={newSlot ?? null}
            role={user.role}
            drafts={drafts}
            onChanged={(fresh) => {
              void reload(kind);
              if (fresh) {
                setItem(fresh);
                syncUrl(kind, fresh.id);
              } else if (item) {
                void open(item.id);
              }
            }}
            onDeleted={() => {
              setItem(null);
              setNewSlot(undefined);
              syncUrl(kind, null);
              void reload(kind);
            }}
          />
        ) : (
          <div className="grid h-full place-items-center text-center">
            <p className="wf-muted max-w-xs">
              {listing ? 'Escolha um título' : 'Escolha uma vaga'} para editar, ou clique em “
              {KIND_UI[kind].nova}”.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
