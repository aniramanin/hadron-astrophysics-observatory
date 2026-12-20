import { localeTag } from '../../i18n/i18n.ts';
export const G_CONST = 6.6743e-11; // m^3 kg^-1 s^-2
export const C_CONST = 299792458; // m/s
export const SOLAR_MASS_KG = 1.98847e30; // kg
export const G_EARTH = 9.80665; // m/s^2
export const SECONDS_PER_YEAR = 365.25 * 86400; // 31,557,600 s

export type ProbeMode = 'stationary' | 'circular_orbit' | 'free_3d';

export interface BlackHolePreset {
  id: string;
  name: string;
  category: string;
  massSolar: number;
  spin: number;
  defaultRadiusRs: number;
  description: string;
  distanceLy: string;
}

export const BLACK_HOLE_PRESETS: BlackHolePreset[] = [
  {
    id: 'cygnus-x1',
    name: 'Cygnus X-1',
    category: 'Estelar',
    massSolar: 21.2,
    spin: 0.95,
    defaultRadiusRs: 2.2,
    description: 'Sistema binário de raios-X na constelação de Cisne com rotação extrema.',
    distanceLy: '7.200 anos-luz',
  },
  {
    id: 'sagittarius-a',
    name: 'Sagittarius A*',
    category: 'Supermassivo',
    massSolar: 4.297e6,
    spin: 0.52,
    defaultRadiusRs: 1.65,
    description: 'Buraco negro supermassivo no centro da Via Láctea.',
    distanceLy: '26.670 anos-luz',
  },
  {
    id: 'gargantua',
    name: 'Gargantua',
    category: 'Referência Cinemática',
    massSolar: 1.0e8,
    spin: 0.998,
    defaultRadiusRs: 0.555,
    description: 'Análogo de Kerr próximo ao limite extremo (1 hora orbital ≈ 7 anos terrestres).',
    distanceLy: 'Modelo Teórico',
  },
  {
    id: 'm87',
    name: 'M87*',
    category: 'Supermassivo',
    massSolar: 6.5e9,
    spin: 0.9,
    defaultRadiusRs: 1.4,
    description: 'Colosso no núcleo da galáxia Messier 87, primeiro horizonte imageado pelo EHT.',
    distanceLy: '53,5 milhões de anos-luz',
  },
];

export type ProbeRegimeStatus =
  | 'stable_orbit'
  | 'unstable_orbit'
  | 'ergosphere_hover'
  | 'photon_barrier'
  | 'inside_horizon';

export interface RelativisticTelemetry {
  /** Gravitational radius r_g = GM/c^2 in meters */
  rgMeters: number;
  /** Schwarzschild radius r_s = 2GM/c^2 in meters */
  rsMeters: number;
  /** Event horizon outer radius r_+ in units of r_s */
  rPlusRs: number;
  /** Event horizon outer radius r_+ in meters */
  rPlusMeters: number;
  /** Ergosphere equatorial radius in units of r_s (always 1.0 in equatorial plane) */
  rErgoRs: number;
  /** Prograde equatorial photon sphere radius in units of r_s */
  rPhotonRs: number;
  /** Prograde equatorial ISCO radius in units of r_s */
  rIscoRs: number;
  /** Current probe radius in units of r_s */
  radiusRs: number;
  /** Current probe radius in meters */
  radiusMeters: number;
  /** Altitude above the outer event horizon r_+ in meters */
  altitudeAboveHorizonMeters: number;
  /** Proper time rate d_tau / d_t (0..1) */
  timeDilationFactor: number;
  /** Coordinate time per unit proper time d_t / d_tau (>= 1) */
  inverseDilation: number;
  /** Gravitational / total redshift z = (dt/dtau) - 1 */
  redshiftZ: number;
  /** Observed wavelength in nm for a 532 nm green laser emitted by the probe */
  observedLaserNm: number;
  /** Local escape velocity as a fraction of c */
  escapeVelocityC: number;
  /** Orbital velocity as a fraction of c (0 if stationary ZAMO/hovering) */
  orbitalVelocityC: number;
  /** Orbital period measured by distant observer in seconds (Infinity if stationary) */
  orbitalPeriodCoordSec: number;
  /** Tidal acceleration gradient across a 2m probe (in m/s^2 and Earth g) */
  tidalGradientMs2: number;
  tidalGradientEarthG: number;
  /** Acceleration required to hover stationary (proper acceleration in Earth g) */
  hoverAccelerationG: number;
  /** Regime classification */
  status: ProbeRegimeStatus;
  statusLabel: string;
  isValid: boolean;
}

