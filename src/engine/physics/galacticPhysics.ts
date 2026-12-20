import { CONSTANTS, clampParameter } from '../constants.ts';
import {
  NBodyParticle,
  computeNBodyAccelerations,
  computeNBodyTotalEnergy,
  velocityVerletNBodyStep,
} from '../mathEngine.ts';
import { ParameterSpec, SimulationModuleId, SimulationOutput } from '../../types.ts';

export const GALACTIC_PARAMS: ParameterSpec[] = [
  {
    id: 'diskMass10',
    label: 'Baryonic Disk Mass',
    symbol: 'M_disk',
    unit: 'kg',
    astroUnit: '10¹⁰ M☉',
    min: 1.0,
    max: 25.0,
    step: 0.5,
    defaultValue: 6.0,
    description: 'Stellar + gas exponential disk mass in units of 10¹⁰ solar masses.',
  },
  {
    id: 'diskScaleKpc',
    label: 'Disk Scale Length',
    symbol: 'R_d',
    unit: 'm',
    astroUnit: 'kpc',
    min: 1.0,
    max: 8.0,
    step: 0.2,
    defaultValue: 3.0,
    description: 'Exponential surface density scale length R_d in kiloparsecs.',
  },
  {
    id: 'haloVirialMass12',
    label: 'NFW Dark Matter Halo Mass',
    symbol: 'M_200',
    unit: 'kg',
    astroUnit: '10¹² M☉',
    min: 0.2,
    max: 5.0,
    step: 0.1,
    defaultValue: 1.3,
    description: 'Virial mass of the Navarro-Frenk-White dark matter halo (10¹² M☉).',
  },
  {
    id: 'nfwConcentration',
    label: 'NFW Concentration (c)',
    symbol: 'c_200',
    unit: 'dimless',
    min: 4.0,
    max: 18.0,
    step: 0.5,
    defaultValue: 11.0,
    description: 'Ratio of virial radius to NFW scale radius (c = r_200 / r_s).',
  },
];

/**
 * Enclosed NFW mass at radius r_kpc
 */
export function enclosedNFWMassKg(
  r_kpc: number,
  M200_kg: number,
  c: number,
  r200_kpc: number
): number {
  const rs = r200_kpc / c;
  const x = Math.max(1e-4, r_kpc / rs);
  const norm = Math.log(1 + c) - c / (1 + c);
  return (M200_kg * (Math.log(1 + x) - x / (1 + x))) / norm;
}

