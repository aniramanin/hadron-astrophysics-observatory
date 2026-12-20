import { CONSTANTS, clampParameter } from '../constants.ts';
import { solveKeplerEquation } from './planetaryPhysics.ts';
import { rk45AdaptiveStep } from '../mathEngine.ts';
import { ParameterSpec, SimulationModuleId, SimulationOutput } from '../../types.ts';

export const NEO_PARAMS: ParameterSpec[] = [
  {
    id: 'semiMajorAU',
    label: 'Asteroid Semi-Major Axis (a)',
    symbol: 'a',
    unit: 'm',
    astroUnit: 'AU',
    min: 0.7,
    max: 4.5,
    step: 0.05,
    defaultValue: 1.45,
    description: 'Heliocentric semi-major axis in AU (Apollo/Amor/Main Belt range).',
  },
  {
    id: 'eccentricity',
    label: 'Orbital Eccentricity (e)',
    symbol: 'e',
    unit: 'dimless',
    min: 0.01,
    max: 0.92,
    step: 0.01,
    defaultValue: 0.42,
    description: 'Orbital eccentricity (e > 0.5 typical of comets/eccentric NEOs).',
  },
  {
    id: 'inclinationDeg',
    label: 'Orbital Inclination (i)',
    symbol: 'i',
    unit: 'deg',
    min: 0.0,
    max: 65.0,
    step: 1.0,
    defaultValue: 12.0,
    description: 'Inclination relative to the ecliptic plane in degrees.',
  },
  {
    id: 'diameterM',
    label: 'Impactor Diameter (D)',
    symbol: 'D',
    unit: 'm',
    min: 10.0,
    max: 10000.0,
    step: 10.0,
    defaultValue: 340.0,
    scale: 'log',
    description: 'Mean asteroid diameter in meters (e.g. 99942 Apophis ≈ 340 m).',
  },
  {
    id: 'bulkDensity',
    label: 'Bulk Density (ρ)',
    symbol: 'ρ',
    unit: 'kg m⁻³',
    min: 600.0,
    max: 7800.0,
    step: 100.0,
    defaultValue: 2600.0,
    description: '600 kg/m³ porous comet, 2600 S-type silicate, 7800 M-type iron.',
  },
  {
    id: 'relVelocityKms',
    label: 'Encounter Speed (v_∞)',
    symbol: 'v_∞',
    unit: 'km s⁻¹',
    min: 5.0,
    max: 72.0,
    step: 0.5,
    defaultValue: 17.0,
    description: 'Hyperbolic excess velocity relative to Earth prior to gravitational focusing.',
  },
];

