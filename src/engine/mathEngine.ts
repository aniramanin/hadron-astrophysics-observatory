import { CONSTANTS } from './constants.ts';
import { IntegrationMethod } from '../types.ts';

export type DerivativeFn = (t: number, y: Float64Array, out: Float64Array) => void;

/**
 * Forward Euler ODE step: y_{n+1} = y_n + dt * f(t_n, y_n)
 */
export function eulerStep(
  t: number,
  y: Float64Array,
  dt: number,
  deriv: DerivativeFn
): Float64Array<ArrayBuffer> {
  const n = y.length;
  const k1 = new Float64Array(n);
  const next = new Float64Array(n);
  deriv(t, y, k1);
  for (let i = 0; i < n; i++) {
    next[i] = y[i] + dt * k1[i];
  }
  return next;
}

/**
 * Classical 4th-Order Runge-Kutta (RK4) ODE step.
 */
export function rk4Step(
  t: number,
  y: Float64Array,
  dt: number,
  deriv: DerivativeFn
): Float64Array<ArrayBuffer> {
  const n = y.length;
  const k1 = new Float64Array(n);
  const k2 = new Float64Array(n);
  const k3 = new Float64Array(n);
  const k4 = new Float64Array(n);
  const tmp = new Float64Array(n);
  const next = new Float64Array(n);

  deriv(t, y, k1);

  for (let i = 0; i < n; i++) tmp[i] = y[i] + 0.5 * dt * k1[i];
  deriv(t + 0.5 * dt, tmp, k2);

  for (let i = 0; i < n; i++) tmp[i] = y[i] + 0.5 * dt * k2[i];
  deriv(t + 0.5 * dt, tmp, k3);

  for (let i = 0; i < n; i++) tmp[i] = y[i] + dt * k3[i];
  deriv(t + dt, tmp, k4);

  for (let i = 0; i < n; i++) {
    next[i] = y[i] + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  }
  return next;
}

/**
 * Adaptive Runge-Kutta-Fehlberg (RKF45) step with local truncation error estimation.
 * Returns { yNext, errorNorm, dtNext, accepted }.
 */
export function rk45AdaptiveStep(
  t: number,
  y: Float64Array,
  dt: number,
  deriv: DerivativeFn,
  tol = 1e-7
): { yNext: Float64Array<ArrayBuffer>; errorNorm: number; dtNext: number; accepted: boolean } {
  const n = y.length;
  const k1 = new Float64Array(n);
  const k2 = new Float64Array(n);
  const k3 = new Float64Array(n);
  const k4 = new Float64Array(n);
  const k5 = new Float64Array(n);
  const k6 = new Float64Array(n);
  const tmp = new Float64Array(n);
  const y4 = new Float64Array(n);
  const y5 = new Float64Array(n);

  deriv(t, y, k1);

  for (let i = 0; i < n; i++) tmp[i] = y[i] + dt * (1 / 4) * k1[i];
  deriv(t + dt / 4, tmp, k2);

  for (let i = 0; i < n; i++) {
    tmp[i] = y[i] + dt * ((3 / 32) * k1[i] + (9 / 32) * k2[i]);
  }
  deriv(t + (3 / 8) * dt, tmp, k3);

  for (let i = 0; i < n; i++) {
    tmp[i] =
      y[i] +
      dt *
        ((1932 / 2197) * k1[i] -
          (7200 / 2197) * k2[i] +
          (7296 / 2197) * k3[i]);
  }
  deriv(t + (12 / 13) * dt, tmp, k4);

  for (let i = 0; i < n; i++) {
    tmp[i] =
      y[i] +
      dt *
        ((439 / 216) * k1[i] -
          8 * k2[i] +
          (3680 / 513) * k3[i] -
          (845 / 4104) * k4[i]);
  }
  deriv(t + dt, tmp, k5);

  for (let i = 0; i < n; i++) {
    tmp[i] =
      y[i] +
      dt *
        (-(8 / 27) * k1[i] +
          2 * k2[i] -
          (3544 / 2565) * k3[i] +
          (1859 / 4104) * k4[i] -
          (11 / 40) * k5[i]);
  }
  deriv(t + 0.5 * dt, tmp, k6);

  let maxErr = 0;
  for (let i = 0; i < n; i++) {
    y4[i] =
      y[i] +
      dt *
        ((25 / 216) * k1[i] +
          (1408 / 2565) * k3[i] +
          (2197 / 4104) * k4[i] -
          (1 / 5) * k5[i]);
    y5[i] =
      y[i] +
      dt *
        ((16 / 135) * k1[i] +
          (6656 / 12825) * k3[i] +
          (28561 / 56430) * k4[i] -
          (9 / 50) * k5[i] +
          (2 / 55) * k6[i]);
    const scale = Math.max(1e-12, Math.abs(y[i]));
    const err = Math.abs(y5[i] - y4[i]) / scale;
    if (err > maxErr) maxErr = err;
  }

  const safety = 0.9;
  const factor =
    maxErr === 0 ? 2.0 : safety * Math.pow(tol / maxErr, 0.2);
  const clampedFactor = Math.min(4.0, Math.max(0.2, factor));

  return {
    yNext: y5,
    errorNorm: maxErr,
    dtNext: dt * clampedFactor,
    accepted: maxErr <= tol,
  };
}

