export enum SimulationModuleId {
  LAB_DASHBOARD = 'dashboard',
  TELESCOPE = 'telescope',
  STELLAR = 'stellar',
  BLACK_HOLE = 'blackhole',
  COSMOLOGY = 'cosmology',
  GALACTIC = 'galactic',
  PLANETARY = 'planetary',
  ISM = 'ism',
  NEO = 'neo',
  NUMERICAL = 'numerical',
  DATA_REPO = 'data',
  WORKSPACE = 'workspace',
}

export enum UnitSystem {
  SI = 'SI',
  ASTRO = 'ASTRO',
}

export enum IntegrationMethod {
  RK4 = 'RK4',
  RK45 = 'RK45',
  VERLET = 'VERLET',
  EULER = 'EULER',
}

export interface ParameterSpec {
  id: string;
  label: string;
  symbol: string;
  unit: string;
  astroUnit?: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  description: string;
  scale?: 'linear' | 'log';
}

export interface ScientificQuantity {
  id: string;
  label: string;
  symbol: string;
  siValue: number;
  siUnit: string;
  astroValue?: number;
  astroUnit?: string;
  uncertainty?: number;
  sigFigs?: number;
  classification: 'theoretical' | 'numerical' | 'observational';
  notes?: string;
}

export interface EquationEntry {
  title: string;
  formula: string;
  variables: string;
  reference: string;
}

export interface PlotSeries {
  id: string;
  label: string;
  color: string;
  points: Array<{ x: number; y: number }>;
  dashed?: boolean;
}

export interface PlotConfig {
  title: string;
  xLabel: string;
  yLabel: string;
  xLog?: boolean;
  yLog?: boolean;
  xInvert?: boolean;
  series: PlotSeries[];
  marker?: { x: number; y: number; label: string; color?: string };
}

export interface SimulationOutput {
  moduleId: SimulationModuleId;
  title: string;
  quantities: ScientificQuantity[];
  plots: PlotConfig[];
  equations: EquationEntry[];
  assumptions: string[];
  limitations: string[];
  numericalMethod: string;
  estimatedError: string;
  dimensionalCheck: string;
  references: string[];
  telemetrySummary: string;
}

export interface SavedExperiment {
  id: string;
  name: string;
  moduleId: SimulationModuleId;
  timestamp: string;
  parameters: Record<string, number>;
  unitSystem: UnitSystem;
  integrationMethod: IntegrationMethod;
  methodology: string;
  notes: string;
  outputSnapshot: SimulationOutput;
}

export interface FitsHeaderCard {
  keyword: string;
  value: string;
  comment: string;
}

export interface FitsImageResult {
  fileName: string;
  width: number;
  height: number;
  bitpix: number;
  bscale: number;
  bzero: number;
  objectName: string;
  telescope: string;
  headers: FitsHeaderCard[];
  pixels: Float32Array;
  stats: {
    min: number;
    max: number;
    mean: number;
    stdDev: number;
    median: number;
    snrEstimate: number;
  };
  histogram: number[];
}

export interface ExoplanetRecord {
  pl_name: string;
  hostname: string;
  pl_orbper: number | null;
  pl_orbsmax: number | null;
  pl_rade: number | null;
  pl_bmasse: number | null;
  pl_orbeccen: number | null;
  st_teff: number | null;
  st_rad: number | null;
  st_mass: number | null;
  sy_dist: number | null;
  source: string;
}

export interface SimbadRecord {
  main_id: string;
  otype: string;
  ra: number | null;
  dec: number | null;
  sp_type: string | null;
  rvz_radvel: number | null;
  plx_value: number | null;
}

export interface ArxivPaper {
  id: string;
  title: string;
  authors: string[];
  published: string;
  summary: string;
  link: string;
}

export interface WorkspaceDocument {
  id: string;
  title: string;
  kind: 'note' | 'experiment' | 'fits' | 'dataset' | 'paper';
  content: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}