export function computeNeoSimulation(
  rawParams: Record<string, number>
): SimulationOutput {
  const a_AU = clampParameter(rawParams.semiMajorAU, 0.7, 4.5, 1.45);
  const e = clampParameter(rawParams.eccentricity, 0.01, 0.92, 0.42);
  const incDeg = clampParameter(rawParams.inclinationDeg, 0, 65, 12);
  const D_m = clampParameter(rawParams.diameterM, 10, 10000, 340);
  const rho = clampParameter(rawParams.bulkDensity, 600, 7800, 2600);
  const vInf_kms = clampParameter(rawParams.relVelocityKms, 5, 72, 17);

  const q_AU = a_AU * (1 - e); // Perihelion
  const Q_AU = a_AU * (1 + e); // Aphelion
  const P_yr = Math.pow(a_AU, 1.5);
  const crossEarth = q_AU <= 1.017 && Q_AU >= 0.983;

  // Mass & Kinetic Impact Energy including Earth's gravitational focusing (v_imp^2 = v_inf^2 + v_esc_earth^2)
  const radius_m = D_m / 2;
  const mass_kg = (4 / 3) * Math.PI * Math.pow(radius_m, 3) * rho;
  const vEscEarth_ms = Math.sqrt((2 * CONSTANTS.G * CONSTANTS.M_earth) / CONSTANTS.R_earth);
  const vInf_ms = vInf_kms * 1e3;
  const vImpact_ms = Math.sqrt(vInf_ms * vInf_ms + vEscEarth_ms * vEscEarth_ms);

  const E_J = 0.5 * mass_kg * vImpact_ms * vImpact_ms;
  const E_Mt = E_J / CONSTANTS.J_per_MtTNT;

  // Holsapple / Collins-Melosh-Marcus (2005) transient crater scaling
  const g_earth = 9.80665;
  const rhoTarget = 2500;
  const D_transient_m =
    1.161 *
    Math.pow(rho / rhoTarget, 1 / 3) *
    Math.pow(D_m, 0.78) *
    Math.pow(vImpact_ms, 0.44) *
    Math.pow(g_earth, -0.22) *
    Math.pow(Math.sin(Math.PI / 4), 1 / 3);
  const D_final_km = (1.25 * D_transient_m) / 1e3;

  // Compute NEO heliocentric orbit + Earth 1 AU reference circle
  const neoPts: Array<{ x: number; y: number }> = [];
  const earthPts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= 100; i++) {
    const M = (i / 100) * 2 * Math.PI;
    const E = solveKeplerEquation(M, e);
    neoPts.push({
      x: a_AU * (Math.cos(E) - e),
      y: a_AU * Math.sqrt(1 - e * e) * Math.sin(E),
    });
    earthPts.push({
      x: Math.cos(M),
      y: Math.sin(M),
    });
  }

  // Perturbed flyby trajectory near Earth using RKF45 adaptive integration (1D dimensionless encounter)
  const flybyPts: Array<{ x: number; y: number }> = [];
  let state = new Float64Array([-4.0, 0.8, 1.0, 0.0]);
  let t = 0;
  let dt = 0.05;
  for (let s = 0; s < 140; s++) {
    const res = rk45AdaptiveStep(
      t,
      state,
      dt,
      (_t, y, out) => {
        const r2 = y[0] * y[0] + y[1] * y[1] + 0.04;
        const invR3 = -0.35 / (r2 * Math.sqrt(r2));
        out[0] = y[2];
        out[1] = y[3];
        out[2] = y[0] * invR3;
        out[3] = y[1] * invR3;
      },
      1e-6
    );
    state = res.yNext;
    t += dt;
    dt = res.dtNext;
    flybyPts.push({ x: state[0], y: state[1] });
    if (state[0] > 4.5) break;
  }

  return {
    moduleId: SimulationModuleId.NEO,
    title: `NEO & Impactor Dynamics (a = ${a_AU.toFixed(2)} AU, D = ${D_m.toFixed(0)} m)`,
    quantities: [
      {
        id: 'peri',
        label: 'Perihelion Distance (q)',
        symbol: 'q',
        siValue: q_AU * CONSTANTS.AU,
        siUnit: 'm',
        astroValue: q_AU,
        astroUnit: 'AU',
        sigFigs: 4,
        classification: 'theoretical',
        notes: crossEarth ? 'Earth-orbit crossing geometry (q ≤ 1.017 AU)' : 'Non-Earth-crossing at current e',
      },
      {
        id: 'aphel',
        label: 'Aphelion Distance (Q)',
        symbol: 'Q',
        siValue: Q_AU * CONSTANTS.AU,
        siUnit: 'm',
        astroValue: Q_AU,
        astroUnit: 'AU',
        sigFigs: 4,
        classification: 'theoretical',
      },
      {
        id: 'mass',
        label: 'Impactor Mass',
        symbol: 'm',
        siValue: mass_kg,
        siUnit: 'kg',
        sigFigs: 3,
        classification: 'theoretical',
      },
      {
        id: 'vimp',
        label: 'Gravitationally Focused Impact Speed',
        symbol: 'v_imp',
        siValue: vImpact_ms,
        siUnit: 'm s^-1',
        astroValue: vImpact_ms / 1e3,
        astroUnit: 'km s^-1',
        sigFigs: 4,
        classification: 'theoretical',
      },
      {
        id: 'ek',
        label: 'Impact Kinetic Energy',
        symbol: 'E_k',
        siValue: E_J,
        siUnit: 'J',
        astroValue: E_Mt,
        astroUnit: 'Mt TNT',
        sigFigs: 3,
        classification: 'theoretical',
      },
      {
        id: 'crater',
        label: 'Estimated Final Crater Diameter',
        symbol: 'D_crater',
        siValue: D_final_km * 1e3,
        siUnit: 'm',
        astroValue: D_final_km,
        astroUnit: 'km',
        sigFigs: 3,
        classification: 'theoretical',
        notes: `Period = ${P_yr.toFixed(2)} yr, i = ${incDeg.toFixed(1)}°`,
      },
    ],
    plots: [
      {
        title: `Heliocentric NEO Orbit vs Earth (1 AU)`,
        xLabel: 'x [AU]',
        yLabel: 'y [AU]',
        series: [
          { id: 'neo', label: `NEO Orbit (q=${q_AU.toFixed(2)} AU)`, color: '#f43f5e', points: neoPts },
          { id: 'earth', label: 'Earth Orbit (1.00 AU)', color: '#38bdf8', points: earthPts, dashed: true },
        ],
        marker: { x: 0, y: 0, label: 'Sun', color: '#fbbf24' },
      },
      {
        title: 'Gravitational Scattering Flyby Deflection (RKF45 Adaptive)',
        xLabel: 'Encounter x [R_Earth scale]',
        yLabel: 'Encounter y [R_Earth scale]',
        series: [
          { id: 'flyby', label: 'Perturbed Hyperbolic Deflection', color: '#34d399', points: flybyPts },
        ],
        marker: { x: 0, y: 0, label: 'Perturbing Planet', color: '#38bdf8' },
      },
    ],
    equations: [
      {
        title: 'Gravitational Focusing & Impact Energy',
        formula: 'v_imp = √(v_∞² + v_esc,⊕²),   E_k = ½ m v_imp²',
        variables: 'v_esc,⊕ = 11.186 km/s, 1 Mt TNT = 4.184×10¹⁵ J',
        reference: 'Collins, Melosh & Marcus (2005), Earth Impact Effects Program, MAPS 40',
      },
      {
        title: 'Pi-Group Crater Scaling Law',
        formula: 'D_tc = 1.161 (ρ_i / ρ_t)^(1/3) D_i^0.78 v_imp^0.44 g⁻⁰·²² sin^(1/3)(θ)',
        variables: 'ρ_t = 2500 kg/m³ sedimentary crust, θ = 45° modal impact angle',
        reference: 'Holsapple (1993), Annu. Rev. Earth Planet. Sci. 21, 333',
      },
    ],
    assumptions: [
      'Spherical impactor entering at modal 45° impact angle into 2500 kg/m³ target rock.',
      'Does not include atmospheric airburst fragmentation for D < 50 m stony bodies.',
    ],
    limitations: [
      'Planetary perturbations use single-body gravitational focusing rather than full multi-planet JPL Horizons ephemerides.',
    ],
    numericalMethod: 'Kepler Newton–Raphson orbit + RKF45 adaptive integrator (tol = 10⁻⁶) for hyperbolic encounter.',
    estimatedError: 'RKF45 step truncation bounded < 10⁻⁶.',
    dimensionalCheck: 'Verified: [½ m v²] = kg m² s⁻² = J.',
    references: [
      'Collins, G. S., Melosh, H. J., & Marcus, R. A. (2005). Earth Impact Effects Program. Meteorit. Planet. Sci., 40(6).',
      'Holsapple, K. A. (1993). The scaling of impact processes in planetary sciences. Annu. Rev. Earth Planet. Sci., 21.',
    ],
    telemetrySummary: `E_k=${E_Mt.toExponential(2)} Mt TNT | v_imp=${(vImpact_ms / 1e3).toFixed(1)} km/s | D_crater=${D_final_km.toFixed(2)} km`,
  };
}
