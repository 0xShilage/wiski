import type { PublicCampaign } from '@/lib/catalog/types';
import { seatMap } from '@/lib/seat-map';
import { viewerSeatKey } from '@/server/campaigns/seat';
import { SeatRoom } from './SeatRoom';

/**
 * "A sala" (2026-11-11): the campaign as a little cinema — the goal is a full house, the money
 * raised fills the seats (best seats first), pending Pix shows as "reservado", and a viewer who
 * contributed sees one gold "seu lugar". The picture is decorative for screen readers: the SVG's
 * label and the caption say the same in words. No names on any seat.
 */
export async function SeatMap({ campaign }: { campaign: PublicCampaign }) {
  const map = seatMap(campaign, campaign.id ? await viewerSeatKey(campaign.id) : null);
  const mine = map.seats.some((s) => s.mine);
  const label =
    `Sala de cinema da campanha: ${map.percent}% da meta, ${map.taken} de ${map.total} lugares ` +
    `ocupados${map.held ? `, ${map.held} reservados` : ''}${mine ? ', um deles é o seu' : ''}.`;
  return (
    <figure className="wf-seatmap">
      <SeatRoom map={map} label={label} />
      <figcaption className="wf-seatmap__caption">
        <span className="wf-seatmap__pct">
          Sala <strong>{map.percent}%</strong> cheia
        </span>
        <span className="wf-seatmap__legend" aria-hidden="true">
          <span className="wf-seatmap__key wf-seatmap__key--taken">ocupado</span>
          {map.held ? (
            <span className="wf-seatmap__key wf-seatmap__key--held">reservado</span>
          ) : null}
          {mine ? <span className="wf-seatmap__key wf-seatmap__key--mine">seu lugar</span> : null}
          <span className="wf-seatmap__key wf-seatmap__key--free">livre</span>
        </span>
      </figcaption>
    </figure>
  );
}