/**
 * Computes exact prograde equatorial ISCO in units of r_g = GM/c^2
 * via Bardeen-Press-Teukolsky (1972) formula.
 */
export function computeIscoRg(spin: number): number {
  const a = Math.max(0, Math.min(0.9999, spin));
  const oneMinusA2 = Math.max(1e-12, 1 - a * a);
  const z1 =
    1 +
    Math.cbrt(oneMinusA2) *
      (Math.cbrt(1 + a) + Math.cbrt(Math.max(0, 1 - a)));
  const z2 = Math.sqrt(3 * a * a + z1 * z1);
  return 3 + z2 - Math.sqrt(Math.max(0, (3 - z1) * (3 + z1 + 2 * z2)));
}

/**
 * Computes prograde equatorial photon sphere radius in units of r_g = GM/c^2.
 */
export function computePhotonSphereRg(spin: number): number {
  const a = Math.max(0, Math.min(0.9999, spin));
  return 2 * (1 + Math.cos((2 / 3) * Math.acos(-a)));
}

/**
 * Computes outer event horizon radius r_+ in units of r_g = GM/c^2.
 */
export function computeOuterHorizonRg(spin: number): number {
  const a = Math.max(0, Math.min(0.9999, spin));
  return 1 + Math.sqrt(Math.max(0, 1 - a * a));
}

/**
 * Computes full relativistic telemetry at radial distance `radiusRs` (in multiples of r_s = 2GM/c^2)
 * and polar inclination `cosTheta = y / r` (0 at equator, +-1 at poles).
 */
