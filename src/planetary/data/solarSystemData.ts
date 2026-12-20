export type BodyCategory = 'star' | 'terrestrial' | 'gas_giant' | 'ice_giant' | 'dwarf' | 'moon';

export type ScaleMode = 'didactic' | 'realistic';

export interface MoonData {
  id: string;
  name: string;
  parentId: string;
  radiusKm: number;
  didacticRadius: number;
  semiMajorAxisKm: number;
  didacticDistance: number;
  orbitalPeriodDays: number;
  inclinationDeg: number;
  color: string;
  description: string;
}

export interface CelestialBodyData {
  id: string;
  name: string;
  category: BodyCategory;
  categoryLabel: string;
  accentColor: string;
  orbitColor: string;

  // Physical properties
  radiusKm: number;
  didacticRadius: number;
  oblateness?: number;
  massDisplay: string;
  gravityMs2: number;
  meanTempC: number;
  escapeVelocityKms: number;
  rotationPeriodHours: number;
  axialTiltDeg: number;
  moonsCount: number;
  atmosphereComposition: string;
  summary: string;

  // J2000 Heliocentric Keplerian Orbital Elements
  semiMajorAxisAU: number;
  didacticOrbitRadius: number;
  eccentricity: number;
  inclinationDeg: number;
  longitudeOfAscendingNodeDeg: number;
  argumentOfPerihelionDeg: number;
  meanAnomalyJ2000Deg: number;
  orbitalPeriodDays: number;

  // Visual features
  hasAtmosphere?: boolean;
  atmosphereColor?: string;
  atmosphereIntensity?: number;
  hasClouds?: boolean;
  hasRings?: boolean;
  ringInnerMultiplier?: number;
  ringOuterMultiplier?: number;
  moons: MoonData[];
}

export const J2000_EPOCH_MS = Date.UTC(2000, 0, 1, 12, 0, 0);

