import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { publicAsset, skyTileUrl } from '../../data/runtime.ts';
import {
  BRIGHT_STARS,
  CONSTELLATION_LINES,
  getBackgroundStarsInRegion,
} from '../astronomy/catalog.ts';
import {
  angularSeparationDeg,
  bvToRgb,
  clampDec,
  eqToHor,
  formatDec,
  formatRA,
  normalizeHours,
  projectEquatorial,
  unprojectEquatorial,
} from '../astronomy/coordinates.ts';
import {
  CelestialObject,
  ObservatorySite,
  OpticalFilterId,
  OpticalPreset,
} from '../astronomy/types.ts';

export interface TelescopeViewportHandle {
  captureFrame: () => string | null;
}

interface TelescopeViewportProps {
  centerRaHours: number;
  centerDecDeg: number;
  onPanMount: (newRaHours: number, newDecDeg: number) => void;
  zoomFactor: number;
  onZoomChange: (nextZoom: number) => void;
  preset: OpticalPreset;
  filter: OpticalFilterId;
  site: ObservatorySite;
  lstHours: number;
  simTimeMs: number;
  sunAltDeg: number;
  ignoreDaylight: boolean;
  focusMm: number;
  exposureSec: number;
  stackFrames: number;
  seeingArcsec: number;
  showGrid: boolean;
  showConstellations: boolean;
  showReticle: boolean;
  showBahtinov: boolean;
  showLabels: boolean;
  catalogObjects: CelestialObject[];
  selectedObject: CelestialObject | null;
  onSelectObject: (obj: CelestialObject | null) => void;
  isSlewing: boolean;
}

const PLANET_IMAGE_PATHS: Record<string, string> = {
  moon: publicAsset('assets/planets/moon.jpg'),
  saturn: publicAsset('assets/planets/saturn.jpg'),
  jupiter: publicAsset('assets/planets/jupiter.jpg'),
  mars: publicAsset('assets/planets/mars.jpg'),
  venus: publicAsset('assets/planets/venus.jpg'),
};

interface LoadedSkyTile {
  img: HTMLImageElement;
  raHours: number;
  decDeg: number;
  fovDeg: number;
  hips: string;
  loadedAt: number;
}

function getHipsForState(filter: OpticalFilterId, fovDeg: number): string {
  if (filter === 'ir_850') return 'CDS/P/2MASS/color';
  if (filter === 'h_alpha') return 'CDS/P/DSS2/red';
  if (fovDeg > 5.0) return 'CDS/P/Mellinger/color';
  return 'CDS/P/DSS2/color';
}

function getSurveyLabel(hips: string): string {
  switch (hips) {
    case 'CDS/P/2MASS/color':
      return '2MASS Infravermelho';
    case 'CDS/P/DSS2/red':
      return 'DSS2 H-Alpha / Red';
    case 'CDS/P/Mellinger/color':
      return 'Mellinger All-Sky';
    default:
      return 'DSS2 Color Real';
  }
}

function applyFilterColor(
  r: number,
  g: number,
  b: number,
  filter: OpticalFilterId
): [number, number, number] {
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  switch (filter) {
    case 'h_alpha': {
      const v = Math.min(255, Math.round(r * 0.85 + lum * 0.25));
      return [v, Math.round(g * 0.14), Math.round(b * 0.14)];
    }
    case 'oiii': {
      const v = Math.min(255, Math.round((g * 0.65 + b * 0.45) * 0.95));
      return [
        Math.round(r * 0.12),
        Math.min(255, Math.round(v * 1.02)),
        Math.min(255, Math.round(v * 0.95)),
      ];
    }
    case 'ir_850': {
      const v = Math.min(255, Math.round(r * 0.55 + g * 0.3 + b * 0.15));
      return [v, Math.round(v * 0.94), Math.round(v * 0.92)];
    }
    case 'night_vision': {
      return [
        Math.min(255, Math.round(lum * 1.05)),
        Math.round(lum * 0.14),
        Math.round(lum * 0.08),
      ];
    }
    default:
      return [r, g, b];
  }
}

export const TelescopeViewport = React.forwardRef<
  TelescopeViewportHandle,
  TelescopeViewportProps
