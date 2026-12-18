import type { Metadata } from 'next';
import { DarkGuide } from '@/components/guides/DarkGuide';
import { GUIDE_ID, seasonTools } from '@/lib/guides/dark-core';
import { DARK_S1 } from '@/lib/guides/dark-s1';
import { DARK_S2 } from '@/lib/guides/dark-s2';
import { guidePortraits } from '@/server/guides/portraits';

export const metadata: Metadata = {
  title: 'Guia de Winden: Dark sem spoilers',
  description:
    'Mapa de Winden, as épocas e as quatro famílias de Dark, 1ª e 2ª temporadas. Você diz até qual episódio assistiu; o guia não mostra nada além disso.',
};

/**
 * /guias/dark — Guia de Winden (2026-11-11): a spoiler-free companion to "Dark" for the live.
 * Static data (src/lib/guides/dark-s1.ts, dark-s2.ts); `?t=2` opens the second season
 * (2026-12-18) and `?ep=N` opens at episode N.
 */
export default async function DarkGuidePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const q = await searchParams;
  const n: 1 | 2 = q.t === '2' ? 2 : 1;
  const { clampEpisode } = seasonTools(n === 2 ? DARK_S2 : DARK_S1);
  const raw = q.ep;
  const fromUrl = typeof raw === 'string' && clampEpisode(raw) === Number(raw);
  return (
    <div className="wf-page">
      <header className="wf-guide__head">
        <p className="wf-guide__eyebrow">Guia sem spoilers · Dark, {n}ª temporada</p>
        <h1 className="wf-guide__h1">Guia de Winden</h1>
        <p className="wf-guide__lead">
          {n === 2
            ? 'Seis meses depois, de 21 a 27 de junho de 2020, e nos mesmos dias de outras épocas. Para quem já viu a 1ª temporada inteira: diga até qual episódio da 2ª você assistiu, e o mapa, as épocas e as famílias só mostram o que a série já mostrou até ali.'
            : 'Para acompanhar a série com a gente sem se perder. Diga até qual episódio você já assistiu: o mapa, as épocas e as famílias só mostram o que a série já mostrou até ali, e nada aqui explica os mistérios.'}
        </p>
      </header>
      <DarkGuide
        key={n}
        season={n}
        initialEp={fromUrl ? clampEpisode(raw) : 1}
        fromUrl={fromUrl}
        portraits={await guidePortraits(GUIDE_ID)}
      />
    </div>
  );
}