export function computeRelativisticTelemetry(
  massSolar: number,
  spin: number,
  radiusRs: number,
  mode: ProbeMode,
  cosTheta = 0
): RelativisticTelemetry {
  const safeMass = Math.max(1, massSolar);
  const aStar = Math.max(0, Math.min(0.9995, spin));
  const clampedCosTheta = Math.max(-1, Math.min(1, cosTheta));
  const sin2Theta = Math.max(0, 1 - clampedCosTheta * clampedCosTheta);
  const rgMeters = (G_CONST * safeMass * SOLAR_MASS_KG) / (C_CONST * C_CONST);
  const rsMeters = 2 * rgMeters;

  const rPlusRg = computeOuterHorizonRg(aStar);
  const rPhotonRg = computePhotonSphereRg(aStar);
  const rIscoRg = computeIscoRg(aStar);

  // Convert r_g units to r_s units (1 r_s = 2 r_g)
  const rPlusRs = rPlusRg / 2;
  // Ergosphere outer boundary at polar angle theta: r_ergo(theta) = 1 + sqrt(1 - a^2 cos^2(theta)) in r_g
  const rErgoRs = (1 + Math.sqrt(Math.max(0, 1 - aStar * aStar * clampedCosTheta * clampedCosTheta))) / 2;
  const rPhotonRs = rPhotonRg / 2;
  const rIscoRs = rIscoRg / 2;

  const rRg = radiusRs * 2;
  const radiusMeters = radiusRs * rsMeters;
  const rPlusMeters = rPlusRs * rsMeters;
  const altitudeAboveHorizonMeters = Math.max(0, radiusMeters - rPlusMeters);

  // Tidal gradient across 2m radial span: dg = 2GM * dr / r^3
  const dr = 2.0; // 2 meters (human / compact probe)
  const tidalGradientMs2 =
    (2 * G_CONST * safeMass * SOLAR_MASS_KG * dr) / Math.pow(Math.max(1, radiusMeters), 3);
  const tidalGradientEarthG = tidalGradientMs2 / G_EARTH;

  // Escape velocity (Schwarzschild-equivalent local Newtonian/relativistic radial escape parameter)
  const escapeVelocityC = Math.min(1, Math.sqrt(Math.min(1, rPlusRs / Math.max(rPlusRs, radiusRs))));

  // Inside event horizon check
  if (radiusRs <= rPlusRs) {
    return {
      rgMeters,
      rsMeters,
      rPlusRs,
      rPlusMeters,
      rErgoRs,
      rPhotonRs,
      rIscoRs,
      radiusRs,
      radiusMeters,
      altitudeAboveHorizonMeters: 0,
      timeDilationFactor: 0,
      inverseDilation: Infinity,
      redshiftZ: Infinity,
      observedLaserNm: Infinity,
      escapeVelocityC: 1,
      orbitalVelocityC: 1,
      orbitalPeriodCoordSec: Infinity,
      tidalGradientMs2,
      tidalGradientEarthG,
      hoverAccelerationG: Infinity,
      status: 'inside_horizon',
      statusLabel: 'Abaixo do Horizonte de Eventos',
      isValid: false,
    };
  }

  let timeDilationFactor = 1;
  let orbitalVelocityC = 0;
  let orbitalPeriodCoordSec = Infinity;
  let hoverAccelerationG = 0;
  let status: ProbeRegimeStatus = 'stable_orbit';
  let statusLabel = 'Região Estável';
  let isValid = true;

  if (mode === 'stationary' || mode === 'free_3d') {
    const r = rRg;
    const a2 = aStar * aStar;
    const sigma = r * r + a2 * clampedCosTheta * clampedCosTheta;
    const delta = r * r - 2 * r + a2;
    const r2a2 = r * r + a2;
    const bigA = r2a2 * r2a2 - delta * a2 * sin2Theta;
    const lapseSq = Math.max(0, (delta * sigma) / Math.max(1e-12, bigA));
    timeDilationFactor = Math.sqrt(lapseSq);

    const newtonianG = (G_CONST * safeMass * SOLAR_MASS_KG) / (radiusMeters * radiusMeters);
    hoverAccelerationG =
      timeDilationFactor > 1e-12 ? newtonianG / timeDilationFactor / G_EARTH : Infinity;

    if (aStar > 0.01 && radiusRs <= rErgoRs) {
      status = 'ergosphere_hover';
      statusLabel = 'Ergosfera (Arrasto de Referencial ZAMO)';
    } else if (radiusRs < rPhotonRs) {
      status = 'unstable_orbit';
      statusLabel = 'Abaixo da Esfera de Fótons';
    } else {
      status = 'stable_orbit';
      statusLabel = mode === 'free_3d' ? 'Navegação Livre 3D' : 'Pairamento Estacionário Nominal';
    }
  } else {
    if (radiusRs <= rPhotonRs) {
      return {
        rgMeters,
        rsMeters,
        rPlusRs,
        rPlusMeters,
        rErgoRs,
        rPhotonRs,
        rIscoRs,
        radiusRs,
        radiusMeters,
        altitudeAboveHorizonMeters,
        timeDilationFactor: 0,
        inverseDilation: Infinity,
        redshiftZ: Infinity,
        observedLaserNm: Infinity,
        escapeVelocityC,
        orbitalVelocityC: 1,
        orbitalPeriodCoordSec: Infinity,
        tidalGradientMs2,
        tidalGradientEarthG,
        hoverAccelerationG: 0,
        status: 'photon_barrier',
        statusLabel: 'Órbita Impossível (≤ Esfera de Fótons)',
        isValid: false,
      };
    }

    const r = rRg;
    const numeratorSq = Math.max(0, r * r - 3 * r + 2 * aStar * Math.sqrt(r));
    const denom = Math.pow(r, 1.5) + aStar;
    timeDilationFactor = Math.min(1, (Math.sqrt(numeratorSq) * Math.sqrt(r)) / denom);

    const omega = C_CONST / (rgMeters * denom);
    orbitalPeriodCoordSec = (2 * Math.PI) / omega;

    const delta = r * r - 2 * r + aStar * aStar;
    const aBar = r * r + aStar * aStar + (2 * aStar * aStar) / r;
    const omegaZamo = (2 * aStar) / (r * aBar);
    const omegaNorm = 1 / denom;
    const vPhi = ((aBar / Math.sqrt(Math.max(1e-12, delta))) * (omegaNorm - omegaZamo)) / r;
    orbitalVelocityC = Math.min(0.999999, Math.abs(vPhi * r));
    if (aStar < 1e-4) {
      orbitalVelocityC = Math.min(0.999999, Math.sqrt(1 / Math.max(1.0001, r - 2)));
    }

    hoverAccelerationG = 0;

    if (radiusRs < rIscoRs) {
      status = 'unstable_orbit';
      statusLabel = 'Órbita Instável (< ISCO)';
    } else {
      status = 'stable_orbit';
      statusLabel = 'Órbita Circular Estável';
    }
  }

  const inverseDilation =
    timeDilationFactor > 1e-15 ? 1 / timeDilationFactor : Infinity;
  const redshiftZ = Math.max(0, inverseDilation - 1);
  const observedLaserNm = 532 * (1 + redshiftZ);

  return {
    rgMeters,
    rsMeters,
    rPlusRs,
    rPlusMeters,
    rErgoRs,
    rPhotonRs,
    rIscoRs,
    radiusRs,
    radiusMeters,
    altitudeAboveHorizonMeters,
    timeDilationFactor,
    inverseDilation,
    redshiftZ,
    observedLaserNm,
    escapeVelocityC,
    orbitalVelocityC,
    orbitalPeriodCoordSec,
    tidalGradientMs2,
    tidalGradientEarthG,
    hoverAccelerationG,
    status,
    statusLabel,
    isValid,
  };
}

