/**
 * Runtime environment helpers.
 *
 * `VITE_STATIC=true` builds the app for static hosting (GitHub Pages), where the Express
 * server in server.ts is not available. Services that allow cross-origin requests
 * (CDS hips2fits sky survey, ipwho.is, OpenStreetMap Nominatim) are then called directly
 * from the browser; server-only features report a clear message instead of failing.
 */
import { localeTag } from '../i18n/i18n.ts';

export const IS_STATIC = import.meta.env.VITE_STATIC === 'true';

export const SERVER_ONLY_MESSAGE =
  'Esta função precisa do servidor do Hadron. Rode o projeto localmente (npm run dev) para consultar arquivos ao vivo e usar a IA.';

export function assertServerAvailable(): void {
  if (IS_STATIC) throw new Error(SERVER_ONLY_MESSAGE);
}

/** Resolve a file in /public against the deploy base path. */
export function publicAsset(path: string): string {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
}

const ALLOWED_HIPS = new Set(['CDS/P/DSS2/color', 'CDS/P/DSS2/red', 'CDS/P/2MASS/color', 'CDS/P/Mellinger/color']);

export function skyTileUrl(hips: string, raDeg: number, decDeg: number, fovDeg: number, width = 768): string {
  if (!IS_STATIC) {
    return `/api/sky-tile?hips=${encodeURIComponent(hips)}&ra=${raDeg.toFixed(4)}&dec=${decDeg.toFixed(4)}&fov=${fovDeg.toFixed(4)}&width=${width}`;
  }
  const url = new URL('https://alasky.cds.unistra.fr/hips-image-services/hips2fits');
  const w = String(Math.min(1024, Math.max(256, width)));
  url.searchParams.set('hips', ALLOWED_HIPS.has(hips) ? hips : 'CDS/P/DSS2/color');
  url.searchParams.set('ra', ((((raDeg % 360) + 360) % 360)).toFixed(4));
  url.searchParams.set('dec', Math.max(-89.9, Math.min(89.9, decDeg)).toFixed(4));
  url.searchParams.set('fov', Math.max(0.15, Math.min(35, fovDeg)).toFixed(4));
  url.searchParams.set('width', w);
  url.searchParams.set('height', w);
  url.searchParams.set('format', 'jpg');
  url.searchParams.set('projection', 'STG');
  url.searchParams.set('rotation_angle', '0');
  return url.toString();
}

export async function fetchNetworkLocation(signal: AbortSignal): Promise<Response> {
  if (!IS_STATIC) return fetch('/api/geolocate', { signal });
  const upstream = await fetch('https://ipwho.is/', { signal });
  const data = (await upstream.json()) as {
    success?: boolean;
    latitude?: number;
    longitude?: number;
    city?: string;
    region?: string;
    country?: string;
  };
  if (!data.success || typeof data.latitude !== 'number' || typeof data.longitude !== 'number') {
    return new Response(JSON.stringify({ error: 'no coordinates' }), { status: 502 });
  }
  return new Response(
    JSON.stringify({
      lat: data.latitude,
      lon: data.longitude,
      city: data.city ? `${data.city}${data.region ? `, ${data.region}` : ''}` : undefined,
      region: [data.region, data.country].filter(Boolean).join(' · '),
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}

export async function fetchReverseGeocode(lat: number, lon: number, signal: AbortSignal): Promise<Response> {
  if (!IS_STATIC) return fetch(`/api/reverse-geocode?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`, { signal });
  const lang = localeTag();
  const upstream = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&accept-language=${lang}`,
    { signal }
  );
  if (!upstream.ok) return new Response('{}', { status: 502 });
  const data = (await upstream.json()) as {
    address?: { city?: string; town?: string; village?: string; municipality?: string; state?: string; country?: string };
  };
  const a = data.address || {};
  return new Response(
    JSON.stringify({
      city: a.city || a.town || a.village || a.municipality || '',
      region: [a.state, a.country].filter(Boolean).join(' · '),
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}