export const CELESTIAL_BODIES: CelestialBodyData[] = [
  {
    id: 'sun',
    name: 'Sol',
    category: 'star',
    categoryLabel: 'Estrela Anã Amarela (G2V)',
    accentColor: '#F59E0B',
    orbitColor: '#F59E0B',
    radiusKm: 696340,
    didacticRadius: 11.5,
    massDisplay: '1,989 × 10³⁰ kg',
    gravityMs2: 274.0,
    meanTempC: 5505,
    escapeVelocityKms: 617.7,
    rotationPeriodHours: 609.12,
    axialTiltDeg: 7.25,
    moonsCount: 0,
    atmosphereComposition: '73,46% Hidrogênio · 24,85% Hélio',
    summary:
      'Estrela central que concentra 99,86% de toda a massa do Sistema Solar. Sua fotosfera convectiva irradia energia gerada pela fusão nuclear de hidrogênio em hélio no núcleo a 15 milhões de Kelvin.',
    semiMajorAxisAU: 0,
    didacticOrbitRadius: 0,
    eccentricity: 0,
    inclinationDeg: 0,
    longitudeOfAscendingNodeDeg: 0,
    argumentOfPerihelionDeg: 0,
    meanAnomalyJ2000Deg: 0,
    orbitalPeriodDays: 1,
    moons: [],
  },
  {
    id: 'mercury',
    name: 'Mercúrio',
    category: 'terrestrial',
    categoryLabel: 'Planeta Rochoso',
    accentColor: '#A3A3A3',
    orbitColor: '#737373',
    radiusKm: 2439.7,
    didacticRadius: 0.95,
    massDisplay: '3,301 × 10²³ kg',
    gravityMs2: 3.7,
    meanTempC: 167,
    escapeVelocityKms: 4.25,
    rotationPeriodHours: 1407.6,
    axialTiltDeg: 0.034,
    moonsCount: 0,
    atmosphereComposition: 'Exosfera tênue (O₂, Na, H₂, He)',
    summary:
      'O menor e mais interno planeta do Sistema Solar. Sua órbita possui a maior excentricidade entre os oito planetas, provocando variações térmicas extremas de -180 °C a +430 °C.',
    semiMajorAxisAU: 0.3871,
    didacticOrbitRadius: 21,
    eccentricity: 0.2056,
    inclinationDeg: 7.005,
    longitudeOfAscendingNodeDeg: 48.331,
    argumentOfPerihelionDeg: 29.124,
    meanAnomalyJ2000Deg: 174.796,
    orbitalPeriodDays: 87.969,
    moons: [],
  },
  {
    id: 'venus',
    name: 'Vênus',
    category: 'terrestrial',
    categoryLabel: 'Planeta Rochoso',
    accentColor: '#EAB308',
    orbitColor: '#CA8A04',
    radiusKm: 6051.8,
    didacticRadius: 1.55,
    massDisplay: '4,867 × 10²⁴ kg',
    gravityMs2: 8.87,
    meanTempC: 464,
    escapeVelocityKms: 10.36,
    rotationPeriodHours: -5832.5,
    axialTiltDeg: 177.36,
    moonsCount: 0,
    atmosphereComposition: '96,5% CO₂ · 3,5% N₂ · Nuvens de H₂SO₄',
    summary:
      'Gira em sentido retrógrado tão lentamente que seu dia sideral é maior que seu ano. Sua atmosfera densa gera um efeito estufa descontrolado, tornando-o o planeta mais quente.',
    semiMajorAxisAU: 0.7233,
    didacticOrbitRadius: 31,
    eccentricity: 0.0068,
    inclinationDeg: 3.395,
    longitudeOfAscendingNodeDeg: 76.68,
    argumentOfPerihelionDeg: 54.884,
    meanAnomalyJ2000Deg: 50.115,
    orbitalPeriodDays: 224.701,
    hasAtmosphere: true,
    atmosphereColor: '#FDE68A',
    atmosphereIntensity: 0.65,
    hasClouds: true,
    moons: [],
  },
  {
    id: 'earth',
    name: 'Terra',
    category: 'terrestrial',
    categoryLabel: 'Planeta Rochoso',
    accentColor: '#38BDF8',
    orbitColor: '#0EA5E9',
    radiusKm: 6371.0,
    didacticRadius: 1.68,
    oblateness: 0.00335,
    massDisplay: '5,972 × 10²⁴ kg',
    gravityMs2: 9.81,
    meanTempC: 15,
    escapeVelocityKms: 11.19,
    rotationPeriodHours: 23.934,
    axialTiltDeg: 23.439,
    moonsCount: 1,
    atmosphereComposition: '78,1% N₂ · 20,9% O₂ · 0,9% Ar',
    summary:
      'Nosso planeta azul, único corpo conhecido com oceanos líquidos superficiais estáveis e biosfera ativa. Protegido por magnetosfera dipolar e estabilizado gravitacionalmente pela Lua.',
    semiMajorAxisAU: 1.0,
    didacticOrbitRadius: 43,
    eccentricity: 0.0167,
    inclinationDeg: 0.0001,
    longitudeOfAscendingNodeDeg: -11.26,
    argumentOfPerihelionDeg: 114.208,
    meanAnomalyJ2000Deg: 358.617,
    orbitalPeriodDays: 365.256,
    hasAtmosphere: true,
    atmosphereColor: '#60A5FA',
    atmosphereIntensity: 0.85,
    hasClouds: true,
    moons: [
      {
        id: 'moon',
        name: 'Lua',
        parentId: 'earth',
        radiusKm: 1737.4,
        didacticRadius: 0.44,
        semiMajorAxisKm: 384400,
        didacticDistance: 4.1,
        orbitalPeriodDays: 27.322,
        inclinationDeg: 5.145,
        color: '#D3D3D3',
        description: 'Satélite natural síncrono formado após impacto gigante primordial.',
      },
    ],
  },
  {
    id: 'mars',
    name: 'Marte',
    category: 'terrestrial',
    categoryLabel: 'Planeta Rochoso',
    accentColor: '#F97316',
    orbitColor: '#EA580C',
    radiusKm: 3389.5,
    didacticRadius: 1.18,
    oblateness: 0.00589,
    massDisplay: '6,417 × 10²³ kg',
    gravityMs2: 3.72,
    meanTempC: -63,
    escapeVelocityKms: 5.03,
    rotationPeriodHours: 24.623,
    axialTiltDeg: 25.19,
    moonsCount: 2,
    atmosphereComposition: '95,3% CO₂ · 2,6% N₂ · 1,9% Ar',
    summary:
      'O Planeta Vermelho deve sua coloração ao óxido de ferro em seu regolito. Abriga o Monte Olimpo, maior vulcão conhecido do Sistema Solar, e calotas polares de água e gelo seco.',
    semiMajorAxisAU: 1.5237,
    didacticOrbitRadius: 56,
    eccentricity: 0.0934,
    inclinationDeg: 1.85,
    longitudeOfAscendingNodeDeg: 49.558,
    argumentOfPerihelionDeg: 286.502,
    meanAnomalyJ2000Deg: 19.373,
    orbitalPeriodDays: 686.98,
    hasAtmosphere: true,
    atmosphereColor: '#FB923C',
    atmosphereIntensity: 0.42,
    moons: [],
  },
  {
    id: 'jupiter',
    name: 'Júpiter',
    category: 'gas_giant',
    categoryLabel: 'Gigante Gasoso',
    accentColor: '#FDBA74',
    orbitColor: '#D97706',
    radiusKm: 69911,
    didacticRadius: 4.9,
    oblateness: 0.06487,
    massDisplay: '1,898 × 10²⁷ kg',
    gravityMs2: 24.79,
    meanTempC: -110,
    escapeVelocityKms: 59.5,
    rotationPeriodHours: 9.925,
    axialTiltDeg: 3.13,
    moonsCount: 95,
    atmosphereComposition: '89,8% H₂ · 10,2% He · Amônia e Metano',
    summary:
      'O maior planeta do Sistema Solar, com massa superior ao dobro de todos os outros combinados. Sua rotação ultrarrápida gera faixas de jatos atmosféricos e a Grande Mancha Vermelha.',
    semiMajorAxisAU: 5.2034,
    didacticOrbitRadius: 88,
    eccentricity: 0.0489,
    inclinationDeg: 1.303,
    longitudeOfAscendingNodeDeg: 100.464,
    argumentOfPerihelionDeg: 273.867,
    meanAnomalyJ2000Deg: 20.02,
    orbitalPeriodDays: 4332.59,
    hasAtmosphere: true,
    atmosphereColor: '#FDE68A',
    atmosphereIntensity: 0.35,
    moons: [
      {
        id: 'io',
        name: 'Io',
        parentId: 'jupiter',
        radiusKm: 1821.6,
        didacticRadius: 0.42,
        semiMajorAxisKm: 421700,
        didacticDistance: 7.4,
        orbitalPeriodDays: 1.769,
        inclinationDeg: 0.05,
        color: '#FACC15',
        description: 'Corpo mais vulcanicamente ativo do Sistema Solar por aquecimento de maré.',
      },
      {
        id: 'europa',
        name: 'Europa',
        parentId: 'jupiter',
        radiusKm: 1560.8,
        didacticRadius: 0.38,
        semiMajorAxisKm: 671034,
        didacticDistance: 9.6,
        orbitalPeriodDays: 3.551,
        inclinationDeg: 0.47,
        color: '#E7E7E7',
        description: 'Lua gelada com oceano subterrâneo global potencialmente habitável.',
      },
    ],
  },
  {
    id: 'saturn',
    name: 'Saturno',
    category: 'gas_giant',
    categoryLabel: 'Gigante Gasoso',
    accentColor: '#FDE047',
    orbitColor: '#EAB308',
    radiusKm: 58232,
    didacticRadius: 4.15,
    oblateness: 0.09796,
    massDisplay: '5,683 × 10²⁶ kg',
    gravityMs2: 10.44,
    meanTempC: -140,
    escapeVelocityKms: 35.5,
    rotationPeriodHours: 10.656,
    axialTiltDeg: 26.73,
    moonsCount: 146,
    atmosphereComposition: '96,3% H₂ · 3,25% He · Traços de Metano',
    summary:
      'Célebre por seu extenso sistema de anéis compostos por bilhões de fragmentos de gelo de água e rocha. Possui densidade média inferior à da água líquida (0,687 g/cm³).',
    semiMajorAxisAU: 9.5371,
    didacticOrbitRadius: 120,
    eccentricity: 0.0565,
    inclinationDeg: 2.485,
    longitudeOfAscendingNodeDeg: 113.665,
    argumentOfPerihelionDeg: 339.392,
    meanAnomalyJ2000Deg: 317.02,
    orbitalPeriodDays: 10759.22,
    hasAtmosphere: true,
    atmosphereColor: '#FEF08A',
    atmosphereIntensity: 0.3,
    hasRings: true,
    ringInnerMultiplier: 1.32,
    ringOuterMultiplier: 2.38,
    moons: [
      {
        id: 'titan',
        name: 'Titã',
        parentId: 'saturn',
        radiusKm: 2574.7,
        didacticRadius: 0.56,
        semiMajorAxisKm: 1221870,
        didacticDistance: 12.2,
        orbitalPeriodDays: 15.945,
        inclinationDeg: 0.35,
        color: '#F59E0B',
        description: 'Maior lua de Saturno, com atmosfera densa de nitrogênio e lagos de metano.',
      },
    ],
  },
  {
    id: 'uranus',
    name: 'Urano',
    category: 'ice_giant',
    categoryLabel: 'Gigante de Gelo',
    accentColor: '#67E8F9',
    orbitColor: '#06B6D4',
    radiusKm: 25362,
    didacticRadius: 2.85,
    oblateness: 0.0229,
    massDisplay: '8,681 × 10²⁵ kg',
    gravityMs2: 8.69,
    meanTempC: -195,
    escapeVelocityKms: 21.3,
    rotationPeriodHours: -17.24,
    axialTiltDeg: 97.77,
    moonsCount: 28,
    atmosphereComposition: '82,5% H₂ · 15,2% He · 2,3% Metano',
    summary:
      'Gigante de gelo que orbita o Sol literalmente "deitado", com inclinação axial de 97,8°. O metano em sua alta atmosfera absorve luz vermelha e confere seu tom ciano característico.',
    semiMajorAxisAU: 19.1913,
    didacticOrbitRadius: 152,
    eccentricity: 0.0457,
    inclinationDeg: 0.773,
    longitudeOfAscendingNodeDeg: 74.006,
    argumentOfPerihelionDeg: 96.998,
    meanAnomalyJ2000Deg: 142.238,
    orbitalPeriodDays: 30688.5,
    hasAtmosphere: true,
    atmosphereColor: '#A5F3FC',
    atmosphereIntensity: 0.45,
    hasRings: true,
    ringInnerMultiplier: 1.48,
    ringOuterMultiplier: 1.75,
    moons: [],
  },
  {
    id: 'neptune',
    name: 'Netuno',
    category: 'ice_giant',
    categoryLabel: 'Gigante de Gelo',
    accentColor: '#60A5FA',
    orbitColor: '#3B82F6',
    radiusKm: 24622,
    didacticRadius: 2.75,
    oblateness: 0.0171,
    massDisplay: '1,024 × 10²⁶ kg',
    gravityMs2: 11.15,
    meanTempC: -201,
    escapeVelocityKms: 23.5,
    rotationPeriodHours: 16.11,
    axialTiltDeg: 28.32,
    moonsCount: 16,
    atmosphereComposition: '80% H₂ · 19% He · 1,5% Metano',
    summary:
      'O planeta mais distante do Sistema Solar, previsto matematicamente antes de ser observado. Apresenta os ventos supersônicos mais intensos entre todos os planetas, superando 2.000 km/h.',
    semiMajorAxisAU: 30.069,
    didacticOrbitRadius: 184,
    eccentricity: 0.0113,
    inclinationDeg: 1.77,
    longitudeOfAscendingNodeDeg: 131.784,
    argumentOfPerihelionDeg: 276.336,
    meanAnomalyJ2000Deg: 256.228,
    orbitalPeriodDays: 60182.0,
    hasAtmosphere: true,
    atmosphereColor: '#60A5FA',
    atmosphereIntensity: 0.55,
    moons: [],
  },
  {
    id: 'pluto',
    name: 'Plutão',
    category: 'dwarf',
    categoryLabel: 'Planeta Anão (Cinturão de Kuiper)',
    accentColor: '#D4D4D4',
    orbitColor: '#A1A1A1',
    radiusKm: 1188.3,
    didacticRadius: 0.72,
    massDisplay: '1,303 × 10²² kg',
    gravityMs2: 0.62,
    meanTempC: -229,
    escapeVelocityKms: 1.21,
    rotationPeriodHours: -153.29,
    axialTiltDeg: 122.53,
    moonsCount: 5,
    atmosphereComposition: 'Nitrogênio, Metano e Monóxido de Carbono',
    summary:
      'Planeta anão em órbita fortemente inclinada (17,2°) e excêntrica no Cinturão de Kuiper, apresentando planícies glaciais de nitrogênio sólido como a famosa Sputnik Planitia.',
    semiMajorAxisAU: 39.482,
    didacticOrbitRadius: 214,
    eccentricity: 0.2488,
    inclinationDeg: 17.16,
    longitudeOfAscendingNodeDeg: 110.299,
    argumentOfPerihelionDeg: 113.834,
    meanAnomalyJ2000Deg: 14.53,
    orbitalPeriodDays: 90560.0,
    moons: [],
  },
];

export interface SpeedPreset {
  id: string;
  label: string;
  daysPerSecond: number;
}

export const SPEED_PRESETS: SpeedPreset[] = [
  { id: 'realtime', label: '1× Real', daysPerSecond: 1 / 86400 },
  { id: 'hour', label: '1 h/s', daysPerSecond: 1 / 24 },
  { id: 'day', label: '1 dia/s', daysPerSecond: 1 },
  { id: 'week', label: '1 sem/s', daysPerSecond: 7 },
  { id: 'month', label: '1 mês/s', daysPerSecond: 30.44 },
  { id: 'year', label: '1 ano/s', daysPerSecond: 365.25 },
];
