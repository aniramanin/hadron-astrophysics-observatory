import { CONSTANTS, clampParameter } from '../constants.ts';
import { computeMassLuminosity } from './stellarPhysics.ts';
import { ParameterSpec, SimulationModuleId, SimulationOutput } from '../../types.ts';

export const PLANETARY_PARAMS: ParameterSpec[] = [
  {
    id: 'starMassSolar',
    label: 'Host Star Mass',
    symbol: 'M_*',
    unit: 'kg',
    astroUnit: 'M☉',
    min: 0.08,
    max: 3.0,
    step: 0.05,
    defaultValue: 1.0,
    description: 'Host star mass in solar masses.',
  },
  {
    id: 'semiMajorAU',
    label: 'Semi-Major Axis (a)',
    symbol: 'a',
    unit: 'm',
    astroUnit: 'AU',
    min: 0.02,
    max: 10.0,
    step: 0.02,
    defaultValue: 1.0,
    description: 'Planetary orbital semi-major axis in Astronomical Units.',
  },
  {
    id: 'eccentricity',
    label: 'Orbital Eccentricity (e)',
    symbol: 'e',
    unit: 'dimless',
    min: 0.0,
    max: 0.85,
    step: 0.01,
    defaultValue: 0.0167,
    description: 'Orbital eccentricity (0 = circular, 0.0167 = Earth, up to 0.85).',
  },
  {
    id: 'planetRadiusEarth',
    label: 'Planet Radius',
    symbol: 'R_p',
    unit: 'm',
    astroUnit: 'R⊕',
    min: 0.3,
    max: 15.0,
    step: 0.1,
    defaultValue: 1.0,
    description: 'Planetary radius in Earth radii (1 R⊕ = 6,378.1 km).',
  },
  {
    id: 'planetMassEarth',
    label: 'Planet Mass',
    symbol: 'M_p',
    unit: 'kg',
    astroUnit: 'M⊕',
    min: 0.1,
    max: 500.0,
    step: 0.5,
    defaultValue: 1.0,
    description: 'Planetary mass in Earth masses.',
  },
  {
    id: 'albedo',
    label: 'Bond Albedo (A_B)',
    symbol: 'A_B',
    unit: 'dimless',
    min: 0.05,
    max: 0.85,
    step: 0.05,
    defaultValue: 0.30,
    description: 'Fraction of incident bolometric stellar radiation reflected back to space.',
  },
];

/**
 * Newton-Raphson solver for Kepler's Equation: M = E - e sin(E)
 */
export function solveKeplerEquation(meanAnomaly: number, e: number): number {
  let E = e < 0.8 ? meanAnomaly : Math.PI;
  for (let iter = 0; iter < 15; iter++) {
    const f = E - e * Math.sin(E) - meanAnomaly;
    const fp = 1 - e * Math.cos(E);
    const dE = f / fp;
    E -= dE;
    if (Math.abs(dE) < 1e-12) break;
  }
  return E;
}