>(function TelescopeViewport(
  {
    centerRaHours,
    centerDecDeg,
    onPanMount,
    zoomFactor,
    onZoomChange,
    preset,
    filter,
    site,
    lstHours,
    simTimeMs,
    sunAltDeg,
    ignoreDaylight,
    focusMm,
    exposureSec,
    stackFrames,
    seeingArcsec,
    showGrid,
    showConstellations,
    showReticle,
    showBahtinov,
    showLabels,
    catalogObjects,
    selectedObject,
    onSelectObject,
    isSlewing,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 900, height: 640 });
  const [hoverSky, setHoverSky] = useState<{
    raHours: number;
    decDeg: number;
    altDeg: number;
    azDeg: number;
  } | null>(null);

  const [skyLoading, setSkyLoading] = useState<boolean>(false);
  const [activeSurveyName, setActiveSurveyName] = useState<string>('DSS2 Color Real');
  const [surveyOffline, setSurveyOffline] = useState<boolean>(false);

  const skyTileRef = useRef<LoadedSkyTile | null>(null);
  const prevTileRef = useRef<LoadedSkyTile | null>(null);
  const planetImgsRef = useRef<Record<string, HTMLImageElement>>({});

  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startRa: number;
    startDec: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startRa: 0,
    startDec: 0,
    moved: false,
  });

  const hitTargetsRef = useRef<
    Array<{ obj: CelestialObject; x: number; y: number; radius: number }>
  >([]);

  useImperativeHandle(ref, () => ({
    captureFrame: () => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const out = document.createElement('canvas');
      out.width = canvas.width;
      out.height = canvas.height;
      const octx = out.getContext('2d');
      if (!octx) return canvas.toDataURL('image/png');
      octx.drawImage(canvas, 0, 0);
      const scale = canvas.width / Math.max(1, size.width);
      octx.save();
      octx.scale(scale, scale);
      octx.font = '600 11px "IBM Plex Sans", sans-serif';
      octx.fillStyle = 'rgba(226, 232, 240, 0.72)';
      octx.textAlign = 'right';
      octx.fillText('hadron · ASTROPHYSICS OBSERVATORY', size.width - 16, size.height - 16);
      octx.restore();
      return out.toDataURL('image/png');
    },
  }));

  useEffect(() => {
    for (const [key, src] of Object.entries(PLANET_IMAGE_PATHS)) {
      const img = new Image();
      img.src = src;
      img.onload = () => {
        planetImgsRef.current[key] = img;
      };
    }
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(320, Math.floor(entry.contentRect.width));
        const h = Math.max(320, Math.floor(entry.contentRect.height));
        setSize({ width: w, height: h });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const effectiveFovDeg = Math.max(0.06, Math.min(18, preset.fovDeg / zoomFactor));
  const targetHips = getHipsForState(filter, effectiveFovDeg);

  useEffect(() => {
    if (isSlewing) return;

    const currentTile = skyTileRef.current;
    if (currentTile && currentTile.hips === targetHips) {
      const sep = angularSeparationDeg(
        centerRaHours,
        centerDecDeg,
        currentTile.raHours,
        currentTile.decDeg
      );
      const fovRatio = effectiveFovDeg / currentTile.fovDeg;
      if (sep < currentTile.fovDeg * 0.14 && fovRatio > 0.55 && fovRatio < 0.88) {
        return;
      }
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSkyLoading(true);
      const requestFov = Math.min(32, Math.max(0.16, effectiveFovDeg * 1.42));
      const raDeg = centerRaHours * 15;
      const url = skyTileUrl(targetHips, raDeg, centerDecDeg, requestFov, 768);

      try {
        const resp = await fetch(url, { signal: controller.signal });
        if (!resp.ok) {
          setSurveyOffline(true);
          setSkyLoading(false);
          return;
        }
        const blob = await resp.blob();
        const objectUrl = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(objectUrl);
          if (controller.signal.aborted) return;
          if (skyTileRef.current) {
            prevTileRef.current = skyTileRef.current;
          }
          skyTileRef.current = {
            img,
            raHours: centerRaHours,
            decDeg: centerDecDeg,
            fovDeg: requestFov,
            hips: targetHips,
            loadedAt: performance.now(),
          };
          setSurveyOffline(false);
          setActiveSurveyName(getSurveyLabel(targetHips));
          setSkyLoading(false);
        };
        img.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          setSurveyOffline(true);
          setSkyLoading(false);
        };
        img.src = objectUrl;
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSurveyOffline(true);
          setSkyLoading(false);
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [centerRaHours, centerDecDeg, effectiveFovDeg, targetHips, isSlewing]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;

    const renderFrame = (timeNow: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = size.width;
      const h = size.height;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const minDim = Math.min(w, h);
      const pxPerDeg = (minDim * 0.86) / effectiveFovDeg;
      const cx = w / 2;
      const cy = h / 2;

      const projectToScreen = (raH: number, decD: number) => {
        const p = projectEquatorial(raH, decD, centerRaHours, centerDecDeg);
        if (!p) return null;
        return {
          x: cx + p.xDeg * pxPerDeg,
          y: cy - p.yDeg * pxPerDeg,
          angDistDeg: p.angDistDeg,
        };
      };

      ctx.fillStyle = '#060606';
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      const eyepieceRadius = minDim * 0.45;
      const sensorW = Math.min(w * 0.88, h * 0.84 * 1.5);
      const sensorH = sensorW / 1.5;

      if (preset.sensorShape === 'eyepiece') {
        ctx.beginPath();
        ctx.arc(cx, cy, eyepieceRadius, 0, Math.PI * 2);
        ctx.clip();
      } else {
        ctx.beginPath();
        ctx.rect(cx - sensorW / 2, cy - sensorH / 2, sensorW, sensorH);
        ctx.clip();
      }

      const exposureGain = Math.log2(1 + exposureSec * 0.65) * (1 + (stackFrames - 1) * 0.08);
      const bortleNorm = (site.bortle - 1) / 8;
      const daylightFactor = ignoreDaylight
        ? 0
        : sunAltDeg > 0
          ? 0.85
          : sunAltDeg > -12
            ? ((sunAltDeg + 12) / 12) * 0.45
            : 0;

      const defocusPx = Math.abs(focusMm) * (effectiveFovDeg < 1.5 ? 2.6 : 1.7);
      const seeingBlur = seeingArcsec * 0.25;

      ctx.fillStyle = '#070707';
      ctx.fillRect(0, 0, w, h);

      const drawSkyTile = (tile: LoadedSkyTile, alphaOverride?: number) => {
        const pCenter = projectEquatorial(
          tile.raHours,
          tile.decDeg,
          centerRaHours,
          centerDecDeg
        );
        if (!pCenter || pCenter.angDistDeg > tile.fovDeg * 1.5) return false;

        const northDec = clampDec(tile.decDeg + 0.05);
        const pNorth = projectEquatorial(tile.raHours, northDec, centerRaHours, centerDecDeg);
        let rotRad = 0;
        if (pNorth) {
          const dx = pNorth.xDeg - pCenter.xDeg;
          const dy = pNorth.yDeg - pCenter.yDeg;
          rotRad = Math.atan2(dx, dy);
        }

        const tileScreenX = cx + pCenter.xDeg * pxPerDeg;
        const tileScreenY = cy - pCenter.yDeg * pxPerDeg;
        const tilePx = tile.fovDeg * pxPerDeg;

        ctx.save();
        ctx.translate(tileScreenX, tileScreenY);
        if (Math.abs(rotRad) > 0.001) {
          ctx.rotate(rotRad);
        }

        const brightnessPct = Math.round(
          Math.min(150, 72 + exposureGain * 10 - bortleNorm * 10)
        );
        const contrastPct = Math.round(Math.min(140, 100 + exposureGain * 4));
        const blurPx = defocusPx > 0.25 ? defocusPx * 0.8 : 0;

        let filterStr = `brightness(${brightnessPct}%) contrast(${contrastPct}%)`;
        if (blurPx > 0.25) {
          filterStr += ` blur(${Math.min(14, blurPx).toFixed(1)}px)`;
        }
        if (filter === 'night_vision' || filter === 'h_alpha') {
          filterStr += ' grayscale(100%)';
        } else if (filter === 'oiii') {
          filterStr += ' grayscale(70%)';
        }
        ctx.filter = filterStr;
        if (alphaOverride !== undefined) {
          ctx.globalAlpha = alphaOverride;
        }

        ctx.drawImage(tile.img, -tilePx / 2, -tilePx / 2, tilePx, tilePx);
        ctx.restore();
        return true;
      };

      let hasFreshRealTile = false;
      const tile = skyTileRef.current;
      if (tile) {
        const ageMs = timeNow - tile.loadedAt;
        const fade = Math.min(1, ageMs / 220);
        if (fade < 1 && prevTileRef.current) {
          drawSkyTile(prevTileRef.current, 1);
        }
        const sep = angularSeparationDeg(centerRaHours, centerDecDeg, tile.raHours, tile.decDeg);
        const drew = drawSkyTile(tile, fade);
        if (drew && sep < tile.fovDeg * 0.52 && effectiveFovDeg <= tile.fovDeg * 1.1) {
          hasFreshRealTile = true;
        }
      }

      if (filter === 'h_alpha') {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = 'rgb(255, 68, 76)';
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      } else if (filter === 'oiii') {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = 'rgb(64, 232, 218)';
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      } else if (filter === 'night_vision') {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = 'rgb(255, 52, 42)';
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      if (bortleNorm > 0.25 || daylightFactor > 0.02) {
        const veilAlpha = Math.min(0.75, bortleNorm * 0.12 + daylightFactor * 0.65);
        const rVeil = daylightFactor > 0.1 ? 52 : 18;
        const gVeil = daylightFactor > 0.1 ? 98 : 24;
        const bVeil = daylightFactor > 0.1 ? 175 : 38;
        ctx.fillStyle = `rgba(${rVeil}, ${gVeil}, ${bVeil}, ${veilAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      }

      const limitingMag =
        6.5 +
        2.1 * Math.log10(preset.apertureMm / 50) +
        exposureGain * 0.9 -
        bortleNorm * 1.4 -
        daylightFactor * 7.5;

      const hitTargets: Array<{ obj: CelestialObject; x: number; y: number; radius: number }> = [];

      for (const obj of catalogObjects) {
        if (obj.category === 'star' || obj.category === 'planet' || obj.category === 'moon') {
          continue;
        }
        const pt = projectToScreen(obj.raHours, obj.decDeg);
        if (!pt || pt.angDistDeg > effectiveFovDeg * 1.5) continue;
        const radiusPx = Math.max(12, ((obj.sizeArcmin / 60) * 0.5) * pxPerDeg);
        hitTargets.push({ obj, x: pt.x, y: pt.y, radius: Math.max(18, radiusPx * 0.75) });

        if (!hasFreshRealTile) {
          ctx.save();
          ctx.translate(pt.x, pt.y);
          const [hr, hg, hb] = applyFilterColor(220, 110, 155, filter);
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, radiusPx);
          g.addColorStop(0, `rgba(${hr}, ${hg}, ${hb}, 0.35)`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, radiusPx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      if (!hasFreshRealTile) {
        const bgStars = getBackgroundStarsInRegion(
          centerRaHours,
          centerDecDeg,
          effectiveFovDeg * 0.82,
          limitingMag
        );
        for (let i = 0; i < bgStars.length; i++) {
          const s = bgStars[i];
          const pt = projectToScreen(s.raHours, s.decDeg);
          if (!pt || pt.x < -10 || pt.x > w + 10 || pt.y < -10 || pt.y > h + 10) continue;
          const magFlux = Math.max(0.15, (limitingMag - s.mag) / 8.5);
          const rad = Math.max(0.7, 0.65 + Math.pow(magFlux, 1.35) * 3.0 + defocusPx * 0.5);
          const [rawR, rawG, rawB] = bvToRgb(s.bv);
          const [r, g, b] = applyFilterColor(rawR, rawG, rawB, filter);
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${Math.min(0.95, magFlux * 1.1).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (showGrid) {
        const [gr, gg, gb] = applyFilterColor(56, 189, 248, filter);
        ctx.strokeStyle = `rgba(${gr}, ${gg}, ${gb}, 0.18)`;
        ctx.lineWidth = 1;
        ctx.font = '10px "IBM Plex Mono", monospace';
        ctx.fillStyle = `rgba(${gr}, ${gg}, ${gb}, 0.58)`;

        const decStep =
          effectiveFovDeg > 5
            ? 10
            : effectiveFovDeg > 1.8
              ? 2
              : effectiveFovDeg > 0.7
                ? 1
                : effectiveFovDeg > 0.25
                  ? 0.25
                  : 0.1;
        const raStepHours =
          effectiveFovDeg > 5
            ? 1
            : effectiveFovDeg > 1.8
              ? 0.25
              : effectiveFovDeg > 0.7
                ? 1 / 12
                : 1 / 60;

        const minDecGrid = Math.max(
          -85,
          Math.floor((centerDecDeg - effectiveFovDeg * 1.2) / decStep) * decStep
        );
        const maxDecGrid = Math.min(
          85,
          Math.ceil((centerDecDeg + effectiveFovDeg * 1.2) / decStep) * decStep
        );

        const cosDec = Math.max(0.2, Math.cos((centerDecDeg * Math.PI) / 180));
        const raSpan = (effectiveFovDeg * 1.3) / (15 * cosDec);
        const startRaStep = Math.floor((centerRaHours - raSpan) / raStepHours);
        const endRaStep = Math.ceil((centerRaHours + raSpan) / raStepHours);

        for (let d = minDecGrid; d <= maxDecGrid + 1e-6; d += decStep) {
          ctx.beginPath();
          let started = false;
          for (let i = 0; i <= 28; i++) {
            const r = centerRaHours - raSpan + (2 * raSpan * i) / 28;
            const pt = projectToScreen(normalizeHours(r), d);
            if (!pt) continue;
            if (!started) {
              ctx.moveTo(pt.x, pt.y);
              started = true;
            } else {
              ctx.lineTo(pt.x, pt.y);
            }
          }
          ctx.stroke();
          const lblPt = projectToScreen(centerRaHours, d);
          if (lblPt && lblPt.y > 20 && lblPt.y < h - 20) {
            ctx.fillText(
              `${d >= 0 ? '+' : ''}${d.toFixed(decStep < 1 ? 2 : 0)}°`,
              cx + 8,
              lblPt.y - 4
            );
          }
        }

        for (let k = startRaStep; k <= endRaStep; k++) {
          const r = normalizeHours(k * raStepHours);
          ctx.beginPath();
          let started = false;
          for (let i = 0; i <= 24; i++) {
            const d = minDecGrid + ((maxDecGrid - minDecGrid) * i) / 24;
            const pt = projectToScreen(r, d);
            if (!pt) continue;
            if (!started) {
              ctx.moveTo(pt.x, pt.y);
              started = true;
            } else {
              ctx.lineTo(pt.x, pt.y);
            }
          }
          ctx.stroke();
        }
      }

      if (showConstellations) {
        const [cr, cg, cb] = applyFilterColor(94, 234, 212, filter);
        ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, 0.26)`;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        for (const c of CONSTELLATION_LINES) {
          for (const [ra1, dec1, ra2, dec2] of c.segments) {
            const p1 = projectToScreen(ra1, dec1);
            const p2 = projectToScreen(ra2, dec2);
            if (!p1 || !p2) continue;
            if (p1.angDistDeg > effectiveFovDeg * 3.5 && p2.angDistDeg > effectiveFovDeg * 3.5)
              continue;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
          }
          if (showLabels) {
            const lp = projectToScreen(c.labelRa, c.labelDec);
            if (lp && lp.x > 0 && lp.x < w && lp.y > 0 && lp.y < h) {
              ctx.font = '500 11px "IBM Plex Sans", sans-serif';
              ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, 0.56)`;
              ctx.fillText(c.namePt, lp.x, lp.y);
            }
          }
        }
        ctx.setLineDash([]);
      }

      for (let i = 0; i < BRIGHT_STARS.length; i++) {
        const s = BRIGHT_STARS[i];
        if (s.mag > limitingMag) continue;
        const pt = projectToScreen(s.raHours, s.decDeg);
        if (!pt || pt.angDistDeg > effectiveFovDeg * 1.15) continue;

        const [rawR, rawG, rawB] = bvToRgb(s.bv);
        const [r, g, b] = applyFilterColor(rawR, rawG, rawB, filter);
        const twinkle =
          1 + Math.sin(timeNow * 0.008 + i * 2.91) * Math.min(0.18, seeingArcsec * 0.04);
        const coreRadius = Math.max(1.5, (3.2 - s.mag * 0.55 + seeingBlur * 0.25) * twinkle);

        if (preset.hasSpiderVanes && s.mag < 2.5 && defocusPx < 1.2) {
          const spikeLen = coreRadius * (4.2 + (2.5 - s.mag) * 2.4);
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.45)`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(pt.x - spikeLen, pt.y);
          ctx.lineTo(pt.x + spikeLen, pt.y);
          ctx.moveTo(pt.x, pt.y - spikeLen);
          ctx.lineTo(pt.x, pt.y + spikeLen);
          ctx.stroke();
        }

        if (showBahtinov && s.mag < 3.0) {
          const bLen = Math.max(24, coreRadius * 9);
          const shift = focusMm * 2.8;
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.8)`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(pt.x - bLen, pt.y + shift);
          ctx.lineTo(pt.x + bLen, pt.y + shift);
          ctx.stroke();
          const dx = bLen * Math.cos(0.35);
          const dy = bLen * Math.sin(0.35);
          ctx.beginPath();
          ctx.moveTo(pt.x - dx, pt.y - dy);
          ctx.lineTo(pt.x + dx, pt.y + dy);
          ctx.moveTo(pt.x - dx, pt.y + dy);
          ctx.lineTo(pt.x + dx, pt.y - dy);
          ctx.stroke();
        }

        if (showLabels && s.name && s.mag < 2.2) {
          ctx.font = '500 11px "IBM Plex Sans", sans-serif';
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.85)`;
          ctx.fillText(s.name, pt.x + 8, pt.y + 4);
        }

        const matchedCat = catalogObjects.find(
          (o) =>
            o.category === 'star' &&
            angularSeparationDeg(o.raHours, o.decDeg, s.raHours, s.decDeg) < 0.05
        );
        if (matchedCat) {
          hitTargets.push({ obj: matchedCat, x: pt.x, y: pt.y, radius: 15 });
        }
      }

      for (const obj of catalogObjects) {
        if (obj.category !== 'planet' && obj.category !== 'moon') continue;
        const pt = projectToScreen(obj.raHours, obj.decDeg);
        if (!pt || pt.angDistDeg > effectiveFovDeg * 1.3) continue;

        const trueRadiusPx = ((obj.sizeArcmin / 60) * 0.5) * pxPerDeg;
        const bodyRadiusPx = Math.max(
          obj.category === 'moon' ? 8 : 4.5,
          trueRadiusPx
        );
        hitTargets.push({
          obj,
          x: pt.x,
          y: pt.y,
          radius: Math.max(16, bodyRadiusPx + 8),
        });

        const photoImg = planetImgsRef.current[obj.id];

        ctx.save();
        ctx.translate(pt.x, pt.y);
        if (defocusPx > 0.8) {
          ctx.filter = `blur(${Math.min(12, defocusPx * 0.75).toFixed(1)}px)`;
        }

        if (photoImg && photoImg.complete && photoImg.naturalWidth > 0) {
          const drawScale = obj.id === 'saturn' ? bodyRadiusPx * 4.9 : bodyRadiusPx * 2.22;

          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          if (filter === 'night_vision' || filter === 'h_alpha') {
            ctx.filter = `${ctx.filter !== 'none' ? ctx.filter + ' ' : ''}grayscale(100%) sepia(100%) hue-rotate(-50deg) saturate(300%)`;
          } else if (filter === 'oiii') {
            ctx.filter = `${ctx.filter !== 'none' ? ctx.filter + ' ' : ''}grayscale(80%) sepia(100%) hue-rotate(135deg) saturate(180%)`;
          }
          ctx.drawImage(photoImg, -drawScale / 2, -drawScale / 2, drawScale, drawScale);
          ctx.restore();

          if (obj.category === 'moon') {
            const illum = (obj.phasePercent ?? 68) / 100;
            if (illum < 0.98) {
              ctx.save();
              ctx.beginPath();
              ctx.arc(0, 0, bodyRadiusPx * 1.01, 0, Math.PI * 2);
              ctx.clip();
              ctx.fillStyle = 'rgba(4, 6, 10, 0.90)';
              ctx.beginPath();
              ctx.arc(0, 0, bodyRadiusPx * 1.02, Math.PI * 0.5, Math.PI * 1.5, false);
              const termX = (illum * 2 - 1) * bodyRadiusPx;
              ctx.ellipse(
                0,
                0,
                Math.abs(termX),
                bodyRadiusPx * 1.02,
                0,
                Math.PI * 1.5,
                Math.PI * 0.5,
                illum > 0.5
              );
              ctx.fill();
              ctx.restore();
            }
          }
        } else {
          const hex = obj.planetColor || '#fde68a';
          const pr = parseInt(hex.slice(1, 3), 16);
          const pg = parseInt(hex.slice(3, 5), 16);
          const pb = parseInt(hex.slice(5, 7), 16);
          const [fr, fg, fb] = applyFilterColor(pr, pg, pb, filter);
          const pGrad = ctx.createRadialGradient(
            -bodyRadiusPx * 0.25,
            -bodyRadiusPx * 0.25,
            0,
            0,
            0,
            bodyRadiusPx
          );
          pGrad.addColorStop(0, `rgb(${fr}, ${fg}, ${fb})`);
          pGrad.addColorStop(1, `rgb(${Math.round(fr * 0.65)}, ${Math.round(fg * 0.65)}, ${Math.round(fb * 0.65)})`);
          ctx.fillStyle = pGrad;
          ctx.beginPath();
          ctx.arc(0, 0, bodyRadiusPx, 0, Math.PI * 2);
          ctx.fill();
        }

        if (obj.id === 'jupiter') {
          const days = simTimeMs / 86400000;
          const moons = [
            { period: 1.769, dist: 5.9, phase: 0.4 },
            { period: 3.551, dist: 9.4, phase: 1.9 },
            { period: 7.155, dist: 15.0, phase: 3.8 },
            { period: 16.689, dist: 26.3, phase: 5.1 },
          ];
          const [mr, mg, mb] = applyFilterColor(245, 240, 225, filter);
          for (const m of moons) {
            const ang = (days / m.period) * Math.PI * 2 + m.phase;
            const offsetPx = Math.sin(ang) * bodyRadiusPx * (m.dist * 0.36);
            if (Math.abs(offsetPx) > bodyRadiusPx * 1.15) {
              const mx = offsetPx * 0.95;
              const my = -offsetPx * 0.3;
              ctx.fillStyle = `rgba(${mr}, ${mg}, ${mb}, 0.92)`;
              ctx.beginPath();
              ctx.arc(mx, my, Math.max(1.2, bodyRadiusPx * 0.09), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        ctx.restore();

        if (showLabels) {
          const [lr, lg, lb] = applyFilterColor(251, 191, 36, filter);
          ctx.font = '500 11px "IBM Plex Sans", sans-serif';
          ctx.fillStyle = `rgba(${lr}, ${lg}, ${lb}, 0.92)`;
          ctx.fillText(obj.name, pt.x + bodyRadiusPx + 8, pt.y + 4);
        }
      }

      {
        const centerHor = eqToHor(centerRaHours, centerDecDeg, site.lat, lstHours);
        if (centerHor.altDeg < effectiveFovDeg * 1.1) {
          const horizonPts: Array<{ x: number; y: number }> = [];
          for (let az = 0; az <= 360; az += 5) {
            const latRad = (site.lat * Math.PI) / 180;
            const azRad = (az * Math.PI) / 180;
            const sinDec = Math.cos(latRad) * Math.cos(azRad);
            const decD = (Math.asin(Math.max(-1, Math.min(1, sinDec))) * 180) / Math.PI;
            const cosDec = Math.cos((decD * Math.PI) / 180);
            let haRad = 0;
            if (Math.abs(cosDec) > 1e-5) {
              const cosHa =
                (-Math.sin(decD * (Math.PI / 180)) * Math.sin(latRad)) /
                (cosDec * Math.cos(latRad));
              const sinHa = -Math.sin(azRad) / cosDec;
              haRad = Math.atan2(sinHa, Math.max(-1, Math.min(1, cosHa)));
            }
            const raH = normalizeHours(lstHours - (haRad * 180) / Math.PI / 15);
            const p = projectToScreen(raH, decD);
            if (p) horizonPts.push({ x: p.x, y: p.y });
          }

          ctx.strokeStyle = 'rgba(17, 196, 160, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([6, 4]);
          if (horizonPts.length > 1) {
            ctx.beginPath();
            for (let i = 0; i < horizonPts.length; i++) {
              const p = horizonPts[i];
              if (i === 0) ctx.moveTo(p.x, p.y);
              else {
                const prev = horizonPts[i - 1];
                if (Math.hypot(p.x - prev.x, p.y - prev.y) < minDim * 0.6) {
                  ctx.lineTo(p.x, p.y);
                } else {
                  ctx.moveTo(p.x, p.y);
                }
              }
            }
            ctx.stroke();
          }
          ctx.setLineDash([]);

          if (centerHor.altDeg < -0.2) {
            ctx.fillStyle = 'rgba(15, 10, 6, 0.58)';
            ctx.fillRect(0, 0, w, h);
          }
        }
      }

      if (selectedObject) {
        const pt = projectToScreen(selectedObject.raHours, selectedObject.decDeg);
        if (pt) {
          const [tr, tg, tb] = applyFilterColor(245, 158, 11, filter);
          const boxR = Math.max(16, ((selectedObject.sizeArcmin / 60) * 0.5) * pxPerDeg + 6);
          ctx.strokeStyle = `rgba(${tr}, ${tg}, ${tb}, 0.9)`;
          ctx.lineWidth = 1.25;
          const arm = 7;
          ctx.beginPath();
          ctx.moveTo(pt.x - boxR, pt.y - boxR + arm);
          ctx.lineTo(pt.x - boxR, pt.y - boxR);
          ctx.lineTo(pt.x - boxR + arm, pt.y - boxR);
          ctx.moveTo(pt.x + boxR - arm, pt.y - boxR);
          ctx.lineTo(pt.x + boxR, pt.y - boxR);
          ctx.lineTo(pt.x + boxR, pt.y - boxR + arm);
          ctx.moveTo(pt.x + boxR, pt.y + boxR - arm);
          ctx.lineTo(pt.x + boxR, pt.y + boxR);
          ctx.lineTo(pt.x + boxR - arm, pt.y + boxR);
          ctx.moveTo(pt.x - boxR + arm, pt.y + boxR);
          ctx.lineTo(pt.x - boxR, pt.y + boxR);
          ctx.lineTo(pt.x - boxR, pt.y + boxR - arm);
          ctx.stroke();
        }
      }

      if (showReticle) {
        const [rr, rg, rb] = applyFilterColor(6, 182, 212, filter);
        ctx.strokeStyle = `rgba(${rr}, ${rg}, ${rb}, 0.48)`;
        ctx.lineWidth = 1;
        const gap = 14;
        const span = 38;
        ctx.beginPath();
        ctx.moveTo(cx - span, cy);
        ctx.lineTo(cx - gap, cy);
        ctx.moveTo(cx + gap, cy);
        ctx.lineTo(cx + span, cy);
        ctx.moveTo(cx, cy - span);
        ctx.lineTo(cx, cy - gap);
        ctx.moveTo(cx, cy + gap);
        ctx.lineTo(cx, cy + span);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, gap, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();

      if (preset.sensorShape === 'eyepiece') {
        const rimGrad = ctx.createRadialGradient(
          cx,
          cy,
          eyepieceRadius * 0.94,
          cx,
          cy,
          eyepieceRadius * 1.03
        );
        rimGrad.addColorStop(0, 'rgba(0,0,0,0)');
        rimGrad.addColorStop(0.75, 'rgba(6, 9, 14, 0.85)');
        rimGrad.addColorStop(1, 'rgba(4, 6, 10, 1)');
        ctx.fillStyle = rimGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, eyepieceRadius * 1.04, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#222222';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, eyepieceRadius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#64748B';
        ctx.textAlign = 'center';
        ctx.fillText('N', cx, cy - eyepieceRadius - 8);
        ctx.fillText('S', cx, cy + eyepieceRadius + 16);
        ctx.textAlign = 'right';
        ctx.fillText('L', cx - eyepieceRadius - 10, cy + 4);
        ctx.textAlign = 'left';
        ctx.fillText('O', cx + eyepieceRadius + 10, cy + 4);
        ctx.textAlign = 'left';
      } else {
        ctx.strokeStyle = '#353535';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cx - sensorW / 2, cy - sensorH / 2, sensorW, sensorH);

        ctx.font = '500 10px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#64748B';
        ctx.fillText(
          `SENSOR CMOS 36×24MM · ${effectiveFovDeg.toFixed(2)}° × ${(effectiveFovDeg / 1.5).toFixed(2)}°`,
          cx - sensorW / 2,
          cy - sensorH / 2 - 8
        );
      }

      ctx.restore();
      hitTargetsRef.current = hitTargets;
      animId = requestAnimationFrame(renderFrame);
    };

    animId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(animId);
  }, [
    size,
    centerRaHours,
    centerDecDeg,
    effectiveFovDeg,
    preset,
    filter,
    site,
    lstHours,
    simTimeMs,
    sunAltDeg,
    ignoreDaylight,
    focusMm,
    exposureSec,
    stackFrames,
    seeingArcsec,
    showGrid,
    showConstellations,
    showReticle,
    showBahtinov,
    showLabels,
    catalogObjects,
    selectedObject,
  ]);

  const screenToSky = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const minDim = Math.min(size.width, size.height);
    const pxPerDeg = (minDim * 0.86) / effectiveFovDeg;
    const xDeg = (x - size.width / 2) / pxPerDeg;
    const yDeg = (size.height / 2 - y) / pxPerDeg;
    return unprojectEquatorial(xDeg, yDeg, centerRaHours, centerDecDeg);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startRa: centerRaHours,
      startDec: centerDecDeg,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const sky = screenToSky(e.clientX, e.clientY);
    if (sky) {
      const hor = eqToHor(sky.raHours, sky.decDeg, site.lat, lstHours);
      setHoverSky({
        raHours: sky.raHours,
        decDeg: sky.decDeg,
        altDeg: hor.altDeg,
        azDeg: hor.azDeg,
      });
    }

    const drag = dragStateRef.current;
    if (!drag.active) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 4) {
      drag.moved = true;
    }

    const minDim = Math.min(size.width, size.height);
    const pxPerDeg = (minDim * 0.86) / effectiveFovDeg;
    const cosDec = Math.max(0.2, Math.cos((drag.startDec * Math.PI) / 180));
    const dRaHours = (dx / pxPerDeg / cosDec) / 15;
    const dDecDeg = dy / pxPerDeg;

    onPanMount(
      normalizeHours(drag.startRa + dRaHours),
      clampDec(drag.startDec + dDecDeg)
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    drag.active = false;
    if (!drag.moved) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      let closest: CelestialObject | null = null;
      let bestDist = Infinity;
      for (const t of hitTargetsRef.current) {
        const d = Math.hypot(t.x - x, t.y - y);
        if (d <= t.radius && d < bestDist) {
          bestDist = d;
          closest = t.obj;
        }
      }
      if (closest) {
        onSelectObject(closest);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    onZoomChange(Math.max(0.4, Math.min(8.0, Number((zoomFactor * factor).toFixed(2)))));
  };

  const centerHor = eqToHor(centerRaHours, centerDecDeg, site.lat, lstHours);
  const fwhmArcsec = Number((seeingArcsec + Math.abs(focusMm) * 1.45).toFixed(2));

  return (
    <div
      ref={containerRef}
      className="relative flex-1 h-full min-h-[380px] bg-[#060606] overflow-hidden select-none"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          dragStateRef.current.active = false;
          setHoverSky(null);
        }}
        onWheel={handleWheel}
        className="w-full h-full block cursor-crosshair touch-none"
      />

      <div className="pointer-events-none absolute top-3 left-3 flex flex-col gap-1 text-xs font-mono">
        <div className="bg-[#0A0A0A]/85 border border-slate-800 px-2.5 py-1.5 text-slate-300">
          <span>{preset.name}</span>
          <span className="text-slate-600 mx-1.5">·</span>
          <span className="text-cyan-400">FOV {effectiveFovDeg.toFixed(2)}°</span>
          <span className="text-slate-600 mx-1.5">·</span>
          <span>FWHM {fwhmArcsec.toFixed(2)}&Prime;</span>
        </div>
        <div className="bg-[#0A0A0A]/85 border border-slate-800 px-2.5 py-1 text-[11px] text-slate-400">
          {skyLoading ? (
            <span className="text-amber-300">▲ Carregando placa real ({getSurveyLabel(targetHips)})...</span>
          ) : surveyOffline ? (
            <span className="text-slate-400">Modo offline · Mapa estelar calculado</span>
          ) : (
            <span className="text-emerald-400">● Survey Real: {activeSurveyName}</span>
          )}
        </div>
        {isSlewing && (
          <div className="bg-[#0A0A0A]/90 border border-amber-500/40 px-2.5 py-1 text-amber-400">
            ▲ Montagem em movimento (GoTo)...
          </div>
        )}
        {centerHor.altDeg < 0 && (
          <div className="bg-[#0A0A0A]/90 border border-rose-500/40 px-2.5 py-1 text-rose-400">
            ✖ Alvo abaixo do horizonte ({centerHor.altDeg.toFixed(1)}°)
          </div>
        )}
        {!ignoreDaylight && sunAltDeg > -6 && (
          <div className="bg-[#0A0A0A]/90 border border-amber-500/40 px-2.5 py-1 text-amber-300">
            ▲ Luz solar ativa (Sol a {sunAltDeg.toFixed(1)}°) · Ative Céu Escuro nas opções
          </div>
        )}
      </div>

      <div className="absolute top-3 right-3 flex items-center gap-1 bg-[#0A0A0A]/90 border border-slate-800 p-1">
        <button
          type="button"
          onClick={() => onZoomChange(Math.max(0.4, Number((zoomFactor / 1.3).toFixed(2))))}
          className="px-2.5 py-1 text-xs font-mono text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          title="Reduzir ampliação"
        >
          −
        </button>
        <span className="px-2 text-xs font-mono text-cyan-400 min-w-[52px] text-center">
          {zoomFactor.toFixed(2)}×
        </span>
        <button
          type="button"
          onClick={() => onZoomChange(Math.min(8.0, Number((zoomFactor * 1.3).toFixed(2))))}
          className="px-2.5 py-1 text-xs font-mono text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          title="Aumentar ampliação"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => onZoomChange(1.0)}
          className="px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-100 border-l border-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          1×
        </button>
      </div>

      {hoverSky && (
        <div className="pointer-events-none absolute bottom-3 left-3 bg-[#0A0A0A]/85 border border-slate-800 px-2.5 py-1.5 text-[11px] font-mono text-slate-300">
          <span>RA {formatRA(hoverSky.raHours)}</span>
          <span className="text-slate-600 mx-2">/</span>
          <span>DEC {formatDec(hoverSky.decDeg)}</span>
          <span className="text-slate-600 mx-2">/</span>
          <span className={hoverSky.altDeg >= 0 ? 'text-cyan-400' : 'text-rose-400'}>
            ALT {hoverSky.altDeg.toFixed(1)}° AZ {hoverSky.azDeg.toFixed(1)}°
          </span>
        </div>
      )}
    </div>
  );
});