/**
 * Symplectic Velocity Verlet step for N-body gravitational dynamics.
 * Conserves phase-space volume and bounds Hamiltonian energy drift.
 */
export interface NBodyParticle {
  mass: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ax: number;
  ay: number;
  az: number;
}

export function computeNBodyAccelerations(
  bodies: NBodyParticle[],
  G = CONSTANTS.G,
  softening = 1e-4
): void {
  const n = bodies.length;
  const eps2 = softening * softening;
  for (let i = 0; i < n; i++) {
    bodies[i].ax = 0;
    bodies[i].ay = 0;
    bodies[i].az = 0;
  }
  for (let i = 0; i < n; i++) {
    const bi = bodies[i];
    for (let j = i + 1; j < n; j++) {
      const bj = bodies[j];
      const dx = bj.x - bi.x;
      const dy = bj.y - bi.y;
      const dz = bj.z - bi.z;
      const r2 = dx * dx + dy * dy + dz * dz + eps2;
      const invR3 = 1 / (r2 * Math.sqrt(r2));
      const f = G * invR3;
      bi.ax += f * bj.mass * dx;
      bi.ay += f * bj.mass * dy;
      bi.az += f * bj.mass * dz;
      bj.ax -= f * bi.mass * dx;
      bj.ay -= f * bi.mass * dy;
      bj.az -= f * bi.mass * dz;
    }
  }
}

export function velocityVerletNBodyStep(
  bodies: NBodyParticle[],
  dt: number,
  G = CONSTANTS.G,
  softening = 1e-4
): void {
  const n = bodies.length;
  for (let i = 0; i < n; i++) {
    const b = bodies[i];
    b.vx += 0.5 * b.ax * dt;
    b.vy += 0.5 * b.ay * dt;
    b.vz += 0.5 * b.az * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
  }
  computeNBodyAccelerations(bodies, G, softening);
  for (let i = 0; i < n; i++) {
    const b = bodies[i];
    b.vx += 0.5 * b.ax * dt;
    b.vy += 0.5 * b.ay * dt;
    b.vz += 0.5 * b.az * dt;
  }
}

export function computeNBodyTotalEnergy(
  bodies: NBodyParticle[],
  G = CONSTANTS.G,
  softening = 1e-4
): number {
  let ke = 0;
  let pe = 0;
  const eps2 = softening * softening;
  for (let i = 0; i < bodies.length; i++) {
    const bi = bodies[i];
    ke += 0.5 * bi.mass * (bi.vx * bi.vx + bi.vy * bi.vy + bi.vz * bi.vz);
    for (let j = i + 1; j < bodies.length; j++) {
      const bj = bodies[j];
      const dx = bj.x - bi.x;
      const dy = bj.y - bi.y;
      const dz = bj.z - bi.z;
      const r = Math.sqrt(dx * dx + dy * dy + dz * dz + eps2);
      pe -= (G * bi.mass * bj.mass) / r;
    }
  }
  return ke + pe;
}

