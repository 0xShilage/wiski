import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { PostMaker } from '@/components/social/PostMaker';
import { socialPage } from '@/components/social/social-page';
import { readPersonal } from '@/server/personal/store';

export const metadata: Metadata = { title: 'Criar post' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : null);

/** /admin/criar-post?post=…|?modelo=… — script, slides and caption of a post (2026-12-24). */
export default async function CriarPostPage({ searchParams }: Props) {
  const p = await socialPage('criar-post', ['post', 'case']);
  if ('gate' in p) return p.gate;
  const [q, { note }] = await Promise.all([searchParams, readPersonal(p.ctx.user.id, ['note'])]);
  const post = one(q.post);
  const template = one(q.modelo);
  return (
    <AdminShell active="criar-post" {...p.shell}>
      <PostMaker
        key={`${post}|${template}`}
        now={p.now}
        posts={p.records.post}
        cases={p.records.case}
        openId={post}
        template={template}
        notes={note}
      />
    </AdminShell>
  );
}