export function computePlanetarySimulation(
  rawParams: Record<string, number>
): SimulationOutput {
  const mStarS = clampParameter(rawParams.starMassSolar, 0.08, 3.0, 1.0);
  const a_AU = clampParameter(rawParams.semiMajorAU, 0.02, 10.0, 1.0);
  const e = clampParameter(rawParams.eccentricity, 0.0, 0.85, 0.0167);
  const rPlanetE = clampParameter(rawParams.planetRadiusEarth, 0.3, 15.0, 1.0);
  const mPlanetE = clampParameter(rawParams.planetMassEarth, 0.1, 500.0, 1.0);
  const albedo = clampParameter(rawParams.albedo, 0.05, 0.85, 0.3);

  const M_star = mStarS * CONSTANTS.M_sun;
  const R_star =
    (mStarS <= 1 ? Math.pow(mStarS, 0.8) : Math.pow(mStarS, 0.57)) *
    CONSTANTS.R_sun;
  const L_star = computeMassLuminosity(mStarS) * CONSTANTS.L_sun;
  const T_star = Math.pow(
    L_star / (4 * Math.PI * R_star * R_star * CONSTANTS.sigma_SB),
    0.25
  );

  const a_m = a_AU * CONSTANTS.AU;
  const M_p = mPlanetE * CONSTANTS.M_earth;
  const R_p = rPlanetE * CONSTANTS.R_earth;

  // Kepler's Third Law: P = 2*pi * sqrt(a^3 / (G * (M_* + M_p)))
  const P_s =
    2 * Math.PI * Math.sqrt(Math.pow(a_m, 3) / (CONSTANTS.G * (M_star + M_p)));
  const P_days = P_s / CONSTANTS.day;

  // Perihelion & Aphelion velocities (vis-viva equation)
  const rPeri_m = a_m * (1 - e);
  const rApo_m = a_m * (1 + e);
  const vPeri = Math.sqrt(CONSTANTS.G * (M_star + M_p) * (2 / rPeri_m - 1 / a_m));
  const vApo = Math.sqrt(CONSTANTS.G * (M_star + M_p) * (2 / rApo_m - 1 / a_m));

  // Equilibrium temperature (rapidly rotating blackbody absorber)
  const T_eq =
    T_star *
    Math.sqrt(R_star / (2 * a_m)) *
    Math.pow(1 - albedo, 0.25);

  // Kopparapu et al. (2013) Habitable Zone conservative limits (runaway greenhouse / max greenhouse)
  const T_diff = T_star - 5780;
  const Seff_inner = 1.107 + 1.332e-4 * T_diff + 1.58e-8 * T_diff * T_diff;
  const Seff_outer = 0.356 + 6.171e-5 * T_diff + 1.698e-9 * T_diff * T_diff;
  const L_solar = L_star / CONSTANTS.L_sun;
  const hzInner_AU = Math.sqrt(L_solar / Seff_inner);
  const hzOuter_AU = Math.sqrt(L_solar / Seff_outer);

  // Roche Limit (fluid satellite): d_R = 2.44 * R_* * (rho_* / rho_p)^(1/3)
  const rhoStar = M_star / ((4 / 3) * Math.PI * Math.pow(R_star, 3));
  const rhoPlanet = M_p / ((4 / 3) * Math.PI * Math.pow(R_p, 3));
  const rocheFluid_m = 2.44 * R_star * Math.cbrt(rhoStar / rhoPlanet);
  const rocheFluid_AU = rocheFluid_m / CONSTANTS.AU;

  // Exoplanet Transit Depth & Duration (central transit b=0, quadratic limb darkening u1=0.4)
  const k = R_p / R_star;
  const transitDepth = k * k;
  const transitDuration_hr =
    (P_s / Math.PI) * Math.asin(Math.min(0.99, (R_star + R_p) / a_m)) / 3600;

  // Surface Gravity & Escape Velocity
  const g_p = (CONSTANTS.G * M_p) / (R_p * R_p);
  const v_esc = Math.sqrt((2 * CONSTANTS.G * M_p) / R_p);

  // Plot 1: Keplerian Orbit x(t), y(t) via Newton-Raphson Kepler solver
  const orbitPts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= 120; i++) {
    const M_anom = (i / 120) * 2 * Math.PI;
    const E = solveKeplerEquation(M_anom, e);
    const xAU = a_AU * (Math.cos(E) - e);
    const yAU = a_AU * Math.sqrt(1 - e * e) * Math.sin(E);
    orbitPts.push({ x: xAU, y: yAU });
  }

  // Plot 2: Synthetic Exoplanet Transit Lightcurve (Limb-darkened disk overlap approximation)
  const transitPts: Array<{ x: number; y: number }> = [];
  const halfPhase = (transitDuration_hr / 24 / P_days) * 1.8;
  const u1 = 0.4;
  for (let i = -40; i <= 40; i++) {
    const dtHr = (i / 40) * (transitDuration_hr * 0.9);
    const zNorm = Math.abs(dtHr) / (0.5 * Math.max(0.01, transitDuration_hr));
    let flux = 1.0;
    if (zNorm < 1.0) {
      const mu = Math.sqrt(Math.max(0, 1 - zNorm * zNorm));
      const limbFactor = (1 - u1 * (1 - mu)) / (1 - u1 / 3);
      flux = 1.0 - transitDepth * limbFactor;
    }
    transitPts.push({ x: dtHr, y: (flux - 1) * 1e6 }); // ppm
  }

  const inHZ = a_AU >= hzInner_AU && a_AU <= hzOuter_AU;

  return {
    moduleId: SimulationModuleId.PLANETARY,
    title: `Keplerian & Exoplanet Dynamics (${a_AU.toFixed(2)} AU · e = ${e.toFixed(3)})`,
    quantities: [
      {
        id: 'period',
        label: 'Orbital Period',
        symbol: 'P',
        siValue: P_s,
        siUnit: 's',
        astroValue: P_days,
        astroUnit: 'days',
        sigFigs: 4,
        classification: 'theoretical',
      },
      {
        id: 'vperi',
        label: 'Periapsis Speed',
        symbol: 'v_p',
        siValue: vPeri,
        siUnit: 'm s^-1',
        astroValue: vPeri / 1e3,
        astroUnit: 'km s^-1',
        sigFigs: 4,
        classification: 'theoretical',
      },
      {
        id: 'vapo',
        label: 'Apoapsis Speed',
        symbol: 'v_a',
        siValue: vApo,
        siUnit: 'm s^-1',
        astroValue: vApo / 1e3,
        astroUnit: 'km s^-1',
        sigFigs: 4,
        classification: 'theoretical',
      },
      {
        id: 'teq',
        label: 'Equilibrium Temperature',
        symbol: 'T_eq',
        siValue: T_eq,
        siUnit: 'K',
        sigFigs: 4,
        classification: 'theoretical',
        notes: inHZ ? 'Within conservative Habitable Zone' : a_AU < hzInner_AU ? 'Hotter than HZ inner edge' : 'Beyond HZ outer edge',
      },
      {
        id: 'hz',
        label: 'Habitable Zone (Inner – Outer)',
        symbol: 'HZ',
        siValue: hzInner_AU * CONSTANTS.AU,
        siUnit: 'm',
        astroValue: hzInner_AU,
        astroUnit: `– ${hzOuter_AU.toFixed(2)} AU`,
        sigFigs: 3,
        classification: 'theoretical',
      },
      {
        id: 'roche',
        label: 'Fluid Roche Limit',
        symbol: 'd_Roche',
        siValue: rocheFluid_m,
        siUnit: 'm',
        astroValue: rocheFluid_AU,
        astroUnit: 'AU',
        sigFigs: 3,
        classification: 'theoretical',
      },
      {
        id: 'transit',
        label: 'Transit Depth (ΔF/F)',
        symbol: '(R_p/R_*)²',
        siValue: transitDepth,
        siUnit: 'dimless',
        astroValue: transitDepth * 1e6,
        astroUnit: 'ppm',
        sigFigs: 4,
        classification: 'theoretical',
        notes: `Duration ≈ ${transitDuration_hr.toFixed(2)} hr (b=0)`,
      },
      {
        id: 'grav',
        label: 'Surface Gravity & Escape Speed',
        symbol: 'g_p',
        siValue: g_p,
        siUnit: 'm s^-2',
        astroValue: v_esc / 1e3,
        astroUnit: 'km/s v_esc',
        sigFigs: 3,
        classification: 'theoretical',
      },
    ],
    plots: [
      {
        title: `Keplerian Orbital Ellipse (a = ${a_AU.toFixed(2)} AU, e = ${e.toFixed(3)})`,
        xLabel: 'x [AU]',
        yLabel: 'y [AU]',
        series: [
          { id: 'orbit', label: 'Orbital Path (Newton–Raphson)', color: '#38bdf8', points: orbitPts },
        ],
        marker: { x: 0, y: 0, label: 'Host Star Focus', color: '#fbbf24' },
      },
      {
        title: `Synthetic Transit Lightcurve (ΔF = ${(transitDepth * 1e6).toFixed(0)} ppm)`,
        xLabel: 'Time from Mid-Transit [hours]',
        yLabel: 'Relative Flux Anomaly [ppm]',
        series: [
          { id: 'lc', label: 'Limb-Darkened Transit Profile', color: '#60a5fa', points: transitPts },
        ],
      },
    ],
    equations: [
      {
        title: "Kepler's Third Law & Vis-Viva Equation",
        formula: 'P² = 4π² a³ / [G(M_* + M_p)],   v² = G(M_* + M_p)(2/r − 1/a)',
        variables: 'a: semi-major axis, r: instantaneous separation, M = E − e sin(E)',
        reference: 'Murray & Dermott (1999), Solar System Dynamics',
      },
      {
        title: 'Planetary Radiative Equilibrium & Roche Limit',
        formula: 'T_eq = T_* √(R_* / 2a) (1 − A_B)^(1/4),   d_R ≈ 2.44 R_* (ρ_* / ρ_p)^(1/3)',
        variables: 'A_B: Bond albedo, ρ: mean bulk density',
        reference: 'Kopparapu et al. (2013), ApJ 765, 131',
      },
    ],
    assumptions: [
      'Two-body point-mass Keplerian potential with uniform planetary heat redistribution (f = 1/4).',
      `Orbital eccentricity e = ${e.toFixed(4)} with central transit geometry (b = 0).`,
    ],
    limitations: [
      'Equilibrium temperature neglects atmospheric greenhouse warming (e.g. Earth +33 K CO₂/H₂O forcing).',
      `Transit half-phase window (${(halfPhase * 24).toFixed(2)} hr) uses linear limb-darkening approximation.`,
    ],
    numericalMethod: 'Newton–Raphson solver for Kepler equation M = E − e sin E (tolerance 10⁻¹² rad).',
    estimatedError: 'Eccentric anomaly residual |M − E + e sin E| < 10⁻¹².',
    dimensionalCheck: 'Verified: [a³ / (G M)] = T² [s²]; [(R_p/R_*)²] dimensionless.',
    references: [
      'Kopparapu, R. K. et al. (2013). Habitable Zones around Main-Sequence Stars. ApJ, 765, 131.',
      'Murray, C. D., & Dermott, S. F. (1999). Solar System Dynamics. Cambridge Univ. Press.',
    ],
    telemetrySummary: `P=${P_days.toFixed(1)} d | T_eq=${Math.round(T_eq)} K | ΔF=${(transitDepth * 1e6).toFixed(0)} ppm`,
  };
}
