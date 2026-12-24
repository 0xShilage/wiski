import 'server-only';
import { FEED_KEYS } from '@/lib/feeds/types';
import { NETWORKS } from '@/lib/social/options';
import { chatBotConfigured } from '../chat/bot';
import { db } from '../db';
import { isMpConfigured } from '../payments/mercadopago/client';
import { personalKeyReady } from '../personal/crypto';
import { calendarConfigured } from '../personal/google-calendar';
import { redis } from '../redis';
import { readSeStatus } from '../subathon/streamelements';
import { AUDIT_LAST_KEY, WORKER_SEEN_KEY } from './health-keys';

/**
 * Site › Ajustes, "Saúde do site" (2026-12-24): what the panel itself can see, in words, never an
 * address, a version or a key. The server's own alarms stay where they are (deploy guide).
 */
export type HealthItem = {
  id: string;
  label: string;
  state: 'ok' | 'atencao' | 'erro' | 'desligado';
  note: string;
};

const when = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: 'numeric',
  month: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

async function timed(run: () => Promise<unknown>): Promise<number | null> {
  const t = performance.now();
  try {
    await Promise.race([
      run(),
      new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 3_000)),
    ]);
    return Math.round(performance.now() - t);
  } catch {
    return null;
  }
}
const cached = (key: string) =>
  redis()
    .get(key)
    .catch(() => null);

export async function siteHealth(now = new Date()): Promise<HealthItem[]> {
  const old = new Date(now.getTime() - 10 * 60_000);
  const [dbMs, redisMs, worker, audit, se, late, last, feeds, social] = await Promise.all([
    timed(() => db().appSetting.count()),
    timed(() => redis().ping()),
    cached(WORKER_SEEN_KEY),
    cached(AUDIT_LAST_KEY),
    readSeStatus(),
    db()
      .webhookEvent.count({ where: { outcome: 'RECEIVED', receivedAt: { lt: old } } })
      .catch(() => 0),
    db()
      .webhookEvent.findFirst({ orderBy: { receivedAt: 'desc' }, select: { receivedAt: true } })
      .catch(() => null),
    db()
      .feedCache.findMany({ select: { key: true, error: true } })
      .catch(() => []),
    db()
      .socialAccount.findMany({
        where: { on: true },
        select: { network: true, error: true, syncedAt: true },
      })
      .catch(() => []),
  ]);
  const answer = (id: string, label: string, ms: number | null): HealthItem => ({
    id,
    label,
    state: ms === null ? 'erro' : ms > 500 ? 'atencao' : 'ok',
    note: ms === null ? 'Não respondeu' : `Respondeu em ${ms} ms`,
  });
  const workerOk = worker !== null && now.getTime() - Number(worker) < 3 * 60_000;
  const check = audit ? (JSON.parse(audit) as { ok: boolean; at: string }) : null;
  const pay = isMpConfigured();
  const failing = feeds.filter((f) => f.error).length;
  const ended = NETWORKS.filter((n) =>
    social.some((a) => a.network === n.id && /^(?:renovar|permissao)/.test(a.error ?? '')),
  ).map((n) => n.label);
  const socialBad = social.filter(
    (a) => a.error || !a.syncedAt || now.getTime() - a.syncedAt.getTime() > 2 * 3_600_000,
  ).length;
  const seOff = !se || se.state === 'disabled';
  return [
    answer('banco', 'Banco de dados', dbMs),
    answer('memoria', 'Memória rápida', redisMs),
    {
      id: 'tarefas',
      label: 'Tarefas automáticas',
      state: workerOk ? 'ok' : 'erro',
      note: workerOk
        ? 'Rodando: pagamentos, vaquinhas, avisos e listas'
        : 'Sem sinal. Um Pix pago pode demorar a entrar',
    },
    {
      id: 'pagamentos',
      label: 'Mercado Pago',
      state: !pay ? 'desligado' : late ? 'atencao' : 'ok',
      note: !pay
        ? 'Não configurado neste servidor'
        : late
          ? `${late} ${late === 1 ? 'aviso esperando' : 'avisos esperando'} há mais de 10 minutos`
          : last
            ? `Último aviso de pagamento em ${when.format(last.receivedAt)}`
            : 'Ligado, sem nenhum aviso ainda',
    },
    {
      id: 'chat',
      label: 'Bot do chat',
      state: chatBotConfigured() ? 'ok' : 'desligado',
      note: chatBotConfigured() ? 'Configurado' : 'Não configurado neste servidor',
    },
    {
      id: 'streamelements',
      label: 'StreamElements',
      state: seOff ? 'desligado' : se.state === 'connected' ? 'ok' : 'atencao',
      note: seOff
        ? 'Só é usado no subathon'
        : se.state === 'connected'
          ? 'Conectado'
          : 'Tentando conectar',
    },
    {
      id: 'historico',
      label: 'Histórico',
      state: !check ? 'atencao' : check.ok ? 'ok' : 'erro',
      note: !check
        ? 'Ainda não conferido. O site confere todo dia, às 3:30'
        : check.ok
          ? `Conferido em ${when.format(new Date(check.at))}, nenhuma linha mexida`
          : 'Uma linha foi mexida. Fale com o Desenvolvedor hoje',
    },
    {
      id: 'listas',
      label: 'Notícias e listas de fora',
      state: failing > 2 ? 'atencao' : 'ok',
      note: failing
        ? `${failing} de ${FEED_KEYS.length} não responderam na última busca`
        : 'Nenhuma falha na última busca',
    },
    {
      id: 'redes',
      label: 'Números das redes sociais',
      state: !social.length ? 'desligado' : ended.length || socialBad > 1 ? 'atencao' : 'ok',
      note: !social.length
        ? 'Nenhuma rede conectada'
        : ended.length
          ? `Conectar de novo em Plataformas: ${ended.join(', ')}`
          : `${social.length - socialBad} de ${social.length} lidas na última hora`,
    },
    {
      id: 'cofre',
      label: 'Vida pessoal cifrada',
      state: personalKeyReady() ? 'ok' : 'erro',
      note: !personalKeyReady()
        ? 'A chave não está no servidor'
        : calendarConfigured()
          ? 'A chave está no servidor'
          : 'A chave está no servidor. Falta configurar o Google',
    },
  ];
}