/**
 * 8-Point Composite Gauss-Legendre Quadrature over [a, b].
 */
const GL8_NODES = [
  -0.9602898564975363,
  -0.7966664774136267,
  -0.525532409916329,
  -0.1834346424956498,
  0.1834346424956498,
  0.525532409916329,
  0.7966664774136267,
  0.9602898564975363,
];
const GL8_WEIGHTS = [
  0.1012285362903763,
  0.2223810344533745,
  0.3137066458778873,
  0.362683783378362,
  0.362683783378362,
  0.3137066458778873,
  0.2223810344533745,
  0.1012285362903763,
];

export function gaussLegendreIntegrate(
  fn: (x: number) => number,
  a: number,
  b: number,
  panels = 16
): number {
  if (a === b) return 0;
  const h = (b - a) / panels;
  let sum = 0;
  for (let p = 0; p < panels; p++) {
    const x0 = a + p * h;
    const x1 = x0 + h;
    const mid = 0.5 * (x0 + x1);
    const half = 0.5 * (x1 - x0);
    let panelSum = 0;
    for (let i = 0; i < 8; i++) {
      panelSum += GL8_WEIGHTS[i] * fn(mid + half * GL8_NODES[i]);
    }
    sum += half * panelSum;
  }
  return sum;
}

/**
 * Composite Simpson's 1/3 Rule (n must be even).
 */
export function simpsonIntegrate(
  fn: (x: number) => number,
  a: number,
  b: number,
  n = 100
): number {
  const steps = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / steps;
  let sum = fn(a) + fn(b);
  for (let i = 1; i < steps; i++) {
    sum += (i % 2 === 0 ? 2 : 4) * fn(a + i * h);
  }
  return (sum * h) / 3;
}

/**
 * 1D Explicit Finite-Difference PDE Solver for Thermal / Radiative Diffusion:
 * dT/dt = alpha * d^2T/dx^2 + source(x)
 */
export function solveDiffusionPDE1D(
  initialField: Float64Array,
  alpha: number,
  dx: number,
  dt: number,
  steps: number,
  source?: Float64Array
): Float64Array<ArrayBuffer> {
  const n = initialField.length;
  let u = new Float64Array(initialField);
  let uNext = new Float64Array(n);
  // Enforce CFL stability condition r = alpha * dt / dx^2 <= 0.45
  const rRaw = (alpha * dt) / (dx * dx);
  const subSteps = Math.max(1, Math.ceil(rRaw / 0.4));
  const subDt = dt / subSteps;
  const r = (alpha * subDt) / (dx * dx);

  for (let s = 0; s < steps * subSteps; s++) {
    uNext[0] = u[0];
    uNext[n - 1] = u[n - 1];
    for (let i = 1; i < n - 1; i++) {
      const src = source ? source[i] * subDt : 0;
      uNext[i] = u[i] + r * (u[i + 1] - 2 * u[i] + u[i - 1]) + src;
    }
    const tmp = u;
    u = uNext;
    uNext = tmp;
  }
  return u;
}

/**
 * Cooley-Tukey Radix-2 Fast Fourier Transform (power of 2 length).
 * Returns frequency-domain magnitudes and phases.
 */
export function fftRadix2(signal: Float64Array): {
  real: Float64Array<ArrayBuffer>;
  imag: Float64Array<ArrayBuffer>;
  power: Float64Array<ArrayBuffer>;
} {
  let n = 1;
  while (n < signal.length) n <<= 1;
  const real = new Float64Array(n);
  const imag = new Float64Array(n);
  real.set(signal);

  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      const tr = real[i];
      real[i] = real[j];
      real[j] = tr;
      const ti = imag[i];
      imag[i] = imag[j];
      imag[j] = ti;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      const half = len >> 1;
      for (let j = 0; j < half; j++) {
        const uRe = real[i + j];
        const uIm = imag[i + j];
        const vRe = real[i + j + half] * wRe - imag[i + j + half] * wIm;
        const vIm = real[i + j + half] * wIm + imag[i + j + half] * wRe;
        real[i + j] = uRe + vRe;
        imag[i + j] = uIm + vIm;
        real[i + j + half] = uRe - vRe;
        imag[i + j + half] = uIm - vIm;
        const nextWRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nextWRe;
      }
    }
  }

  const power = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    power[i] = (real[i] * real[i] + imag[i] * imag[i]) / n;
  }
  return { real, imag, power };
}

