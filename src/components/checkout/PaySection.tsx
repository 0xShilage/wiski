import type { PublicCampaign, PublicItem } from '@/lib/catalog/types';
import type { CheckoutProps } from '@/lib/checkout/types';
import { seatMap } from '@/lib/seat-map';
import { viewerSeatKey } from '@/server/campaigns/seat';
import { PayPanel } from './PayPanel';

const ENTERS: Record<PublicItem['kind'], string> = {
  MOVIE: 'o filme entra',
  SERIES: 'a série entra',
  FRANCHISE: 'a franquia entra',
  ANIME: 'o anime entra',
};

/** The open payment on a title's page: the server's part of PayPanel (the seats, the words). */
export async function PaySection({
  item,
  campaign,
  checkout,
}: {
  item: PublicItem;
  campaign: PublicCampaign;
  checkout: CheckoutProps;
}) {
  return (
    <PayPanel
      to={item.kind === 'MOVIE' ? { movieId: item.id } : { campaignId: campaign.id ?? '' }}
      campaign={{
        goalCents: campaign.goalCents,
        raisedCents: campaign.raisedCents,
        remainingCents: campaign.remainingCents,
      }}
      map={seatMap(campaign, campaign.id ? await viewerSeatKey(campaign.id) : null)}
      enters={ENTERS[item.kind]}
      props={checkout}
    />
  );
}
