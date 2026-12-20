import { localeTag } from '../../i18n/i18n.ts';
import { CelestialObject } from './types.ts';
import { normalizeDeg, normalizeHours, toJulianDate } from './coordinates.ts';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

interface OrbitalElements {
  id: string;
  name: string;
  designation: string;
  N0: number;
  Nd: number;
  i0: number;
  id_: number;
  w0: number;
  wd: number;
  a: number;
  e0: number;
  ed: number;
  M0: number;
  Md: number;
  absMag: number;
  radiusKm: number;
  color: string;
  ringTiltDeg?: number;
  spectralOrType: string;
  notes: string;
}

const PLANET_ELEMENTS: OrbitalElements[] = [
  {
    id: 'mercury',
    name: 'Mercúrio',
    designation: 'Sol I',
    N0: 48.3313,
    Nd: 3.24587e-5,
    i0: 7.0047,
    id_: 5.0e-8,
    w0: 29.1241,
    wd: 1.01444e-5,
    a: 0.387098,
    e0: 0.205635,
    ed: 5.59e-10,
    M0: 168.6562,
    Md: 4.0923344368,
    absMag: -0.4,
    radiusKm: 2439.7,
    color: '#d3d3d3',
    spectralOrType: 'Planeta Telúrico',
    notes: 'Planeta mais interno do Sistema Solar. Melhor observado próximo à elongação máxima no crepúsculo.',
  },
  {
    id: 'venus',
    name: 'Vênus',
    designation: 'Sol II',
    N0: 76.6799,
    Nd: 2.4659e-5,
    i0: 3.3946,
    id_: 2.75e-8,
    w0: 54.891,
    wd: 1.38374e-5,
    a: 0.72333,
    e0: 0.006773,
    ed: -1.302e-9,
    M0: 48.0052,
    Md: 1.6021302244,
    absMag: -4.4,
    radiusKm: 6051.8,
    color: '#fef3c7',
    spectralOrType: 'Planeta Telúrico',
    notes: 'Coberto por espessas nuvens de ácido sulfúrico; exibe fases nítidas semelhantes às da Lua.',
  },
  {
    id: 'mars',
    name: 'Marte',
    designation: 'Sol IV',
    N0: 49.5574,
    Nd: 2.11081e-5,
    i0: 1.8497,
    id_: -1.78e-8,
    w0: 286.5016,
    wd: 2.92961e-5,
    a: 1.523688,
    e0: 0.093405,
    ed: 2.516e-9,
    M0: 18.6021,
    Md: 0.5240207766,
    absMag: -1.5,
    radiusKm: 3389.5,
    color: '#fb923c',
    spectralOrType: 'Planeta Telúrico',
    notes: 'Calotas polares de gelo carbônico e formações de albedo como Syrtis Major visíveis em alta ampliação.',
  },
  {
    id: 'jupiter',
    name: 'Júpiter',
    designation: 'Sol V',
    N0: 100.4542,
    Nd: 2.76854e-5,
    i0: 1.303,
    id_: -1.557e-7,
    w0: 273.8777,
    wd: 1.64505e-5,
    a: 5.20256,
    e0: 0.048498,
    ed: 4.469e-9,
    M0: 19.895,
    Md: 0.0830853001,
    absMag: -9.4,
    radiusKm: 69911,
    color: '#fde68a',
    spectralOrType: 'Gigante Gasoso',
    notes: 'Faixas equatoriais e as quatro luas galileanas (Io, Europa, Ganimedes e Calisto) alinhadas no plano equatorial.',
  },
  {
    id: 'saturn',
    name: 'Saturno',
    designation: 'Sol VI',
    N0: 113.6634,
    Nd: 2.3898e-5,
    i0: 2.4886,
    id_: -1.081e-7,
    w0: 339.3939,
    wd: 2.97661e-5,
    a: 9.55475,
    e0: 0.055546,
    ed: -9.499e-9,
    M0: 316.967,
    Md: 0.0334442282,
    absMag: -8.9,
    radiusKm: 58232,
    color: '#fcd34d',
    ringTiltDeg: 18,
    spectralOrType: 'Gigante Gasoso',
    notes: 'Sistema de anéis principais (A, B e C) separados pela Divisão de Cassini, além da lua Titã.',
  },
  {
    id: 'uranus',
    name: 'Urano',
    designation: 'Sol VII',
    N0: 74.0005,
    Nd: 1.3978e-5,
    i0: 0.7733,
    id_: 1.9e-8,
    w0: 96.6612,
    wd: 3.0565e-5,
    a: 19.18171,
    e0: 0.047318,
    ed: 7.45e-9,
    M0: 142.5905,
    Md: 0.011725806,
    absMag: -7.1,
    radiusKm: 25362,
    color: '#67e8f9',
    spectralOrType: 'Gigante de Gelo',
    notes: 'Disco azul-esverdeado por absorção de metano atmosférico; perceptível em binóculos e telescópios médios.',
  },
  {
    id: 'neptune',
    name: 'Netuno',
    designation: 'Sol VIII',
    N0: 131.7806,
    Nd: 3.0173e-5,
    i0: 1.77,
    id_: -2.55e-7,
    w0: 272.8461,
    wd: -6.027e-6,
    a: 30.05826,
    e0: 0.008606,
    ed: 2.15e-9,
    M0: 260.2471,
    Md: 0.005995147,
    absMag: -6.9,
    radiusKm: 24622,
    color: '#38bdf8',
    spectralOrType: 'Gigante de Gelo',
    notes: 'O planeta principal mais distante do Sol; exige ampliação média para distinguir seu disco azulado das estrelas.',
  },
];