/**
 * Box-Muller Gaussian Random Sample + Monte Carlo Uncertainty Propagation.
 */
export function gaussianRandom(mean = 0, stdDev = 1): number {
  let u1 = Math.random();
  while (u1 <= 1e-12) u1 = Math.random();
  const u2 = Math.random();
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z0 * stdDev;
}

export interface MonteCarloResult {
  mean: number;
  stdDev: number;
  ci95Low: number;
  ci95High: number;
  samples: number[];
}

export function monteCarloUncertainty(
  modelFn: (inputs: number[]) => number,
  nominalInputs: number[],
  inputSigmas: number[],
  sampleCount = 500
): MonteCarloResult {
  const samples: number[] = new Array(sampleCount);
  const perturbed = new Array(nominalInputs.length);

  for (let s = 0; s < sampleCount; s++) {
    for (let i = 0; i < nominalInputs.length; i++) {
      perturbed[i] = gaussianRandom(nominalInputs[i], inputSigmas[i]);
    }
    samples[s] = modelFn(perturbed);
  }

  let sum = 0;
  for (let i = 0; i < sampleCount; i++) sum += samples[i];
  const mean = sum / sampleCount;

  let varSum = 0;
  for (let i = 0; i < sampleCount; i++) {
    const d = samples[i] - mean;
    varSum += d * d;
  }
  const stdDev = Math.sqrt(varSum / Math.max(1, sampleCount - 1));
  const sorted = [...samples].sort((a, b) => a - b);
  const ci95Low = sorted[Math.floor(sampleCount * 0.025)] ?? mean - 1.96 * stdDev;
  const ci95High = sorted[Math.floor(sampleCount * 0.975)] ?? mean + 1.96 * stdDev;

  return { mean, stdDev, ci95Low, ci95High, samples };
}

/**
 * Tensor & Metric Calculus: Schwarzschild & Boyer-Lindquist Kerr Metric Components g_{mu nu}
 * Coordinates: (t, r, theta, phi) in geometric units (G = c = 1, M = 1) or SI.
 */
export function kerrMetricTensor(
  M_kg: number,
  spinAStar: number,
  r_m: number,
  thetaRad: number
): number[][] {
  const r_g = (CONSTANTS.G * M_kg) / (CONSTANTS.c * CONSTANTS.c);
  const a = spinAStar * r_g;
  const sinT = Math.sin(thetaRad);
  const cosT = Math.cos(thetaRad);
  const sin2 = sinT * sinT;
  const Sigma = r_m * r_m + a * a * cosT * cosT;
  const Delta = r_m * r_m - 2 * r_g * r_m + a * a;

  const g_tt = -(1 - (2 * r_g * r_m) / Sigma);
  const g_tphi = -(2 * r_g * r_m * a * sin2) / Sigma;
  const g_rr = Sigma / Math.max(1e-9, Delta);
  const g_thetatheta = Sigma;
  const g_phiphi =
    (r_m * r_m + a * a + (2 * r_g * r_m * a * a * sin2) / Sigma) * sin2;

  return [
    [g_tt, 0, 0, g_tphi],
    [0, g_rr, 0, 0],
    [0, 0, g_thetatheta, 0],
    [g_tphi, 0, 0, g_phiphi],
  ];
}

/**
 * Benchmark ODE Integrators on a dimensionless Keplerian Two-Body Problem (mu=1, e=0.4).
 * Compares energy conservation error |E(t) - E_0| / |E_0| across Euler, RK4, RK45, Velocity Verlet.
 */
