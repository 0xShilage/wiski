import type { Metadata } from 'next';
import { adminPage } from '@/components/admin/admin-page';
import { Dashboard } from '@/components/admin/Dashboard';
import { adminCounts, getAdmin, listAdmin } from '@/server/catalog/read';

export const metadata: Metadata = { title: 'Catálogo' };

const TIPO = {
  filmes: 'MOVIE',
  series: 'SERIES',
  franquias: 'FRANCHISE',
  animes: 'ANIME',
} as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * /admin/catalogo — MODERATOR / STREAMER only (others: 404). Needs a passkey verified in the last
 * 10 minutes (11 §9, O6); every API call behind it re-checks the same on the server.
 */
export default async function CatalogoPage({ searchParams }: Props) {
  const p = await adminPage('/admin/catalogo');
  if ('gate' in p) return p.gate;
  const { ctx, shell } = p;
  const params = await searchParams;
  const tipo =
    typeof params.tipo === 'string' && params.tipo in TIPO
      ? (params.tipo as keyof typeof TIPO)
      : 'filmes';
  const kind = TIPO[tipo];
  const id = typeof params.item === 'string' && UUID.test(params.item) ? params.item : null;
  const [items, counts, item, all] = await Promise.all([
    listAdmin(kind),
    adminCounts(),
    id ? getAdmin(id) : Promise.resolve(null),
    params.ver === 'lista' ? listAdmin(null) : null,
  ]);

  return (
    <Dashboard
      initialKind={kind}
      initialItems={items}
      initialCounts={counts}
      initialItem={item && item.kind === kind ? item : null}
      user={{ username: ctx.user.username ?? 'moderacao', role: ctx.user.role }}
      ops={shell.counts}
      hidden={shell.hidden}
      startNew={params.novo === '1'}
      initialAll={all}
    />
  );
}
