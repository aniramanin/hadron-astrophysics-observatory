import { PlotConfig } from '../types.ts';
import { formatScientific } from '../engine/constants.ts';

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
  ctx.fillStyle = '#040807';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);

  const padLeft = 58;
  const padRight = 16;
  const padTop = 32;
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
  ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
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
  ctx.font = '600 11px "Google Sans", system-ui, sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'left';
  ctx.fillText(plot.title, padLeft, 18);

  ctx.font = '10px "Google Sans", system-ui, sans-serif';
  ctx.fillStyle = '#94a3b8';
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

  for (const s of plot.series) {
    if (s.points.length === 0) continue;
    ctx.strokeStyle = s.color;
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
  }
  ctx.setLineDash([]);

  // Active Marker Callout
  if (plot.marker && Number.isFinite(plot.marker.x) && Number.isFinite(plot.marker.y)) {
    const mx = toScreenX(plot.marker.x);
    const my = toScreenY(plot.marker.y);
    const mCol = plot.marker.color ?? '#11C4A0';

    ctx.strokeStyle = 'rgba(17, 196, 160, 0.35)';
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
    ctx.strokeStyle = '#040807';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = '600 10px ui-monospace, monospace';
    ctx.fillStyle = mCol;
    const alignRight = mx > padLeft + plotW * 0.65;
    ctx.textAlign = alignRight ? 'right' : 'left';
    ctx.fillText(plot.marker.label, mx + (alignRight ? -8 : 8), Math.max(padTop + 12, my - 6));
  }
  ctx.restore();

  // Legend
  let legX = width - padRight - 4;
  ctx.font = '10px "Google Sans", system-ui, sans-serif';
  ctx.textAlign = 'right';
  for (let i = plot.series.length - 1; i >= 0; i--) {
    const s = plot.series[i];
    const textW = ctx.measureText(s.label).width;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(s.label, legX, 18);
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(legX - textW - 14, 15);
    ctx.lineTo(legX - textW - 4, 15);
    ctx.stroke();
    legX -= textW + 24;
  }

  ctx.restore();
}
