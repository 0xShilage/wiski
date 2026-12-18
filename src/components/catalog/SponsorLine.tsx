import { PontoInk } from '@/components/brand/generated';
import { IconCheck } from '@/components/ui/icons';
import type { PublicItem } from '@/lib/catalog/types';
import { formatBRL, MIN_CONTRIBUTION_CENTS } from '@/lib/catalog/pricing';
import Link from 'next/link';

type MovieState = Pick<PublicItem, 'slug' | 'state' | 'sponsorName' | 'campaign'>;

const MIN = formatBRL(MIN_CONTRIBUTION_CENTS).replace(',00', '');

/**
 * A movie's call to action (design §2, O8). Since 2026-12-18 movies are crowdfunded: "Contribuir"
 * goes to the vaquinha on the detail page; a movie one sponsor paid before then stays
 * "Patrocinado".
 */
export function SponsorCta({ item, className = '' }: { item: MovieState; className?: string }) {
  if (item.state === 'SPONSORED') {
    return (
      <span className={`wf-btn wf-btn--done ${className}`} aria-disabled="true">
        {item.campaign ? 'Meta atingida' : 'Patrocinado'} <IconCheck />
      </span>
    );
  }
  if (item.state === 'RESERVED' || item.state === 'PAUSED') {
    return (
      <span className={`wf-btn wf-btn--done ${className}`} aria-disabled="true">
        {item.state === 'RESERVED' ? 'Reservado' : 'Contribuições pausadas'}
      </span>
    );
  }
  return (
    <Link href={`/filmes/${item.slug}#contribuir`} className={`wf-btn wf-btn--neon ${className}`}>
      <PontoInk aria-hidden className="size-3" />
      Contribuir
    </Link>
  );
}

export function priceLine(item: MovieState): { lead: string; amount: string | null; rest: string } {
  if (item.state === 'SPONSORED') {
    return {
      lead: item.campaign
        ? 'Meta atingida'
        : item.sponsorName
          ? `Patrocinado por ${item.sponsorName}`
          : 'Patrocinado',
      amount: null,
      rest: ' · entra numa das próximas sessões da live',
    };
  }
  if (item.state === 'RESERVED') {
    return {
      lead: 'Reservado: alguém está pagando o Pix deste filme.',
      amount: null,
      rest: ' Se não for concluído em até 35 minutos, ele volta a ficar disponível.',
    };
  }
  const c = item.campaign;
  if (!c) return { lead: '', amount: null, rest: '' };
  if (item.state === 'PAUSED') {
    return {
      lead: 'Vaquinha: ',
      amount: formatBRL(c.raisedCents),
      rest: ` de ${formatBRL(c.goalCents)} · prazo encerrado, aguardando prorrogação`,
    };
  }
  return c.raisedCents > 0
    ? {
        lead: 'Vaquinha: ',
        amount: formatBRL(c.raisedCents),
        rest: ` de ${formatBRL(c.goalCents)} · qualquer valor a partir de ${MIN}`,
      }
    : {
        lead: 'Vaquinha: meta de ',
        amount: formatBRL(c.goalCents),
        rest: ` · qualquer valor a partir de ${MIN}`,
      };
}

export function PriceLine({ item, className }: { item: MovieState; className?: string }) {
  const p = priceLine(item);
  if (!p.lead && !p.amount && !p.rest) return null;
  return (
    <p className={className}>
      {p.lead}
      {p.amount ? <b>{p.amount}</b> : null}
      {p.rest}
    </p>
  );
}
