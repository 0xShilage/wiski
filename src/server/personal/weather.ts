import 'server-only';
import { z } from 'zod';
import type { City } from '@/lib/personal/cities';
import { getEnv } from '../env';
import { logger } from '../log';

/**
 * The weather block (2026-12-24): MET Norway's open forecast (CC BY 4.0, credited on the block).
 * Their terms ask for a person's acceptance, a name in the User-Agent and no needless requests:
 * nothing is asked until someone picks a city and accepts, and an answer is kept for an hour.
 */
const URL_ = 'https://api.met.no/weatherapi/locationforecast/2.0/compact';
const HOUR = 3_600_000;

export type Weather = {
  now: number;
  min: number;
  max: number;
  sky: 'sol' | 'lua' | 'nuvens' | 'nublado' | 'chuva' | 'trovoada' | 'neblina';
  label: string;
};

const schema = z.object({
  properties: z.object({
    timeseries: z
      .array(
        z.object({
          time: z.string(),
          data: z.object({
            instant: z.object({ details: z.object({ air_temperature: z.number() }) }),
            next_1_hours: z.object({ summary: z.object({ symbol_code: z.string() }) }).optional(),
            next_6_hours: z.object({ summary: z.object({ symbol_code: z.string() }) }).optional(),
          }),
        }),
      )
      .min(1),
  }),
});

function sky(code: string): Pick<Weather, 'sky' | 'label'> {
  if (code.includes('thunder')) return { sky: 'trovoada', label: 'Trovoada' };
  if (code.includes('rain') || code.includes('sleet')) return { sky: 'chuva', label: 'Chuva' };
  if (code.startsWith('fog')) return { sky: 'neblina', label: 'Neblina' };
  if (code.startsWith('cloudy')) return { sky: 'nublado', label: 'Nublado' };
  if (code.startsWith('partlycloudy')) return { sky: 'nuvens', label: 'Algumas nuvens' };
  return code.endsWith('_night')
    ? { sky: 'lua', label: 'Céu limpo' }
    : { sky: 'sol', label: 'Céu limpo' };
}

/** What the block shows, from MET's answer: now, and the lowest and highest of the next 24 h. */
export function readForecast(raw: unknown, now = new Date()): Weather | null {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return null;
  const all = parsed.data.properties.timeseries;
  const at = (t: string) => Date.parse(t);
  const current = all.filter((s) => at(s.time) <= now.getTime()).at(-1) ?? all[0]!;
  const day = all
    .filter((s) => at(s.time) >= at(current.time) && at(s.time) <= at(current.time) + 24 * HOUR)
    .map((s) => s.data.instant.details.air_temperature);
  const code = (current.data.next_1_hours ?? current.data.next_6_hours)?.summary.symbol_code ?? '';
  return {
    now: Math.round(current.data.instant.details.air_temperature),
    min: Math.round(Math.min(...day)),
    max: Math.round(Math.max(...day)),
    ...sky(code),
  };
}

const kept = new Map<string, { at: number; value: Weather | null }>();

export async function weatherFor(city: City): Promise<Weather | null> {
  const have = kept.get(city.id);
  // a failure is not asked again for ten minutes
  if (have && Date.now() - have.at < (have.value ? HOUR : HOUR / 6)) return have.value;
  const url = new URL(URL_);
  url.search = new URLSearchParams({ lat: String(city.lat), lon: String(city.lon) }).toString();
  let value: Weather | null = null;
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': `Wiski/1.0 ${getEnv().APP_ORIGIN}` },
      redirect: 'error',
      signal: AbortSignal.timeout(4_000),
    });
    if (res.ok) value = readForecast(await res.json());
    else logger.warn({ status: res.status }, 'weather answered an error');
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : 'unknown' }, 'weather request failed');
  }
  kept.set(city.id, { at: Date.now(), value });
  return value;
}
