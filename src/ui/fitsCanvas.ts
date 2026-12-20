import { FitsImageResult } from '../types.ts';

export type FitsStretchMode = 'asinh' | 'log' | 'linear';
export type FitsColormap = 'grayscale' | 'cyan' | 'inferno';

export function renderFitsImage(
  canvas: HTMLCanvasElement,
  fits: FitsImageResult,
  stretch: FitsStretchMode = 'asinh',
  colormap: FitsColormap = 'cyan'
): void {
  const displayW = Math.min(360, Math.max(200, fits.width));
  const displayH = Math.round((displayW * fits.height) / Math.max(1, fits.width));

  canvas.width = fits.width;
  canvas.height = fits.height;
  canvas.style.width = `${displayW}px`;
  canvas.style.height = `${displayH}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const imgData = ctx.createImageData(fits.width, fits.height);
  const data = imgData.data;

  const lo = fits.stats.median - fits.stats.stdDev * 0.25;
  const hi = fits.stats.max;
  const span = Math.max(1e-9, hi - lo);

  for (let y = 0; y < fits.height; y++) {
    // FITS origin is bottom-left; Canvas origin is top-left
    const srcRow = fits.height - 1 - y;
    for (let x = 0; x < fits.width; x++) {
      const val = fits.pixels[srcRow * fits.width + x];
      const norm = Math.min(1, Math.max(0, (val - lo) / span));

      let scaled = norm;
      if (stretch === 'asinh') {
        scaled = Math.asinh(norm * 12) / Math.asinh(12);
      } else if (stretch === 'log') {
        scaled = Math.log10(1 + norm * 99) / 2;
      }

      const [r, g, b] = applyColormap(scaled, colormap);
      const idx = (y * fits.width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

function applyColormap(t: number, cmap: FitsColormap): [number, number, number] {
  const u = Math.min(1, Math.max(0, t));
  if (cmap === 'grayscale') {
    const v = Math.round(u * 255);
    return [v, v, v];
  }
  if (cmap === 'cyan') {
    const r = Math.round(Math.pow(u, 1.8) * 195);
    const g = Math.round(Math.pow(u, 0.95) * 235);
    const b = Math.round(Math.min(1, 0.08 + Math.pow(u, 0.65) * 0.92) * 255);
    return [r, g, b];
  }
  // Inferno-like scientific palette
  const r = Math.round(Math.min(1, u * 1.45) * 255);
  const g = Math.round(Math.pow(u, 1.7) * 230);
  const b = Math.round((u < 0.5 ? u * 0.9 : 0.45 + (u - 0.5) * 1.1) * 220);
  return [r, g, b];
}

export function renderFitsHistogram(canvas: HTMLCanvasElement, histogram: number[]): void {
  const width = 320;
  const height = 84;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.save();
  ctx.scale(dpr, dpr);

  ctx.fillStyle = '#040807';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);

  const maxLog = Math.max(1, ...histogram.map((c) => Math.log10(c + 1)));
  const barW = (width - 16) / Math.max(1, histogram.length);

  ctx.fillStyle = '#11C4A0';
  histogram.forEach((count, idx) => {
    const h = (Math.log10(count + 1) / maxLog) * (height - 20);
    ctx.fillRect(8 + idx * barW, height - 10 - h, Math.max(2, barW - 2), h);
  });

  ctx.fillStyle = '#94a3b8';
  ctx.font = '9px ui-monospace, monospace';
  ctx.fillText('Log10 Pixel Intensity Histogram (32 bins)', 8, 12);
  ctx.restore();
}
