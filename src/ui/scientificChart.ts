import { PlotConfig } from '../types.ts';
import { formatScientific } from '../engine/constants.ts';

// Unified mission-control series palette (mint primary, then neutral/ice tones)
const SERIES_PALETTE = ['#E5E5E5', '#11C4A0', '#8C8C8C', '#F2C66D', '#5C5C5C'];

function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 3 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t}…`;
}

export function renderScientificChart(
  canvas: HTMLCanvasElement,
  plot: PlotConfig,
  width = 460,
  height = 240
): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);

  // Background
  ctx.fillStyle = '#070707';
  ctx.fillRect(0, 0, width, height);
  const seriesColor = (i: number): string => SERIES_PALETTE[i % SERIES_PALETTE.length];

  const padLeft = 58;
  const padRight = 16;
  const padTop = 48;
  const padBottom = 38;
  const plotW = Math.max(40, width - padLeft - padRight);
  const plotH = Math.max(40, height - padTop - padBottom);

  // Collect bounds across all series & marker
  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;

  const transformX = (x: number): number => (plot.xLog ? Math.log10(Math.max(1e-12, x)) : x);
  const transformY = (y: number): number => (plot.yLog ? Math.log10(Math.max(1e-12, y)) : y);

  for (const s of plot.series) {
    for (const pt of s.points) {
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
      const tx = transformX(pt.x);
      const ty = transformY(pt.y);
      if (tx < xMin) xMin = tx;
      if (tx > xMax) xMax = tx;
      if (ty < yMin) yMin = ty;
      if (ty > yMax) yMax = ty;
    }
  }
  if (plot.marker && Number.isFinite(plot.marker.x) && Number.isFinite(plot.marker.y)) {
    const mx = transformX(plot.marker.x);
    const my = transformY(plot.marker.y);
    if (mx < xMin) xMin = mx;
    if (mx > xMax) xMax = mx;
    if (my < yMin) yMin = my;
    if (my > yMax) yMax = my;
  }

  if (!Number.isFinite(xMin) || !Number.isFinite(yMin)) {
    xMin = 0;
    xMax = 1;
    yMin = 0;
    yMax = 1;
  }

  if (Math.abs(xMax - xMin) < 1e-12) {
    xMin -= 0.5;
    xMax += 0.5;
  }
  if (Math.abs(yMax - yMin) < 1e-12) {
    yMin -= 0.5;
    yMax += 0.5;
  }

  const yPad = (yMax - yMin) * 0.08;
  yMin -= yPad;
  yMax += yPad;

  const toScreenX = (rawX: number): number => {
    const tx = transformX(rawX);
    const norm = (tx - xMin) / (xMax - xMin);
    const u = plot.xInvert ? 1 - norm : norm;
    return padLeft + u * plotW;
  };
  const toScreenY = (rawY: number): number => {
    const ty = transformY(rawY);
    const norm = (ty - yMin) / (yMax - yMin);
    return padTop + (1 - norm) * plotH;
  };

  // Grid lines & Ticks
  ctx.font = '9.5px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillStyle = '#878787';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.lineWidth = 1;

  const numTicks = 4;
  for (let i = 0; i <= numTicks; i++) {
    const frac = i / numTicks;
    const gx = padLeft + frac * plotW;
    ctx.beginPath();
    ctx.moveTo(gx, padTop);
    ctx.lineTo(gx, padTop + plotH);
    ctx.stroke();

    const dataValX = plot.xInvert ? xMax - frac * (xMax - xMin) : xMin + frac * (xMax - xMin);
    const dispX = plot.xLog ? Math.pow(10, dataValX) : dataValX;
    ctx.textAlign = 'center';
    ctx.fillText(formatScientific(dispX, 3), gx, padTop + plotH + 14);

    const gy = padTop + frac * plotH;
    ctx.beginPath();
    ctx.moveTo(padLeft, gy);
    ctx.lineTo(padLeft + plotW, gy);
    ctx.stroke();

    const dataValY = yMax - frac * (yMax - yMin);
    const dispY = plot.yLog ? Math.pow(10, dataValY) : dataValY;
    ctx.textAlign = 'right';
    ctx.fillText(formatScientific(dispY, 3), padLeft - 6, gy + 3);
  }

  // Title & Axis Labels
  ctx.font = '600 11.5px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#F7F7F7';
  ctx.textAlign = 'left';
  ctx.fillText(fitText(ctx, plot.title, width - 24), 12, 19);

  ctx.font = '10px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#878787';
  ctx.textAlign = 'center';
  ctx.fillText(plot.xLabel, padLeft + plotW / 2, height - 6);

  ctx.save();
  ctx.translate(12, padTop + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(plot.yLabel, 0, 0);
  ctx.restore();

  // Series Curves
  ctx.save();
  ctx.beginPath();
  ctx.rect(padLeft, padTop, plotW, plotH);
  ctx.clip();

  plot.series.forEach((s, si) => {
    if (s.points.length === 0) return;
    ctx.strokeStyle = seriesColor(si);
    ctx.lineWidth = s.dashed ? 1.4 : 2.0;
    ctx.setLineDash(s.dashed ? [5, 4] : []);
    ctx.beginPath();
    let started = false;
    for (const pt of s.points) {
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
      const sx = toScreenX(pt.x);
      const sy = toScreenY(pt.y);
      if (!started) {
        ctx.moveTo(sx, sy);
        started = true;
      } else {
        ctx.lineTo(sx, sy);
      }
    }
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // Active Marker Callout
  if (plot.marker && Number.isFinite(plot.marker.x) && Number.isFinite(plot.marker.y)) {
    const mx = toScreenX(plot.marker.x);
    const my = toScreenY(plot.marker.y);
    const mCol = '#E5E5E5';

    ctx.strokeStyle = 'rgba(229, 229, 229, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(mx, padTop);
    ctx.lineTo(mx, padTop + plotH);
    ctx.moveTo(padLeft, my);
    ctx.lineTo(padLeft + plotW, my);
    ctx.stroke();

    ctx.fillStyle = mCol;
    ctx.beginPath();
    ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#070707';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = '600 10px ui-monospace, monospace';
    ctx.fillStyle = mCol;
    const alignRight = mx > padLeft + plotW * 0.65;
    ctx.textAlign = alignRight ? 'right' : 'left';
    ctx.fillText(plot.marker.label, mx + (alignRight ? -8 : 8), Math.max(padTop + 12, my - 6));
  }
  ctx.restore();

  // Legend (second header row, left-aligned under the title)
  let legX = 12;
  ctx.font = '10px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = 'left';
  plot.series.forEach((s, si) => {
    const label = fitText(ctx, s.label, Math.max(40, width - legX - 30));
    const textW = ctx.measureText(label).width;
    if (legX + textW + 18 > width - 8) return;
    ctx.strokeStyle = seriesColor(si);
    ctx.lineWidth = 2;
    ctx.setLineDash(s.dashed ? [4, 3] : []);
    ctx.beginPath();
    ctx.moveTo(legX, 33);
    ctx.lineTo(legX + 12, 33);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#AFAFAF';
    ctx.fillText(label, legX + 17, 36);
    legX += textW + 32;
  });

  ctx.restore();
}