export function benchmarkKeplerIntegrators(
  method: IntegrationMethod,
  eccentricity: number,
  orbits = 3,
  stepsPerOrbit = 120
): {
  trajectory: Array<{ x: number; y: number }>;
  energyErrorSeries: Array<{ x: number; y: number }>;
  maxRelEnergyError: number;
  finalStepCount: number;
} {
  const e = Math.min(0.85, Math.max(0, eccentricity));
  // Initial conditions at periapsis: r = 1 - e, v_y = sqrt((1 + e) / (1 - e))
  let x = 1 - e;
  let y = 0;
  let vx = 0;
  let vy = Math.sqrt((1 + e) / (1 - e));
  const period = 2 * Math.PI;
  const totalTime = orbits * period;
  const dt = period / stepsPerOrbit;

  const energy = (px: number, py: number, pvx: number, pvy: number) =>
    0.5 * (pvx * pvx + pvy * pvy) - 1 / Math.sqrt(px * px + py * py);
  const E0 = energy(x, y, vx, vy);

  const trajectory: Array<{ x: number; y: number }> = [{ x, y }];
  const energyErrorSeries: Array<{ x: number; y: number }> = [{ x: 0, y: 0 }];
  let maxErr = 0;
  let steps = 0;

  const deriv: DerivativeFn = (_t, s, out) => {
    const r2 = s[0] * s[0] + s[1] * s[1];
    const invR3 = -1 / (r2 * Math.sqrt(r2));
    out[0] = s[2];
    out[1] = s[3];
    out[2] = s[0] * invR3;
    out[3] = s[1] * invR3;
  };

  let t = 0;
  if (method === IntegrationMethod.RK45) {
    let curDt = dt;
    let state = new Float64Array([x, y, vx, vy]);
    while (t < totalTime && steps < 5000) {
      if (t + curDt > totalTime) curDt = totalTime - t;
      const res = rk45AdaptiveStep(t, state, curDt, deriv, 1e-8);
      if (res.accepted || curDt <= 1e-5) {
        t += curDt;
        state = res.yNext;
        steps++;
        const E = energy(state[0], state[1], state[2], state[3]);
        const relErr = Math.abs((E - E0) / E0);
        if (relErr > maxErr) maxErr = relErr;
        if (steps % 2 === 0) {
          trajectory.push({ x: state[0], y: state[1] });
          energyErrorSeries.push({ x: t / period, y: Math.log10(Math.max(1e-15, relErr)) });
        }
      }
      curDt = res.dtNext;
    }
  } else if (method === IntegrationMethod.VERLET) {
    const totalSteps = Math.round(orbits * stepsPerOrbit);
    let r2 = x * x + y * y;
    let invR3 = -1 / (r2 * Math.sqrt(r2));
    let ax = x * invR3;
    let ay = y * invR3;
    for (let i = 0; i < totalSteps; i++) {
      vx += 0.5 * ax * dt;
      vy += 0.5 * ay * dt;
      x += vx * dt;
      y += vy * dt;
      r2 = x * x + y * y;
      invR3 = -1 / (r2 * Math.sqrt(r2));
      ax = x * invR3;
      ay = y * invR3;
      vx += 0.5 * ax * dt;
      vy += 0.5 * ay * dt;
      t += dt;
      steps++;
      const E = energy(x, y, vx, vy);
      const relErr = Math.abs((E - E0) / E0);
      if (relErr > maxErr) maxErr = relErr;
      if (i % 2 === 0) {
        trajectory.push({ x, y });
        energyErrorSeries.push({ x: t / period, y: Math.log10(Math.max(1e-15, relErr)) });
      }
    }
  } else {
    const totalSteps = Math.round(orbits * stepsPerOrbit);
    let state = new Float64Array([x, y, vx, vy]);
    for (let i = 0; i < totalSteps; i++) {
      state =
        method === IntegrationMethod.EULER
          ? eulerStep(t, state, dt, deriv)
          : rk4Step(t, state, dt, deriv);
      t += dt;
      steps++;
      const E = energy(state[0], state[1], state[2], state[3]);
      const relErr = Math.abs((E - E0) / E0);
      if (relErr > maxErr) maxErr = relErr;
      if (i % 2 === 0) {
        trajectory.push({ x: state[0], y: state[1] });
        energyErrorSeries.push({ x: t / period, y: Math.log10(Math.max(1e-15, relErr)) });
      }
    }
  }

  return {
    trajectory,
    energyErrorSeries,
    maxRelEnergyError: maxErr,
    finalStepCount: steps,
  };
}