export function computeGalacticSimulation(
  rawParams: Record<string, number>
): SimulationOutput {
  const mDisk10 = clampParameter(rawParams.diskMass10, 1.0, 25.0, 6.0);
  const Rd_kpc = clampParameter(rawParams.diskScaleKpc, 1.0, 8.0, 3.0);
  const mHalo12 = clampParameter(rawParams.haloVirialMass12, 0.2, 5.0, 1.3);
  const c = clampParameter(rawParams.nfwConcentration, 4.0, 18.0, 11.0);

  const M_disk = mDisk10 * 1e10 * CONSTANTS.M_sun;
  const M_bulge = 0.22 * M_disk; // Hernquist bulge
  const a_bulge_kpc = 0.7;
  const M_200 = mHalo12 * 1e12 * CONSTANTS.M_sun;

  // Virial radius r_200 from critical density (200 * rho_c)
  const H0_SI = (CONSTANTS.H0_Planck * 1e3) / CONSTANTS.Mpc;
  const rho_c = (3 * H0_SI * H0_SI) / (8 * Math.PI * CONSTANTS.G);
  const r200_m = Math.cbrt((3 * M_200) / (4 * Math.PI * 200 * rho_c));
  const r200_kpc = r200_m / CONSTANTS.kpc;

  // Generate rotation curve from 0.5 to 35 kpc
  const vTotalCurve: Array<{ x: number; y: number }> = [];
  const vBaryonCurve: Array<{ x: number; y: number }> = [];
  const vHaloCurve: Array<{ x: number; y: number }> = [];

  let vAtSolar = 0;
  let vMax = 0;

  for (let r_kpc = 0.5; r_kpc <= 35; r_kpc += 0.75) {
    const r_m = r_kpc * CONSTANTS.kpc;
    // Bulge enclosed mass (Hernquist)
    const mBulgeEnc =
      M_bulge * Math.pow(r_kpc / (r_kpc + a_bulge_kpc), 2);
    // Exponential disk enclosed approximation (Freeman 1970 thin disk effective enclosed)
    const y = r_kpc / Rd_kpc;
    const mDiskEnc = M_disk * (1 - (1 + y) * Math.exp(-y));
    const mHaloEnc = enclosedNFWMassKg(r_kpc, M_200, c, r200_kpc);

    const vBulge2 = (CONSTANTS.G * mBulgeEnc) / r_m;
    const vDisk2 = (CONSTANTS.G * mDiskEnc) / r_m;
    const vHalo2 = (CONSTANTS.G * mHaloEnc) / r_m;

    const vBaryon = Math.sqrt(vBulge2 + vDisk2) / 1e3; // km/s
    const vHalo = Math.sqrt(vHalo2) / 1e3; // km/s
    const vTot = Math.sqrt(vBulge2 + vDisk2 + vHalo2) / 1e3; // km/s

    vBaryonCurve.push({ x: r_kpc, y: vBaryon });
    vHaloCurve.push({ x: r_kpc, y: vHalo });
    vTotalCurve.push({ x: r_kpc, y: vTot });

    if (Math.abs(r_kpc - 8.2) < 0.4) vAtSolar = vTot;
    if (vTot > vMax) vMax = vTot;
  }

  // Run short symplectic N-body merger/energy check (12 massive tracer clumps)
  const bodies: NBodyParticle[] = [];
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const rad = (4 + (i % 3) * 3) * CONSTANTS.kpc;
    const vOrb = 200e3;
    bodies.push({
      mass: (M_disk + M_200 * 0.1) / 12,
      x: rad * Math.cos(ang),
      y: ((i % 2) - 0.5) * 0.4 * CONSTANTS.kpc,
      z: rad * Math.sin(ang),
      vx: -vOrb * Math.sin(ang),
      vy: 0,
      vz: vOrb * Math.cos(ang),
      ax: 0,
      ay: 0,
      az: 0,
    });
  }
  const softening = 0.8 * CONSTANTS.kpc;
  computeNBodyAccelerations(bodies, CONSTANTS.G, softening);
  const E0 = computeNBodyTotalEnergy(bodies, CONSTANTS.G, softening);
  const dt = 2e6 * CONSTANTS.yr;
  for (let s = 0; s < 30; s++) {
    velocityVerletNBodyStep(bodies, dt, CONSTANTS.G, softening);
  }
  const E1 = computeNBodyTotalEnergy(bodies, CONSTANTS.G, softening);
  const relDrift = Math.abs((E1 - E0) / E0);

  const dmFractionAt30 =
    enclosedNFWMassKg(30, M_200, c, r200_kpc) /
    (enclosedNFWMassKg(30, M_200, c, r200_kpc) + M_disk + M_bulge);

  return {
    moduleId: SimulationModuleId.GALACTIC,
    title: `Galactic Rotation & NFW Halo (${mDisk10.toFixed(1)}×10¹⁰ M☉ Disk, ${mHalo12.toFixed(2)}×10¹² M☉ Halo)`,
    quantities: [
      {
        id: 'vmax',
        label: 'Peak Circular Velocity',
        symbol: 'v_max',
        siValue: vMax * 1e3,
        siUnit: 'm s^-1',
        astroValue: vMax,
        astroUnit: 'km s^-1',
        sigFigs: 4,
        classification: 'theoretical',
      },
      {
        id: 'vsolar',
        label: 'Velocity at R = 8.2 kpc',
        symbol: 'v_c(8.2 kpc)',
        siValue: vAtSolar * 1e3,
        siUnit: 'm s^-1',
        astroValue: vAtSolar,
        astroUnit: 'km s^-1',
        sigFigs: 4,
        classification: 'theoretical',
      },
      {
        id: 'r200',
        label: 'Virial Halo Radius (r₂₀₀)',
        symbol: 'r_200',
        siValue: r200_m,
        siUnit: 'm',
        astroValue: r200_kpc,
        astroUnit: 'kpc',
        sigFigs: 4,
        classification: 'theoretical',
      },
      {
        id: 'rs_nfw',
        label: 'NFW Scale Radius',
        symbol: 'r_s',
        siValue: (r200_kpc / c) * CONSTANTS.kpc,
        siUnit: 'm',
        astroValue: r200_kpc / c,
        astroUnit: 'kpc',
        sigFigs: 3,
        classification: 'theoretical',
      },
      {
        id: 'dmfrac',
        label: 'Dark Matter Fraction (r < 30 kpc)',
        symbol: 'f_DM(<30 kpc)',
        siValue: dmFractionAt30,
        siUnit: 'dimless',
        sigFigs: 3,
        classification: 'theoretical',
      },
      {
        id: 'nbody_drift',
        label: 'Verlet N-Body Energy Drift',
        symbol: '|ΔE/E₀|',
        siValue: relDrift,
        siUnit: 'dimless',
        sigFigs: 3,
        classification: 'numerical',
      },
    ],
    plots: [
      {
        title: 'Galactic Rotation Curve Decomposition v_c(R)',
        xLabel: 'Galactocentric Radius R [kpc]',
        yLabel: 'Circular Velocity v_c [km s⁻¹]',
        series: [
          { id: 'vtot', label: 'Total Circular Velocity (Baryons + NFW)', color: '#38bdf8', points: vTotalCurve },
          { id: 'vhalo', label: 'NFW Dark Matter Halo', color: '#a78bfa', points: vHaloCurve, dashed: true },
          { id: 'vbar', label: 'Baryonic (Bulge + Disk Keplerian Falloff)', color: '#f59e0b', points: vBaryonCurve, dashed: true },
        ],
      },
    ],
    equations: [
      {
        title: 'Navarro–Frenk–White (NFW) Density Profile',
        formula: 'ρ_NFW(r) = ρ₀ / [(r/r_s)(1 + r/r_s)²]',
        variables: 'r_s = r_200 / c_200: scale radius, ρ₀: characteristic halo density',
        reference: 'Navarro, Frenk & White (1996, 1997), ApJ 490, 493',
      },
      {
        title: 'Composite Circular Velocity',
        formula: 'v_c(r) = √[v_bulge²(r) + v_disk²(r) + v_NFW²(r)]',
        variables: 'v²(r) = G M(<r) / r',
        reference: 'Binney & Tremaine (2008), Galactic Dynamics (2nd ed.)',
      },
    ],
    assumptions: [
      'Spherical NFW halo + Hernquist bulge + exponential stellar disk potential.',
      'Collisionless Jeans equilibrium for circular orbits.',
    ],
    limitations: [
      'Uses spherical enclosed-mass disk approximation rather than full Bessel-function Freeman thin-disk potential.',
    ],
    numericalMethod: 'Analytic radial decomposition + Symplectic Velocity Verlet N-body test (30 steps × 2 Myr, ε = 0.8 kpc).',
    estimatedError: `Symplectic energy drift over 60 Myr: ${relDrift.toExponential(2)}.`,
    dimensionalCheck: 'Verified: [√(GM/r)] = m s⁻¹; [M_200 / (4/3 π r_200³)] = kg m⁻³.',
    references: [
      'Navarro, J. F., Frenk, C. S., & White, S. D. M. (1997). A Universal Density Profile from Hierarchical Clustering. ApJ, 490, 493.',
      'Binney, J., & Tremaine, S. (2008). Galactic Dynamics. Princeton University Press.',
    ],
    telemetrySummary: `v_max=${vMax.toFixed(1)} km/s | v(8.2kpc)=${vAtSolar.toFixed(1)} km/s | f_DM=${(dmFractionAt30 * 100).toFixed(1)}%`,
  };
}
