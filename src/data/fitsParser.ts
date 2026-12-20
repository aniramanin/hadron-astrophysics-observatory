import { FitsHeaderCard, FitsImageResult } from '../types.ts';

/**
 * Binary NASA FITS (Flexible Image Transport System) Parser
 * Follows IAU FITS Standard 4.0:
 * - 2880-byte fixed logical blocks
 * - 80-character ASCII header cards (KEYWORD = VALUE / COMMENT)
 * - Big-endian binary image arrays (BITPIX 8, 16, 32, -32, -64)
 * - Physical pixel scaling: physical_val = BZERO + BSCALE * raw_val
 */
export function parseFitsBuffer(buffer: ArrayBuffer, fileName: string): FitsImageResult {
  const bytes = new Uint8Array(buffer);
  const blockSize = 2880;
  const decoder = new TextDecoder('ascii');

  const headers: FitsHeaderCard[] = [];
  let offset = 0;
  let foundEnd = false;

  while (offset + blockSize <= bytes.length && !foundEnd) {
    const blockStr = decoder.decode(bytes.subarray(offset, offset + blockSize));
    for (let cardIdx = 0; cardIdx < 36; cardIdx++) {
      const card = blockStr.slice(cardIdx * 80, (cardIdx + 1) * 80);
      const keyword = card.slice(0, 8).trim();
      if (!keyword) continue;
      if (keyword === 'END') {
        foundEnd = true;
        break;
      }
      if (card[8] === '=' && card[9] === ' ') {
        const rest = card.slice(10);
        const slashIdx = findCommentSlash(rest);
        const rawVal = (slashIdx >= 0 ? rest.slice(0, slashIdx) : rest).trim();
        const comment = slashIdx >= 0 ? rest.slice(slashIdx + 1).trim() : '';
        const cleanVal = rawVal.replace(/^'(.*)'$/, '$1').trim();
        headers.push({ keyword, value: cleanVal, comment });
      } else {
        headers.push({ keyword, value: card.slice(8).trim(), comment: '' });
      }
    }
    offset += blockSize;
  }

  if (!foundEnd) {
    throw new Error('Invalid FITS file: missing END keyword in primary header.');
  }

  const getNum = (kw: string, fallback: number): number => {
    const h = headers.find((c) => c.keyword === kw);
    if (!h) return fallback;
    const v = Number(h.value);
    return Number.isFinite(v) ? v : fallback;
  };
  const getStr = (kw: string, fallback: string): string => {
    const h = headers.find((c) => c.keyword === kw);
    return h && h.value ? h.value : fallback;
  };

  const naxis = getNum('NAXIS', 0);
  const bitpix = getNum('BITPIX', -32);
  const width = getNum('NAXIS1', 0);
  const height = naxis >= 2 ? getNum('NAXIS2', 1) : 1;
  const bscale = getNum('BSCALE', 1);
  const bzero = getNum('BZERO', 0);
  const objectName = getStr('OBJECT', 'Unknown Target');
  const telescope = getStr('TELESCOP', 'Unspecified Observatory');

  if (naxis < 1 || width <= 0 || height <= 0) {
    throw new Error(`FITS primary HDU contains no 2D image array (NAXIS=${naxis}, NAXIS1=${width}, NAXIS2=${height}).`);
  }

  const maxPixels = Math.min(width * height, 4096 * 4096);
  const bytesPerPixel = Math.abs(bitpix) / 8;
  if (offset + maxPixels * bytesPerPixel > bytes.length) {
    throw new Error('FITS image payload is truncated relative to NAXIS dimensions.');
  }

  const view = new DataView(buffer, offset);
  const pixels = new Float32Array(maxPixels);
  let bytePos = 0;

  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  let validCount = 0;

  for (let i = 0; i < maxPixels; i++) {
    let raw = 0;
    if (bitpix === 8) {
      raw = view.getUint8(bytePos);
      bytePos += 1;
    } else if (bitpix === 16) {
      raw = view.getInt16(bytePos, false);
      bytePos += 2;
    } else if (bitpix === 32) {
      raw = view.getInt32(bytePos, false);
      bytePos += 4;
    } else if (bitpix === -32) {
      raw = view.getFloat32(bytePos, false);
      bytePos += 4;
    } else if (bitpix === -64) {
      raw = view.getFloat64(bytePos, false);
      bytePos += 8;
    } else {
      throw new Error(`Unsupported FITS BITPIX value: ${bitpix}`);
    }

    const phys = Number.isFinite(raw) ? bzero + bscale * raw : 0;
    pixels[i] = phys;
    if (Number.isFinite(phys)) {
      if (phys < min) min = phys;
      if (phys > max) max = phys;
      sum += phys;
      validCount++;
    }
  }

  const mean = validCount > 0 ? sum / validCount : 0;
  let sqDiff = 0;
  for (let i = 0; i < maxPixels; i++) {
    const d = pixels[i] - mean;
    sqDiff += d * d;
  }
  const stdDev = validCount > 1 ? Math.sqrt(sqDiff / (validCount - 1)) : 0;

  // Compute sample median (subsampled if large)
  const stride = Math.max(1, Math.floor(maxPixels / 8192));
  const sample: number[] = [];
  for (let i = 0; i < maxPixels; i += stride) {
    sample.push(pixels[i]);
  }
  sample.sort((a, b) => a - b);
  const median = sample.length > 0 ? sample[Math.floor(sample.length / 2)] : mean;

  // Estimate sky background noise from lower half MAD
  const skySamples = sample.slice(0, Math.max(1, Math.floor(sample.length * 0.6)));
  const skyMed = skySamples[Math.floor(skySamples.length / 2)] ?? median;
  const skyAbsDevs = skySamples.map((v) => Math.abs(v - skyMed)).sort((a, b) => a - b);
  const mad = skyAbsDevs[Math.floor(skyAbsDevs.length / 2)] ?? stdDev * 0.6745;
  const skySigma = Math.max(1e-9, mad * 1.4826);
  const snrEstimate = (max - skyMed) / skySigma;

  // 32-bin histogram
  const bins = 32;
  const histogram = new Array<number>(bins).fill(0);
  const span = Math.max(1e-12, max - min);
  for (let i = 0; i < maxPixels; i++) {
    const idx = Math.min(bins - 1, Math.max(0, Math.floor(((pixels[i] - min) / span) * bins)));
    histogram[idx]++;
  }

  return {
    fileName,
    width,
    height,
    bitpix,
    bscale,
    bzero,
    objectName,
    telescope,
    headers,
    pixels,
    stats: {
      min,
      max,
      mean,
      stdDev,
      median,
      snrEstimate,
    },
    histogram,
  };
}

