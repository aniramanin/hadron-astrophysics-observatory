import * as THREE from 'three';
import { CelestialBodyData, J2000_EPOCH_MS, ScaleMode } from '../data/solarSystemData.ts';

const DEG2RAD = Math.PI / 180;

export const REALISTIC_AU_UNITS = 260;
export const REALISTIC_KM_TO_UNITS = 0.000022;

export function dateToJ2000Days(dateMs: number): number {
  return (dateMs - J2000_EPOCH_MS) / 86400000;
}

/**
 * Solves Kepler's Equation M = E - e * sin(E) using Newton-Raphson iteration.
 */
export function solveEccentricAnomaly(meanAnomalyRad: number, eccentricity: number): number {
  let M = meanAnomalyRad % (2 * Math.PI);
  if (M < 0) M += 2 * Math.PI;

  let E = eccentricity < 0.8 ? M : Math.PI;
  for (let iter = 0; iter < 8; iter++) {
    const f = E - eccentricity * Math.sin(E) - M;
    const fPrime = 1 - eccentricity * Math.cos(E);
    const delta = f / fPrime;
    E -= delta;
    if (Math.abs(delta) < 1e-8) break;
  }
  return E;
}

export interface OrbitalState {
  position: THREE.Vector3;
  trueDistanceAU: number;
  orbitalSpeedKms: number;
}

/**
 * Computes 3D heliocentric position in Three.js coordinates (+Y = ecliptic north)
 * along with true heliocentric distance (AU) and instantaneous vis-viva velocity (km/s).
 */
export function computeKeplerianState(
  body: CelestialBodyData,
  j2000Days: number,
  scaleMode: ScaleMode,
  outPos: THREE.Vector3
): OrbitalState {
  if (body.semiMajorAxisAU === 0) {
    outPos.set(0, 0, 0);
    return { position: outPos, trueDistanceAU: 0, orbitalSpeedKms: 0 };
  }

  const nDegPerDay = 360 / body.orbitalPeriodDays;
  const meanAnomalyRad = (body.meanAnomalyJ2000Deg + nDegPerDay * j2000Days) * DEG2RAD;
  const e = body.eccentricity;
  const E = solveEccentricAnomaly(meanAnomalyRad, e);

  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  const sqrtOneMinusESq = Math.sqrt(1 - e * e);

  const xOrbNorm = cosE - e;
  const yOrbNorm = sqrtOneMinusESq * sinE;
  const rNorm = 1 - e * cosE;

  const trueDistanceAU = body.semiMajorAxisAU * rNorm;

  const orbitalSpeedKms =
    29.7847 * Math.sqrt(Math.max(0, 2 / trueDistanceAU - 1 / body.semiMajorAxisAU));

  const semiMajorScene =
    scaleMode === 'didactic'
      ? body.didacticOrbitRadius
      : body.semiMajorAxisAU * REALISTIC_AU_UNITS;

  const xOrb = xOrbNorm * semiMajorScene;
  const yOrb = yOrbNorm * semiMajorScene;

  const omega = body.argumentOfPerihelionDeg * DEG2RAD;
  const incl = body.inclinationDeg * DEG2RAD;
  const bigOmega = body.longitudeOfAscendingNodeDeg * DEG2RAD;

  const cosO = Math.cos(bigOmega);
  const sinO = Math.sin(bigOmega);
  const cosI = Math.cos(incl);
  const sinI = Math.sin(incl);
  const cosW = Math.cos(omega);
  const sinW = Math.sin(omega);

  const xEcl =
    (cosO * cosW - sinO * sinW * cosI) * xOrb +
    (-cosO * sinW - sinO * cosW * cosI) * yOrb;
  const yEcl =
    (sinO * cosW + cosO * sinW * cosI) * xOrb +
    (-sinO * sinW + cosO * cosW * cosI) * yOrb;
  const zEcl = sinW * sinI * xOrb + cosW * sinI * yOrb;

  outPos.set(xEcl, zEcl, -yEcl);

  return {
    position: outPos,
    trueDistanceAU,
    orbitalSpeedKms,
  };
}

/**
 * Generates closed ellipse points for rendering a body's true inclined Keplerian orbit.
 */
export function generateOrbitPoints(
  body: CelestialBodyData,
  scaleMode: ScaleMode,
  segments = 256
): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  if (body.semiMajorAxisAU === 0) return points;

  const semiMajorScene =
    scaleMode === 'didactic'
      ? body.didacticOrbitRadius
      : body.semiMajorAxisAU * REALISTIC_AU_UNITS;

  const e = body.eccentricity;
  const sqrtOneMinusESq = Math.sqrt(1 - e * e);

  const omega = body.argumentOfPerihelionDeg * DEG2RAD;
  const incl = body.inclinationDeg * DEG2RAD;
  const bigOmega = body.longitudeOfAscendingNodeDeg * DEG2RAD;

  const cosO = Math.cos(bigOmega);
  const sinO = Math.sin(bigOmega);
  const cosI = Math.cos(incl);
  const sinI = Math.sin(incl);
  const cosW = Math.cos(omega);
  const sinW = Math.sin(omega);

  for (let i = 0; i < segments; i++) {
    const E = (i / segments) * Math.PI * 2;
    const xOrb = (Math.cos(E) - e) * semiMajorScene;
    const yOrb = sqrtOneMinusESq * Math.sin(E) * semiMajorScene;

    const xEcl =
      (cosO * cosW - sinO * sinW * cosI) * xOrb +
      (-cosO * sinW - sinO * cosW * cosI) * yOrb;
    const yEcl =
      (sinO * cosW + cosO * sinW * cosI) * xOrb +
      (-sinO * sinW + cosO * cosW * cosI) * yOrb;
    const zEcl = sinW * sinI * xOrb + cosW * sinI * yOrb;

    points.push(new THREE.Vector3(xEcl, zEcl, -yEcl));
  }
  return points;
}

export function getBodySceneRadius(body: CelestialBodyData, scaleMode: ScaleMode): number {
  if (scaleMode === 'didactic') {
    return body.didacticRadius;
  }
  return Math.max(0.06, body.radiusKm * REALISTIC_KM_TO_UNITS);
}
