import { ParameterSpec, SimulationModuleId, SimulationOutput } from '../types.ts';
import { STELLAR_PARAMS, computeStellarSimulation } from './physics/stellarPhysics.ts';
import { BLACK_HOLE_PARAMS, computeBlackHoleSimulation } from './physics/blackHolePhysics.ts';
import { COSMOLOGY_PARAMS, computeCosmologySimulation } from './physics/cosmologyPhysics.ts';
import { GALACTIC_PARAMS, computeGalacticSimulation } from './physics/galacticPhysics.ts';
import { PLANETARY_PARAMS, computePlanetarySimulation } from './physics/planetaryPhysics.ts';
import { ISM_PARAMS, computeIsmSimulation } from './physics/ismPhysics.ts';
import { NEO_PARAMS, computeNeoSimulation } from './physics/neoPhysics.ts';

export interface ModulePreset {
  id: string;
  label: string;
  description: string;
  params: Record<string, number>;
}

export interface ModuleConfig {
  id: SimulationModuleId;
  shortLabel: string;
  fullTitle: string;
  params: ParameterSpec[];
  presets: ModulePreset[];
  compute: (params: Record<string, number>) => SimulationOutput;
}

export const SIMULATION_MODULES: Record<string, ModuleConfig> = {
  [SimulationModuleId.STELLAR]: {
    id: SimulationModuleId.STELLAR,
    shortLabel: 'Stellar Physics',
    fullTitle: 'Stellar · Simulador de Evolução Estelar & Diagrama H-R',
    params: STELLAR_PARAMS,
    presets: [
      { id: 'sun', label: 'Solar Model (1.0 M☉)', description: 'Current-epoch G2V Sun', params: { massSolar: 1.0, metallicityZ: 0.0142, ageFraction: 0.46, polytropeIndex: 3.0 } },
      { id: 'proxima', label: 'Proxima Centauri (0.12 M☉)', description: 'Fully convective M5.5Ve red dwarf', params: { massSolar: 0.12, metallicityZ: 0.018, ageFraction: 0.02, polytropeIndex: 1.5 } },
      { id: 'rigel', label: 'Massive OB Star (18 M☉)', description: 'CNO-dominated blue supergiant progenitor', params: { massSolar: 18.0, metallicityZ: 0.0142, ageFraction: 0.82, polytropeIndex: 3.0 } },
      { id: 'rgb', label: 'Red Giant Branch (1.2 M☉)', description: 'Post-MS shell H-burning giant', params: { massSolar: 1.2, metallicityZ: 0.0142, ageFraction: 1.18, polytropeIndex: 1.5 } },
    ],
    compute: computeStellarSimulation,
  },
  [SimulationModuleId.BLACK_HOLE]: {
    id: SimulationModuleId.BLACK_HOLE,
    shortLabel: 'Black Holes',
    fullTitle: 'Horizonte Relativístico · Dilatação Temporal & Métrica de Kerr',
    params: BLACK_HOLE_PARAMS,
    presets: [
      { id: 'cygnus-x1', label: 'Cygnus X-1 (21.2 M☉)', description: 'High-spin X-ray binary', params: { massSolar: 21.2, spinAStar: 0.95, observerRadiusRg: 4.4, accretionRateEdd: 0.15 } },
      { id: 'sgra', label: 'Sagittarius A* (4.3×10⁶ M☉)', description: 'Galactic Center SMBH', params: { massSolar: 4.297e6, spinAStar: 0.52, observerRadiusRg: 3.3, accretionRateEdd: 0.01 } },
      { id: 'gargantua', label: 'Gargantua (1.0×10⁸ M☉)', description: 'Near-extremal Kerr metric', params: { massSolar: 1.0e8, spinAStar: 0.998, observerRadiusRg: 1.11, accretionRateEdd: 0.08 } },
      { id: 'm87', label: 'M87* (6.5×10⁹ M☉)', description: 'Virgo A relativistic SMBH', params: { massSolar: 6.5e9, spinAStar: 0.9, observerRadiusRg: 2.8, accretionRateEdd: 0.05 } },
    ],
    compute: computeBlackHoleSimulation,
  },
  [SimulationModuleId.COSMOLOGY]: {
    id: SimulationModuleId.COSMOLOGY,
    shortLabel: 'Cosmology',
    fullTitle: 'FLRW Cosmology & Cosmic Expansion Lab',
    params: COSMOLOGY_PARAMS,
    presets: [
      { id: 'planck18', label: 'Planck 2018 ΛCDM', description: 'Baseline flat ΛCDM (H₀=67.4, Ω_m=0.315)', params: { H0: 67.4, omegaM: 0.315, omegaLambda: 0.685, redshiftZ: 1.5 } },
      { id: 'shoes', label: 'Late-Universe SH0ES', description: 'Local distance ladder H₀=73.0 km/s/Mpc', params: { H0: 73.0, omegaM: 0.3, omegaLambda: 0.7, redshiftZ: 1.5 } },
      { id: 'eds', label: 'Einstein–de Sitter (Ω_m=1)', description: 'Matter-dominated flat model without Λ', params: { H0: 67.4, omegaM: 1.0, omegaLambda: 0.0, redshiftZ: 1.5 } },
      { id: 'jwst_z10', label: 'JWST High-z (z = 10.5)', description: 'Cosmic Dawn galaxy distance regime', params: { H0: 67.4, omegaM: 0.315, omegaLambda: 0.685, redshiftZ: 10.5 } },
    ],
    compute: computeCosmologySimulation,
  },
  [SimulationModuleId.GALACTIC]: {
    id: SimulationModuleId.GALACTIC,
    shortLabel: 'Galactic Dynamics',
    fullTitle: 'Galactic Rotation Curves & NFW Dark Matter Halos',
    params: GALACTIC_PARAMS,
    presets: [
      { id: 'mw', label: 'Milky Way (1.3×10¹² M☉)', description: 'Spiral galaxy with NFW halo', params: { diskMass10: 6.0, diskScaleKpc: 3.0, haloVirialMass12: 1.3, nfwConcentration: 11.0 } },
      { id: 'm31', label: 'Andromeda M31 (1.8×10¹² M☉)', description: 'Massive Local Group spiral', params: { diskMass10: 9.5, diskScaleKpc: 4.8, haloVirialMass12: 1.8, nfwConcentration: 9.5 } },
      { id: 'dwarf', label: 'DM-Dominated Dwarf', description: 'Low surface brightness dwarf galaxy', params: { diskMass10: 1.0, diskScaleKpc: 1.4, haloVirialMass12: 0.4, nfwConcentration: 14.0 } },
    ],
    compute: computeGalacticSimulation,
  },
  [SimulationModuleId.PLANETARY]: {
    id: SimulationModuleId.PLANETARY,
    shortLabel: 'Planetary',
    fullTitle: 'Sistema Solar · Simulação Kepleriana 3D (J2000)',
    params: PLANETARY_PARAMS,
    presets: [
      { id: 'earth', label: 'Earth – Sun (1.0 AU)', description: 'Terrestrial reference orbit', params: { starMassSolar: 1.0, semiMajorAU: 1.0, eccentricity: 0.0167, planetRadiusEarth: 1.0, planetMassEarth: 1.0, albedo: 0.3 } },
      { id: 'trappist1e', label: 'TRAPPIST-1e', description: 'Ultra-cool M8V habitable zone exoplanet', params: { starMassSolar: 0.09, semiMajorAU: 0.03, eccentricity: 0.005, planetRadiusEarth: 0.92, planetMassEarth: 0.69, albedo: 0.3 } },
      { id: 'hd80606b', label: 'Eccentric Hot Jupiter', description: 'High-eccentricity giant planet (e=0.85)', params: { starMassSolar: 1.0, semiMajorAU: 0.45, eccentricity: 0.85, planetRadiusEarth: 11.2, planetMassEarth: 318.0, albedo: 0.1 } },
    ],
    compute: computePlanetarySimulation,
  },
  [SimulationModuleId.ISM]: {
    id: SimulationModuleId.ISM,
    shortLabel: 'ISM & Nebulae',
    fullTitle: 'Nebulae, Strömgren Ionization & Molecular Clouds',
    params: ISM_PARAMS,
    presets: [
      { id: 'orion', label: 'Orion Nebula (M42 H II)', description: 'Photoionized O6V star-forming region', params: { numberDensityCm3: 250, gasTempK: 8500, ionizingFluxLog: 49.0, opticalDepthMax: 1.2 } },
      { id: 'gmc', label: 'Giant Molecular Cloud Core', description: 'Cold dense star-forming core (T=18 K)', params: { numberDensityCm3: 5000, gasTempK: 20, ionizingFluxLog: 44.0, opticalDepthMax: 6.5 } },
      { id: 'pneb', label: 'Planetary Nebula Shell', description: 'Hot central white dwarf ionization', params: { numberDensityCm3: 1500, gasTempK: 11500, ionizingFluxLog: 47.6, opticalDepthMax: 0.6 } },
    ],
    compute: computeIsmSimulation,
  },
  [SimulationModuleId.NEO]: {
    id: SimulationModuleId.NEO,
    shortLabel: 'Asteroids & NEOs',
    fullTitle: 'Near-Earth Objects, Perturbations & Impact Physics',
    params: NEO_PARAMS,
    presets: [
      { id: 'apophis', label: '99942 Apophis (340 m)', description: 'S-type Aten/Apollo close-approach NEO', params: { semiMajorAU: 0.92, eccentricity: 0.19, inclinationDeg: 3.3, diameterM: 340, bulkDensity: 2600, relVelocityKms: 12.6 } },
      { id: 'chicxulub', label: 'Chicxulub Scale (10 km)', description: 'K-Pg extinction impactor benchmark', params: { semiMajorAU: 2.1, eccentricity: 0.58, inclinationDeg: 18.0, diameterM: 10000, bulkDensity: 2700, relVelocityKms: 20.0 } },
      { id: 'halley', label: 'Halley-Class Comet', description: 'High-velocity porous retrograde comet', params: { semiMajorAU: 4.2, eccentricity: 0.88, inclinationDeg: 45.0, diameterM: 4500, bulkDensity: 600, relVelocityKms: 54.0 } },
    ],
    compute: computeNeoSimulation,
  },
};

export function getDefaultParams(moduleId: SimulationModuleId): Record<string, number> {
  const cfg = SIMULATION_MODULES[moduleId];
  if (!cfg) return {};
  const out: Record<string, number> = {};
  for (const p of cfg.params) out[p.id] = p.defaultValue;
  return out;
}
