const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function normalizeHours(h: number): number {
  let res = h % 24;
  if (res < 0) res += 24;
  return res;
}

export function normalizeDeg(d: number): number {
  let res = d % 360;
  if (res < 0) res += 360;
  return res;
}

export function clampDec(dec: number): number {
  return Math.max(-89.95, Math.min(89.95, dec));
}

export function toJulianDate(date: Date): number {
  return date.getTime() / 86400000 + 2440587.5;
}

/**
 * Greenwich Mean Sidereal Time in hours [0, 24)
 */
export function getGMSTHours(date: Date): number {
  const jd = toJulianDate(date);
  const d = jd - 2451545.0;
  const t = d / 36525.0;
  const gmstDeg =
    280.46061837 +
    360.98564736629 * d +
    0.000387933 * t * t -
    (t * t * t) / 38710000;
  return normalizeDeg(gmstDeg) / 15;
}

/**
 * Local Sidereal Time in hours [0, 24)
 */
export function getLSTHours(date: Date, lonDeg: number): number {
  return normalizeHours(getGMSTHours(date) + lonDeg / 15);
}

/**
 * Convert Equatorial (RA hours, Dec deg) to Horizontal (Alt deg, Az deg from North clockwise)
 */
export function eqToHor(
  raHours: number,
  decDeg: number,
  latDeg: number,
  lstHours: number
): { altDeg: number; azDeg: number } {
  const haRad = (lstHours - raHours) * 15 * DEG2RAD;
  const decRad = decDeg * DEG2RAD;
  const latRad = latDeg * DEG2RAD;

  const sinAlt =
    Math.sin(decRad) * Math.sin(latRad) +
    Math.cos(decRad) * Math.cos(latRad) * Math.cos(haRad);
  const altRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

  const cosAlt = Math.cos(altRad);
  let azDeg = 0;
  if (Math.abs(cosAlt) > 1e-6) {
    const cosAz =
      (Math.sin(decRad) - Math.sin(altRad) * Math.sin(latRad)) /
      (cosAlt * Math.cos(latRad));
    const sinAz = (-Math.cos(decRad) * Math.sin(haRad)) / cosAlt;
    azDeg = normalizeDeg(Math.atan2(sinAz, cosAz) * RAD2DEG);
  }

  return {
    altDeg: altRad * RAD2DEG,
    azDeg,
  };
}

/**
 * Convert Horizontal (Alt deg, Az deg) back to Equatorial (RA hours, Dec deg)
 */
export function horToEq(
  altDeg: number,
  azDeg: number,
  latDeg: number,
  lstHours: number
): { raHours: number; decDeg: number } {
  const altRad = altDeg * DEG2RAD;
  const azRad = azDeg * DEG2RAD;
  const latRad = latDeg * DEG2RAD;

  const sinDec =
    Math.sin(altRad) * Math.sin(latRad) +
    Math.cos(altRad) * Math.cos(latRad) * Math.cos(azRad);
  const decRad = Math.asin(Math.max(-1, Math.min(1, sinDec)));

  const cosDec = Math.cos(decRad);
  let haRad = 0;
  if (Math.abs(cosDec) > 1e-6) {
    const cosHa =
      (Math.sin(altRad) - Math.sin(decRad) * Math.sin(latRad)) /
      (cosDec * Math.cos(latRad));
    const sinHa = (-Math.cos(altRad) * Math.sin(azRad)) / cosDec;
    haRad = Math.atan2(sinHa, cosHa);
  }

  return {
    raHours: normalizeHours(lstHours - (haRad * RAD2DEG) / 15),
    decDeg: decRad * RAD2DEG,
  };
}

/**
 * Stereographic projection around center (centerRaHours, centerDecDeg)
 * Standard sky chart looking up: North is UP (+Y), East is LEFT (-X), West is RIGHT (+X).
 * Returns null if behind the hemisphere (> 115 deg from center).
 */
export function projectEquatorial(
  raHours: number,
  decDeg: number,
  centerRaHours: number,
  centerDecDeg: number
): { xDeg: number; yDeg: number; angDistDeg: number } | null {
  const ra = raHours * 15 * DEG2RAD;
  const dec = decDeg * DEG2RAD;
  const ra0 = centerRaHours * 15 * DEG2RAD;
  const dec0 = centerDecDeg * DEG2RAD;

  const dRa = ra - ra0;
  const sinDec = Math.sin(dec);
  const cosDec = Math.cos(dec);
  const sinDec0 = Math.sin(dec0);
  const cosDec0 = Math.cos(dec0);
  const cosDRa = Math.cos(dRa);

  const cosC = sinDec0 * sinDec + cosDec0 * cosDec * cosDRa;
  const angDistDeg = Math.acos(Math.max(-1, Math.min(1, cosC))) * RAD2DEG;
  if (cosC < -0.35) {
    return null;
  }

  const k = 2 / Math.max(0.15, 1 + cosC);
  const xRad = -k * cosDec * Math.sin(dRa);
  const yRad = k * (cosDec0 * sinDec - sinDec0 * cosDec * cosDRa);

  return {
    xDeg: xRad * RAD2DEG,
    yDeg: yRad * RAD2DEG,
    angDistDeg,
  };
}

