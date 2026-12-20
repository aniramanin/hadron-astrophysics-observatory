/**
 * Fundamental Physical & Astronomical Constants
 * Sources:
 * - CODATA 2018 / 2022 Recommended Values (NIST)
 * - IAU 2015 Resolution B3 (Nominal Solar & Planetary Constants)
 * - Planck Collaboration 2018 Cosmological Parameters (A&A 641, A6)
 */
export const CONSTANTS = {
  // Fundamental SI Constants (exact or CODATA 2018)
  G: 6.67430e-11, // m^3 kg^-1 s^-2 (Newtonian gravitational constant)
  c: 2.99792458e8, // m s^-1 (exact speed of light in vacuum)
  h: 6.62607015e-34, // J s (exact Planck constant)
  hbar: 1.054571817e-34, // J s (reduced Planck constant)
  k_B: 1.380649e-23, // J K^-1 (exact Boltzmann constant)
  sigma_SB: 5.670374419e-8, // W m^-2 K^-4 (Stefan-Boltzmann constant)
  e: 1.602176634e-19, // C (exact elementary charge)
  m_p: 1.67262192369e-27, // kg (proton mass)
  m_e: 9.1093837015e-31, // kg (electron mass)
  m_H: 1.6735575e-27, // kg (hydrogen atom mass)
  sigma_T: 6.6524587321e-29, // m^2 (Thomson scattering cross section)
  a_rad: 7.56573325e-16, // J m^-3 K^-4 (radiation density constant 4*sigma_SB/c)

  // IAU 2015 Nominal Astronomical Constants
  M_sun: 1.98847e30, // kg
  R_sun: 6.957e8, // m (IAU 2015 nominal solar radius)
  L_sun: 3.828e26, // W (IAU 2015 nominal solar luminosity)
  T_eff_sun: 5772, // K (IAU 2015 nominal solar effective temperature)
  AU: 1.495978707e11, // m (exact IAU 2012 astronomical unit)
  pc: 3.0856775814913673e16, // m (parsec = 648000/pi AU)
  kpc: 3.0856775814913673e19, // m
  Mpc: 3.0856775814913673e22, // m
  ly: 9.4607304725808e15, // m (Julian light-year)
  yr: 3.15576e7, // s (Julian year = 365.25 days)
  Gyr: 3.15576e16, // s
  day: 86400, // s

  // Planetary Constants (IAU 2015 / NASA Fact Sheet)
  M_earth: 5.97217e24, // kg
  R_earth: 6.3781e6, // m (equatorial)
  M_jup: 1.89813e27, // kg
  R_jup: 7.1492e7, // m

  // Planck 2018 Baseline Cosmology
  H0_Planck: 67.4, // km s^-1 Mpc^-1
  Omega_m_Planck: 0.315,
  Omega_Lambda_Planck: 0.685,
  Omega_r_Planck: 9.15e-5, // photons + relativistic neutrinos at z=0
  T_CMB_0: 2.72548, // K (Fixsen 2009 COBE/FIRAS)

  // Energy Conversions
  J_per_eV: 1.602176634e-19,
  J_per_MtTNT: 4.184e15, // 1 Megaton TNT = 4.184e15 J
} as const;

/**
 * Format a numeric value with controlled significant figures and scientific notation.
 */
export function formatScientific(
  value: number,
  sigFigs = 4,
  useUnicodeExp = false
): string {
  if (!Number.isFinite(value)) return 'NaN';
  if (value === 0) return '0';

  const abs = Math.abs(value);
  if (abs >= 1e-3 && abs < 1e4) {
    return Number(value.toPrecision(sigFigs)).toString();
  }
  const expStr = value.toExponential(Math.max(1, sigFigs - 1));
  if (!useUnicodeExp) return expStr;
  const [mantissa, exp] = expStr.split('e');
  const cleanExp = exp.replace(/^\+/, '');
  return `${mantissa} × 10^${cleanExp}`;
}

/**
 * Validate numerical range and finiteness of physical input parameters.
 */
export function clampParameter(
  val: number,
  min: number,
  max: number,
  fallback: number
): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, val));
}

/**
 * Dimensional consistency descriptor: verifies [M^a L^b T^c Theta^d] exponents.
 */
export interface DimensionVector {
  M: number;
  L: number;
  T: number;
  Theta: number;
}

export function formatDimensions(d: DimensionVector): string {
  const parts: string[] = [];
  if (d.M !== 0) parts.push(`M^${d.M}`);
  if (d.L !== 0) parts.push(`L^${d.L}`);
  if (d.T !== 0) parts.push(`T^${d.T}`);
  if (d.Theta !== 0) parts.push(`Θ^${d.Theta}`);
  return parts.length > 0 ? `[${parts.join(' · ')}]` : '[dimensionless]';
}

export function dimensionsMatch(
  lhs: DimensionVector,
  rhs: DimensionVector
): boolean {
  return (
    Math.abs(lhs.M - rhs.M) < 1e-9 &&
    Math.abs(lhs.L - rhs.L) < 1e-9 &&
    Math.abs(lhs.T - rhs.T) < 1e-9 &&
    Math.abs(lhs.Theta - rhs.Theta) < 1e-9
  );
}