function solveKepler(Mdeg: number, e: number): number {
  const M = normalizeDeg(Mdeg) * DEG2RAD;
  let E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
  for (let i = 0; i < 6; i++) {
    const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= dE;
  }
  return E;
}

function sunHeliocentricEarthPos(d: number): { xs: number; ys: number; lonSun: number } {
  const w = 282.9404 + 4.70935e-5 * d;
  const e = 0.016709 - 1.151e-9 * d;
  const M = 356.047 + 0.9856002585 * d;
  const E = solveKepler(M, e);
  const xv = Math.cos(E) - e;
  const yv = Math.sqrt(1 - e * e) * Math.sin(E);
  const v = Math.atan2(yv, xv) * RAD2DEG;
  const r = Math.sqrt(xv * xv + yv * yv);
  const lonSun = normalizeDeg(v + w);
  const xs = r * Math.cos(lonSun * DEG2RAD);
  const ys = r * Math.sin(lonSun * DEG2RAD);
  return { xs, ys, lonSun };
}

export function computeSolarSystemObjects(date: Date): CelestialObject[] {
  const jd = toJulianDate(date);
  const d = jd - 2451543.5;
  const ecl = (23.4393 - 3.563e-7 * d) * DEG2RAD;
  const { xs, ys } = sunHeliocentricEarthPos(d);

  const results: CelestialObject[] = [];

  {
    const N = 125.1228 - 0.0529538083 * d;
    const i = 5.1454;
    const w = 318.0634 + 0.1643573223 * d;
    const a = 60.2666;
    const e = 0.0549;
    const M = 115.3654 + 13.0649929509 * d;
    const E = solveKepler(M, e);
    const xv = a * (Math.cos(E) - e);
    const yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const v = Math.atan2(yv, xv) * RAD2DEG;
    const r = Math.sqrt(xv * xv + yv * yv);

    const Nrad = N * DEG2RAD;
    const irad = i * DEG2RAD;
    const vw = (v + w) * DEG2RAD;

    const xh = r * (Math.cos(Nrad) * Math.cos(vw) - Math.sin(Nrad) * Math.sin(vw) * Math.cos(irad));
    const yh = r * (Math.sin(Nrad) * Math.cos(vw) + Math.cos(Nrad) * Math.sin(vw) * Math.cos(irad));
    const zh = r * (Math.sin(vw) * Math.sin(irad));

    const xe = xh;
    const ye = yh * Math.cos(ecl) - zh * Math.sin(ecl);
    const ze = yh * Math.sin(ecl) + zh * Math.cos(ecl);

    const raHours = normalizeHours((Math.atan2(ye, xe) * RAD2DEG) / 15);
    const decDeg = Math.atan2(ze, Math.sqrt(xe * xe + ye * ye)) * RAD2DEG;

    const lonMoon = Math.atan2(yh, xh) * RAD2DEG;
    const { lonSun } = sunHeliocentricEarthPos(d);
    const elong = normalizeDeg(lonMoon - lonSun);
    const phasePercent = Math.round(((1 - Math.cos(elong * DEG2RAD)) / 2) * 100);
    const distKm = Math.round(r * 6371);
    const angDiamArcmin = (2 * 1737.4) / distKm * RAD2DEG * 60;

    results.push({
      id: 'moon',
      name: 'Lua',
      designation: `Fase ${phasePercent}%`,
      category: 'moon',
      raHours,
      decDeg,
      magnitude: -10.5 - (phasePercent / 100) * 2.2,
      sizeArcmin: angDiamArcmin,
      distanceLabel: `${distKm.toLocaleString(localeTag())} km`,
      spectralOrType: `Satélite Natural · Iluminação ${phasePercent}%`,
      bestFilter: 'ir_850',
      phasePercent,
      notes: 'O terminador lunar destaca crateras de impacto como Tycho, Copérnico e os mares basálticos com alto relevo.',
    });
  }

  for (const el of PLANET_ELEMENTS) {
    const N = el.N0 + el.Nd * d;
    const i = el.i0 + el.id_ * d;
    const w = el.w0 + el.wd * d;
    const a = el.a;
    const e = el.e0 + el.ed * d;
    const M = el.M0 + el.Md * d;

    const E = solveKepler(M, e);
    const xv = a * (Math.cos(E) - e);
    const yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const v = Math.atan2(yv, xv) * RAD2DEG;
    const r = Math.sqrt(xv * xv + yv * yv);

    const Nrad = N * DEG2RAD;
    const irad = i * DEG2RAD;
    const vw = (v + w) * DEG2RAD;

    const xh = r * (Math.cos(Nrad) * Math.cos(vw) - Math.sin(Nrad) * Math.sin(vw) * Math.cos(irad));
    const yh = r * (Math.sin(Nrad) * Math.cos(vw) + Math.cos(Nrad) * Math.sin(vw) * Math.cos(irad));
    const zh = r * (Math.sin(vw) * Math.sin(irad));

    const xg = xh + xs;
    const yg = yh + ys;
    const zg = zh;

    const xe = xg;
    const ye = yg * Math.cos(ecl) - zg * Math.sin(ecl);
    const ze = yg * Math.sin(ecl) + zg * Math.cos(ecl);

    const distAU = Math.sqrt(xe * xe + ye * ye + ze * ze);
    const raHours = normalizeHours((Math.atan2(ye, xe) * RAD2DEG) / 15);
    const decDeg = Math.atan2(ze, Math.sqrt(xe * xe + ye * ye)) * RAD2DEG;

    const sunDist = r;
    const earthSunDist = Math.sqrt(xs * xs + ys * ys);
    const cosPhase = Math.max(
      -1,
      Math.min(1, (sunDist * sunDist + distAU * distAU - earthSunDist * earthSunDist) / (2 * sunDist * distAU))
    );
    const phaseAngleDeg = Math.acos(cosPhase) * RAD2DEG;
    const mag = el.absMag + 5 * Math.log10(sunDist * distAU) + 0.01 * phaseAngleDeg;

    const distKm = distAU * 149597870.7;
    const angDiamArcmin = ((2 * el.radiusKm) / distKm) * RAD2DEG * 60;

    results.push({
      id: el.id,
      name: el.name,
      designation: el.designation,
      category: 'planet',
      raHours,
      decDeg,
      magnitude: Number(mag.toFixed(1)),
      sizeArcmin: Math.max(0.05, angDiamArcmin),
      distanceLabel: `${distAU.toFixed(2)} UA`,
      spectralOrType: el.spectralOrType,
      bestFilter: 'visible',
      planetColor: el.color,
      ringTiltDeg: el.ringTiltDeg,
      phasePercent: Math.round(((1 + cosPhase) / 2) * 100),
      notes: el.notes,
    });
  }

  return results;
}

export function getSunEquatorial(date: Date): { raHours: number; decDeg: number } {
  const d = toJulianDate(date) - 2451543.5;
  const ecl = (23.4393 - 3.563e-7 * d) * DEG2RAD;
  const { xs, ys } = sunHeliocentricEarthPos(d);
  const xe = xs;
  const ye = ys * Math.cos(ecl);
  const ze = ys * Math.sin(ecl);
  return {
    raHours: normalizeHours((Math.atan2(ye, xe) * RAD2DEG) / 15),
    decDeg: Math.atan2(ze, Math.sqrt(xe * xe + ye * ye)) * RAD2DEG,
  };
}
