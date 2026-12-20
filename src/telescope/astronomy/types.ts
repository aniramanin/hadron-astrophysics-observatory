export type ObjectCategory =
  | 'planet'
  | 'moon'
  | 'nebula'
  | 'galaxy'
  | 'cluster'
  | 'star';

export type OpticalPresetId =
  | 'finder_50'
  | 'refractor_102'
  | 'newtonian_200'
  | 'sct_280'
  | 'astro_cmos';

export type OpticalFilterId =
  | 'visible'
  | 'h_alpha'
  | 'oiii'
  | 'ir_850'
  | 'night_vision';

export interface OpticalPreset {
  id: OpticalPresetId;
  name: string;
  apertureMm: number;
  focalLengthMm: number;
  fovDeg: number;
  magnificationLabel: string;
  hasSpiderVanes: boolean;
  sensorShape: 'eyepiece' | 'cmos';
  description: string;
}

export interface OpticalFilter {
  id: OpticalFilterId;
  name: string;
  wavelengthLabel: string;
  description: string;
}

export interface ObservatorySite {
  id: string;
  name: string;
  region: string;
  lat: number; // degrees (+N, -S)
  lon: number; // degrees (+E, -W)
  elevationM: number;
  bortle: number;
}

export interface CelestialObject {
  id: string;
  name: string;
  designation: string;
  category: ObjectCategory;
  raHours: number; // 0..24
  decDeg: number; // -90..+90
  magnitude: number;
  sizeArcmin: number; // apparent angular diameter
  distanceLabel: string;
  spectralOrType: string;
  bestFilter: OpticalFilterId;
  notes: string;
  bvColor?: number; // for stars
  dsoSubtype?: 'emission' | 'planetary' | 'spiral' | 'globular' | 'open' | 'supernova';
  paDeg?: number; // position angle
  ellipticity?: number; // 0..1
  planetColor?: string;
  ringTiltDeg?: number;
  phasePercent?: number;
}

export interface StarEntry {
  id: string;
  name?: string;
  bayer?: string;
  raHours: number;
  decDeg: number;
  mag: number;
  bv: number;
  constellation?: string;
}

export interface ConstellationLine {
  id: string;
  namePt: string;
  segments: Array<[number, number, number, number]>; // [ra1, dec1, ra2, dec2]
  labelRa: number;
  labelDec: number;
}

export interface CapturedFrame {
  id: string;
  objectName: string;
  designation: string;
  capturedAtIso: string;
  siteName: string;
  presetName: string;
  filterName: string;
  raHours: number;
  decDeg: number;
  exposureSec: number;
  stackFrames: number;
  fwhmArcsec: number;
  imageDataUrl: string;
  notes: string;
}