/**
 * Inverse stereographic projection from tangent-plane degrees (xDeg, yDeg) to (raHours, decDeg)
 */
export function unprojectEquatorial(
  xDeg: number,
  yDeg: number,
  centerRaHours: number,
  centerDecDeg: number
): { raHours: number; decDeg: number } {
  const x = xDeg * DEG2RAD;
  const y = yDeg * DEG2RAD;
  const rho = Math.sqrt(x * x + y * y);
  if (rho < 1e-9) {
    return { raHours: centerRaHours, decDeg: centerDecDeg };
  }

  const c = 2 * Math.atan(rho / 2);
  const sinC = Math.sin(c);
  const cosC = Math.cos(c);

  const ra0 = centerRaHours * 15 * DEG2RAD;
  const dec0 = centerDecDeg * DEG2RAD;
  const sinDec0 = Math.sin(dec0);
  const cosDec0 = Math.cos(dec0);

  const dec = Math.asin(
    Math.max(-1, Math.min(1, cosC * sinDec0 + (y * sinC * cosDec0) / rho))
  );
  const ra =
    ra0 +
    Math.atan2(-x * sinC, rho * cosDec0 * cosC - y * sinDec0 * sinC);

  return {
    raHours: normalizeHours((ra * RAD2DEG) / 15),
    decDeg: dec * RAD2DEG,
  };
}

export function angularSeparationDeg(
  ra1Hours: number,
  dec1Deg: number,
  ra2Hours: number,
  dec2Deg: number
): number {
  const ra1 = ra1Hours * 15 * DEG2RAD;
  const dec1 = dec1Deg * DEG2RAD;
  const ra2 = ra2Hours * 15 * DEG2RAD;
  const dec2 = dec2Deg * DEG2RAD;

  const cosD =
    Math.sin(dec1) * Math.sin(dec2) +
    Math.cos(dec1) * Math.cos(dec2) * Math.cos(ra1 - ra2);
  return Math.acos(Math.max(-1, Math.min(1, cosD))) * RAD2DEG;
}

export function formatRA(raHours: number): string {
  const totalSec = Math.round(normalizeHours(raHours) * 3600);
  const h = Math.floor(totalSec / 3600) % 24;
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export function formatDec(decDeg: number): string {
  const sign = decDeg >= 0 ? '+' : '-';
  const absSec = Math.round(Math.abs(decDeg) * 3600);
  const d = Math.floor(absSec / 3600);
  const m = Math.floor((absSec % 3600) / 60);
  const s = absSec % 60;
  return `${sign}${String(d).padStart(2, '0')}° ${String(m).padStart(2, '0')}' ${String(s).padStart(2, '0')}"`;
}

export function formatTimeHMS(hours: number): string {
  const totalSec = Math.round(normalizeHours(hours) * 3600);
  const h = Math.floor(totalSec / 3600) % 24;
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function azimuthCompassLabel(azDeg: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'L', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
  const idx = Math.round(normalizeDeg(azDeg) / 22.5) % 16;
  return dirs[idx];
}

/**
 * Convert B-V color index (-0.35 blue O-star to +2.0 red M-star) into RGB
 */
export function bvToRgb(bv: number): [number, number, number] {
  const t = Math.max(-0.4, Math.min(2.0, bv));
  let r = 255;
  let g = 255;
  let b = 255;

  if (t < 0.0) {
    const f = (t + 0.4) / 0.4;
    r = Math.round(155 + 85 * f);
    g = Math.round(190 + 60 * f);
    b = 255;
  } else if (t < 0.4) {
    const f = t / 0.4;
    r = Math.round(240 + 15 * f);
    g = Math.round(246 + 8 * f);
    b = Math.round(255 - 15 * f);
  } else if (t < 0.9) {
    const f = (t - 0.4) / 0.5;
    r = 255;
    g = Math.round(252 - 22 * f);
    b = Math.round(240 - 65 * f);
  } else if (t < 1.4) {
    const f = (t - 0.9) / 0.5;
    r = 255;
    g = Math.round(230 - 50 * f);
    b = Math.round(175 - 70 * f);
  } else {
    const f = (t - 1.4) / 0.6;
    r = 255;
    g = Math.round(180 - 55 * f);
    b = Math.round(105 - 45 * f);
  }

  return [r, g, b];
}
