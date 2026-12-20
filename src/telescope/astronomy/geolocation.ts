import { ObservatorySite } from './types.ts';

export interface GeoDetectionResult {
  site: ObservatorySite;
  source: 'gps' | 'network' | 'timezone';
  accuracyMeters?: number;
}

const TIMEZONE_FALLBACKS: Record<string, { name: string; region: string; lat: number; lon: number; elev: number }> = {
  'America/Sao_Paulo': { name: 'São Paulo', region: 'Sudeste · Brasil', lat: -23.5505, lon: -46.6333, elev: 760 },
  'America/Fortaleza': { name: 'Fortaleza', region: 'Nordeste · Brasil', lat: -3.7319, lon: -38.5267, elev: 21 },
  'America/Recife': { name: 'Recife', region: 'Nordeste · Brasil', lat: -8.0476, lon: -34.877, elev: 10 },
  'America/Bahia': { name: 'Salvador', region: 'Nordeste · Brasil', lat: -12.9714, lon: -38.5014, elev: 8 },
  'America/Belem': { name: 'Belém', region: 'Norte · Brasil', lat: -1.4558, lon: -48.4902, elev: 10 },
  'America/Manaus': { name: 'Manaus', region: 'Norte · Brasil', lat: -3.119, lon: -60.0217, elev: 92 },
  'America/Cuiaba': { name: 'Cuiabá', region: 'Centro-Oeste · Brasil', lat: -15.6014, lon: -56.0979, elev: 165 },
  'America/Campo_Grande': { name: 'Campo Grande', region: 'Centro-Oeste · Brasil', lat: -20.4697, lon: -54.6201, elev: 592 },
  'America/Porto_Velho': { name: 'Porto Velho', region: 'Norte · Brasil', lat: -8.7619, lon: -63.9039, elev: 85 },
  'America/Rio_Branco': { name: 'Rio Branco', region: 'Norte · Brasil', lat: -9.9754, lon: -67.8249, elev: 153 },
  'America/Buenos_Aires': { name: 'Buenos Aires', region: 'Argentina', lat: -34.6037, lon: -58.3816, elev: 25 },
  'America/Santiago': { name: 'Santiago', region: 'Chile', lat: -33.4489, lon: -70.6693, elev: 570 },
  'Europe/Lisbon': { name: 'Lisboa', region: 'Portugal', lat: 38.7223, lon: -9.1393, elev: 2 },
  'America/New_York': { name: 'Nova York', region: 'Costa Leste · EUA', lat: 40.7128, lon: -74.006, elev: 10 },
  'America/Los_Angeles': { name: 'Los Angeles', region: 'Califórnia · EUA', lat: 34.0522, lon: -118.2437, elev: 89 },
  'Europe/London': { name: 'Londres', region: 'Reino Unido', lat: 51.5074, lon: -0.1278, elev: 11 },
};

export function getTimezoneEstimatedSite(): ObservatorySite {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
  const match = TIMEZONE_FALLBACKS[tz];
  if (match) {
    return {
      id: 'user_location',
      name: `${match.name} (Local Atual)`,
      region: `${match.region} · Fuso ${tz}`,
      lat: match.lat,
      lon: match.lon,
      elevationM: match.elev,
      bortle: 6,
    };
  }
  const offsetHours = -new Date().getTimezoneOffset() / 60;
  const approxLon = Math.max(-180, Math.min(180, offsetHours * 15));
  return {
    id: 'user_location',
    name: 'Sua Localização (Estimada)',
    region: `Fuso ${tz}`,
    lat: -23.55,
    lon: approxLon,
    elevationM: 400,
    bortle: 5,
  };
}

export async function reverseGeocodeLabel(
  lat: number,
  lon: number
): Promise<{ city: string; region: string } | null> {
  try {
    const resp = await fetch(
      `/api/reverse-geocode?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`,
      { signal: AbortSignal.timeout(4500) }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as { city?: string; region?: string };
    if (data.city) {
      return {
        city: data.city,
        region: data.region || 'Localização GPS em tempo real',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function detectNetworkLocation(): Promise<GeoDetectionResult | null> {
  try {
    const resp = await fetch('/api/geolocate', {
      signal: AbortSignal.timeout(4500),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      lat?: number;
      lon?: number;
      city?: string;
      region?: string;
    };
    if (
      typeof data.lat === 'number' &&
      typeof data.lon === 'number' &&
      Number.isFinite(data.lat) &&
      Number.isFinite(data.lon)
    ) {
      return {
        source: 'network',
        site: {
          id: 'user_location',
          name: data.city || 'Sua Localização Atual',
          region: data.region || 'Detecção aproximada por rede',
          lat: data.lat,
          lon: data.lon,
          elevationM: 500,
          bortle: 6,
        },
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function requestBrowserGPS(): Promise<GeoDetectionResult> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Geolocalização indisponível neste navegador'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const elev =
          typeof pos.coords.altitude === 'number' && Number.isFinite(pos.coords.altitude)
            ? Math.round(pos.coords.altitude)
            : 450;
        const acc = Math.round(pos.coords.accuracy || 0);

        const place = await reverseGeocodeLabel(lat, lon);

        resolve({
          source: 'gps',
          accuracyMeters: acc,
          site: {
            id: 'user_location',
            name: place ? place.city : 'Sua Localização (GPS)',
            region: place
              ? `${place.region} · GPS`
              : `GPS em tempo real (${lat.toFixed(2)}°, ${lon.toFixed(2)}°)`,
            lat,
            lon,
            elevationM: elev,
            bortle: 5,
          },
        });
      },
      (err) => {
        reject(err);
      },
      {
        enableHighAccuracy: false,
        timeout: 9000,
        maximumAge: 300000,
      }
    );
  });
}