function findCommentSlash(rest: string): number {
  let inQuote = false;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "'") inQuote = !inQuote;
    else if (rest[i] === '/' && !inQuote) return i;
  }
  return -1;
}

/**
 * Generates a valid binary FITS file buffer containing a synthetic test calibration field
 * (2D Gaussian Moffat PSF sources + Poisson sky background) strictly for parser testing.
 */
export function generateSyntheticTestFitsBuffer(): ArrayBuffer {
  const width = 128;
  const height = 128;
  const headerLines = [
    formatCard('SIMPLE', 'T', 'Standard FITS calibration test frame'),
    formatCard('BITPIX', '-32', 'IEEE 32-bit floating point'),
    formatCard('NAXIS', '2', '2-dimensional CCD image'),
    formatCard('NAXIS1', String(width), 'Width in pixels'),
    formatCard('NAXIS2', String(height), 'Height in pixels'),
    formatCard('BSCALE', '1.0', 'Linear pixel scale'),
    formatCard('BZERO', '0.0', 'Zero offset'),
    formatCard('OBJECT', "'TEST-M13-CAL'", 'Synthetic calibration star field'),
    formatCard('TELESCOP', "'HADRON-TESTBENCH'", 'Synthesized FITS calibration target'),
    formatCard('FILTER', "'V-Johnson'", 'Photometric passband'),
    'END'.padEnd(80, ' '),
  ];

  const headerStr = headerLines.join('').padEnd(2880, ' ');
  const dataBytes = width * height * 4;
  const paddedDataBytes = Math.ceil(dataBytes / 2880) * 2880;
  const buffer = new ArrayBuffer(2880 + paddedDataBytes);
  const outBytes = new Uint8Array(buffer);
  for (let i = 0; i < 2880; i++) {
    outBytes[i] = headerStr.charCodeAt(i);
  }

  const stars = [
    { x: 64, y: 64, flux: 4200, fwhm: 4.5 },
    { x: 38, y: 42, flux: 1850, fwhm: 3.4 },
    { x: 92, y: 48, flux: 2600, fwhm: 3.8 },
    { x: 48, y: 94, flux: 1100, fwhm: 3.2 },
    { x: 84, y: 88, flux: 920, fwhm: 3.1 },
    { x: 24, y: 76, flux: 640, fwhm: 3.0 },
  ];

  const view = new DataView(buffer, 2880);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Deterministic pseudo-random sky noise ~ N(120, 8)
      const n1 = Math.sin((x + 1) * 12.9898 + (y + 1) * 78.233) * 43758.5453;
      const noise = ((n1 - Math.floor(n1)) - 0.5) * 18;
      let val = 120 + noise;
      for (const s of stars) {
        const dx = x - s.x;
        const dy = y - s.y;
        const r2 = dx * dx + dy * dy;
        const alpha2 = (s.fwhm * 0.5) ** 2;
        val += s.flux * Math.pow(1 + r2 / alpha2, -2.2);
      }
      view.setFloat32((y * width + x) * 4, val, false);
    }
  }
  return buffer;
}

function formatCard(keyword: string, value: string, comment: string): string {
  const kw = keyword.padEnd(8, ' ');
  const valPart = value.startsWith("'") ? value.padEnd(20, ' ') : value.padStart(20, ' ');
  return `${kw}= ${valPart} / ${comment}`.slice(0, 80).padEnd(80, ' ');
}