export function formatDurationPt(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds)) return '∞ (Tempo Congelado)';
  if (totalSeconds < 1e-3) return `${(totalSeconds * 1e6).toFixed(1)} µs`;
  if (totalSeconds < 1) return `${(totalSeconds * 1000).toFixed(1)} ms`;
  if (totalSeconds < 60) return `${totalSeconds.toFixed(2)} s`;
  if (totalSeconds < 3600) {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins} min ${secs.toFixed(1)} s`;
  }
  if (totalSeconds < 86400) {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    return `${hrs} h ${mins} min`;
  }
  const days = totalSeconds / 86400;
  if (days < 365.25) {
    return `${days.toFixed(2)} dias`;
  }
  const years = totalSeconds / SECONDS_PER_YEAR;
  if (years < 1000) {
    return `${years.toFixed(2)} anos`;
  }
  if (years < 1e6) {
    return `${(years / 1e3).toFixed(2)} mil anos`;
  }
  if (years < 1e9) {
    return `${(years / 1e6).toFixed(2)} milhões de anos`;
  }
  return `${(years / 1e9).toExponential(2)} bi anos`;
}

export function formatClockDisplay(totalSeconds: number): {
  main: string;
  sub: string;
} {
  if (!Number.isFinite(totalSeconds)) {
    return { main: '--:--:--.--', sub: 'Horizonte atingido' };
  }

  const years = Math.floor(totalSeconds / SECONDS_PER_YEAR);
  const remAfterYears = totalSeconds % SECONDS_PER_YEAR;
  const days = Math.floor(remAfterYears / 86400);
  const remAfterDays = remAfterYears % 86400;

  const hours = Math.floor(remAfterDays / 3600);
  const minutes = Math.floor((remAfterDays % 3600) / 60);
  const secs = Math.floor(remAfterDays % 60);
  const centis = Math.floor((totalSeconds % 1) * 100);

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  const cc = String(centis).padStart(2, '0');

  let sub = 'Dia 0';
  if (years >= 1e6) {
    sub = `${(totalSeconds / SECONDS_PER_YEAR).toExponential(2)} anos`;
  } else if (years > 0) {
    sub = `${years.toLocaleString(localeTag())} ${years === 1 ? 'ano' : 'anos'}, ${days} d`;
  } else if (days > 0) {
    sub = `${days} ${days === 1 ? 'dia' : 'dias'}`;
  }

  return {
    main: `${hh}:${mm}:${ss}.${cc}`,
    sub,
  };
}

export function formatDistancePt(meters: number): string {
  if (!Number.isFinite(meters)) return '—';
  if (meters < 1000) return `${meters.toFixed(1)} m`;
  const km = meters / 1000;
  if (km < 1e6) return `${km.toLocaleString(localeTag(), { maximumFractionDigits: 1 })} km`;
  const au = meters / 1.495978707e11;
  if (au < 0.05) return `${(km / 1e6).toFixed(2)} milhões km`;
  if (au < 1000) return `${au.toFixed(2)} UA`;
  return `${(meters / 9.460730472e15).toFixed(3)} anos-luz`;
}

export function formatMassSolarPt(massSolar: number): string {
  if (massSolar < 1000) return `${massSolar.toFixed(1)} M☉`;
  if (massSolar < 1e6) return `${(massSolar / 1e3).toFixed(2)}×10³ M☉`;
  const exp = Math.floor(Math.log10(massSolar));
  const mant = massSolar / Math.pow(10, exp);
  return `${mant.toFixed(2)}×10^${exp} M☉`;
}

export function formatWavelengthPt(nm: number): { value: string; band: string } {
  if (!Number.isFinite(nm)) return { value: '∞', band: 'Sem Sinal' };
  if (nm < 700) return { value: `${nm.toFixed(1)} nm`, band: 'Visível' };
  if (nm < 1e6) return { value: `${(nm / 1000).toFixed(2)} µm`, band: 'Infravermelho' };
  if (nm < 1e9) return { value: `${(nm / 1e6).toFixed(2)} mm`, band: 'Micro-ondas' };
  return { value: `${(nm / 1e9).toFixed(2)} m`, band: 'Rádio' };
}
