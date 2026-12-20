import { localeTag } from '../../i18n/i18n.ts';
import React, { useEffect, useRef, useState } from 'react';
import { BRIGHT_STARS, CONSTELLATION_LINES } from '../astronomy/catalog.ts';
import {
  bvToRgb,
  eqToHor,
  formatDec,
  formatRA,
  horToEq,
  normalizeHours,
} from '../astronomy/coordinates.ts';
import { getSunEquatorial } from '../astronomy/ephemeris.ts';
import { CelestialObject, ObservatorySite } from '../astronomy/types.ts';

interface SkyDomeMapProps {
  site: ObservatorySite;
  simDate: Date;
  lstHours: number;
  mountRaHours: number;
  mountDecDeg: number;
  catalogObjects: CelestialObject[];
  onSlewToCoords: (raHours: number, decDeg: number, matchedObj?: CelestialObject) => void;
  title?: string;
  subtitle?: string;
  minHeightPx?: number;
}

export const SkyDomeMap: React.FC<SkyDomeMapProps> = ({
  site,
  simDate,
  lstHours,
  mountRaHours,
  mountDecDeg,
  catalogObjects,
  onSlewToCoords,
  title = 'Mapa do Céu (Domo Local)',
  subtitle,
  minHeightPx = 380,
}) => {
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [canvasSize, setCanvasSize] = useState(minHeightPx);
  const [showConstellations, setShowConstellations] = useState(true);
  const [showEcliptic, setShowEcliptic] = useState(true);
  const [showAtmosphere, setShowAtmosphere] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<{
    altDeg: number;
    azDeg: number;
    raHours: number;
    decDeg: number;
    label?: string;
  } | null>(null);

  const hitObjectsRef = useRef<
    Array<{ obj: CelestialObject; x: number; y: number; r: number }>
  >([]);

  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        const h = Math.floor(entry.contentRect.height);
        const s = Math.max(280, Math.min(w, h > 200 ? h : w));
        setCanvasSize(s);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const horToXY = (altDeg: number, azDeg: number, cx: number, cy: number, radius: number) => {
    const rFrac = (90 - altDeg) / 90;
    const r = rFrac * radius;
    const azRad = (azDeg * Math.PI) / 180;
    const x = cx - r * Math.sin(azRad);
    const y = cy - r * Math.cos(azRad);
    return { x, y };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const s = canvasSize;
    canvas.width = Math.round(s * dpr);
    canvas.height = Math.round(s * dpr);

    ctx.save();
    ctx.scale(dpr, dpr);

    const cx = s / 2;
    const cy = s / 2;
    const radius = s * 0.43;

    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, s, s);

    const sunEq = getSunEquatorial(simDate);
    const sunHor = eqToHor(sunEq.raHours, sunEq.decDeg, site.lat, lstHours);
    const daylight = showAtmosphere
      ? sunHor.altDeg > 0
        ? Math.min(1, 0.45 + sunHor.altDeg / 45)
        : sunHor.altDeg > -12
          ? ((sunHor.altDeg + 12) / 12) * 0.45
          : 0
      : 0;

    const domeGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
    if (daylight > 0.25) {
      domeGrad.addColorStop(0, `rgb(${Math.round(14 + daylight * 28)}, ${Math.round(30 + daylight * 65)}, ${Math.round(62 + daylight * 120)})`);
      domeGrad.addColorStop(1, `rgb(${Math.round(28 + daylight * 50)}, ${Math.round(52 + daylight * 85)}, ${Math.round(92 + daylight * 110)})`);
    } else {
      domeGrad.addColorStop(0, '#0F0F0F');
      domeGrad.addColorStop(0.72, '#0B0B0B');
      domeGrad.addColorStop(1, '#171717');
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = domeGrad;
    ctx.fill();
    ctx.clip();

    if (daylight < 0.35) {
      const gnpRaRad = 12.857 * 15 * (Math.PI / 180);
      const gnpDecRad = 27.128 * (Math.PI / 180);
      ctx.save();
      for (let raH = 0; raH < 24; raH += 0.5) {
        const raRad = raH * 15 * (Math.PI / 180);
        const decRad = Math.atan(-Math.cos(raRad - gnpRaRad) / Math.tan(gnpDecRad));
        const decDeg = (decRad * 180) / Math.PI;
        const hor = eqToHor(raH, decDeg, site.lat, lstHours);
        if (hor.altDeg < -10) continue;
        const pt = horToXY(Math.max(0, hor.altDeg), hor.azDeg, cx, cy, radius);
        const mwRad = radius * 0.16;
        const g = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, mwRad);
        g.addColorStop(0, 'rgba(148, 175, 225, 0.065)');
        g.addColorStop(1, 'rgba(148, 175, 225, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, mwRad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.strokeStyle = daylight > 0.3 ? 'rgba(255, 255, 255, 0.16)' : 'rgba(51, 65, 85, 0.38)';
    ctx.lineWidth = 1;
    for (const alt of [30, 60]) {
      const rr = ((90 - alt) / 90) * radius;
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = '9px "IBM Plex Mono", monospace';
      ctx.fillStyle = daylight > 0.3 ? 'rgba(226, 232, 240, 0.65)' : 'rgba(100, 116, 139, 0.72)';
      ctx.fillText(`${alt}°`, cx + 4, cy - rr + 10);
    }

    ctx.beginPath();
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx, cy + radius);
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.stroke();

    if (showEcliptic) {
      const eclRad = (23.439 * Math.PI) / 180;
      ctx.strokeStyle = 'rgba(229, 229, 229, 0.38)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      let started = false;
      for (let lon = 0; lon <= 360; lon += 4) {
        const lRad = (lon * Math.PI) / 180;
        const raRad = Math.atan2(Math.sin(lRad) * Math.cos(eclRad), Math.cos(lRad));
        const decDeg = (Math.asin(Math.sin(lRad) * Math.sin(eclRad)) * 180) / Math.PI;
        const raHours = normalizeHours(((raRad * 180) / Math.PI) / 15);
        const hor = eqToHor(raHours, decDeg, site.lat, lstHours);
        if (hor.altDeg >= -1) {
          const pt = horToXY(Math.max(0, hor.altDeg), hor.azDeg, cx, cy, radius);
          if (!started) {
            ctx.moveTo(pt.x, pt.y);
            started = true;
          } else {
            ctx.lineTo(pt.x, pt.y);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (showConstellations && daylight < 0.5) {
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.30)';
      ctx.lineWidth = 1;
      for (const c of CONSTELLATION_LINES) {
        let anyVisible = false;
        for (const [ra1, dec1, ra2, dec2] of c.segments) {
          const h1 = eqToHor(ra1, dec1, site.lat, lstHours);
          const h2 = eqToHor(ra2, dec2, site.lat, lstHours);
          if (h1.altDeg < -2 && h2.altDeg < -2) continue;
          anyVisible = true;
          const p1 = horToXY(Math.max(0, h1.altDeg), h1.azDeg, cx, cy, radius);
          const p2 = horToXY(Math.max(0, h2.altDeg), h2.azDeg, cx, cy, radius);
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
        if (anyVisible) {
          const lh = eqToHor(c.labelRa, c.labelDec, site.lat, lstHours);
          if (lh.altDeg > 3) {
            const lp = horToXY(lh.altDeg, lh.azDeg, cx, cy, radius);
            ctx.font = '500 9px "IBM Plex Sans", sans-serif';
            ctx.fillStyle = 'rgba(94, 234, 212, 0.60)';
            ctx.fillText(c.namePt, lp.x + 3, lp.y);
          }
        }
      }
    }

    if (daylight < 0.55) {
      for (const star of BRIGHT_STARS) {
        const hor = eqToHor(star.raHours, star.decDeg, site.lat, lstHours);
        if (hor.altDeg < 0) continue;
        const pt = horToXY(hor.altDeg, hor.azDeg, cx, cy, radius);
        const [r, g, b] = bvToRgb(star.bv);
        const rad = Math.max(1.0, 3.1 - star.mag * 0.5);
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(1 - daylight * 1.4).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.fill();

        if (star.name && star.mag < 0.9) {
          ctx.font = '10px "IBM Plex Sans", sans-serif';
          ctx.fillStyle = 'rgba(226, 232, 240, 0.80)';
          ctx.fillText(star.name, pt.x + 5, pt.y + 3);
        }
      }
    }

    if (sunHor.altDeg >= 0) {
      const sp = horToXY(sunHor.altDeg, sunHor.azDeg, cx, cy, radius);
      const sg = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, 12);
      sg.addColorStop(0, 'rgba(253, 224, 71, 0.95)');
      sg.addColorStop(0.5, 'rgba(245, 158, 11, 0.35)');
      sg.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '600 10px "IBM Plex Sans", sans-serif';
      ctx.fillStyle = '#FDE047';
      ctx.fillText('Sol', sp.x + 7, sp.y + 3);
    }

    const hitList: Array<{ obj: CelestialObject; x: number; y: number; r: number }> = [];
    for (const obj of catalogObjects) {
      if (obj.category === 'star') continue;
      if (daylight > 0.5 && obj.category !== 'moon' && obj.id !== 'venus') continue;
      const hor = eqToHor(obj.raHours, obj.decDeg, site.lat, lstHours);
      if (hor.altDeg < 0) continue;
      const pt = horToXY(hor.altDeg, hor.azDeg, cx, cy, radius);
      hitList.push({ obj, x: pt.x, y: pt.y, r: 12 });

      if (obj.category === 'planet' || obj.category === 'moon') {
        ctx.fillStyle = obj.category === 'moon' ? '#FAFAFA' : obj.planetColor || '#FCD34D';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, obj.category === 'moon' ? 4.5 : 3.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = '600 10px "IBM Plex Sans", sans-serif';
        ctx.fillStyle = '#FBBF24';
        ctx.fillText(obj.name, pt.x + 6, pt.y + 3);
      } else {
        ctx.strokeStyle = 'rgba(157, 233, 213, 0.85)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = '10px "IBM Plex Sans", sans-serif';
        ctx.fillStyle = 'rgba(125, 211, 252, 0.84)';
        ctx.fillText(obj.designation.split('·')[0].trim(), pt.x + 6, pt.y + 3);
      }
    }
    hitObjectsRef.current = hitList;

    const mountHor = eqToHor(mountRaHours, mountDecDeg, site.lat, lstHours);
    if (mountHor.altDeg >= -2) {
      const mp = horToXY(Math.max(0, mountHor.altDeg), mountHor.azDeg, cx, cy, radius);
      ctx.strokeStyle = '#9DE9D5';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mp.x, mp.y, 9, 0, Math.PI * 2);
      ctx.moveTo(mp.x - 14, mp.y);
      ctx.lineTo(mp.x - 5, mp.y);
      ctx.moveTo(mp.x + 5, mp.y);
      ctx.lineTo(mp.x + 14, mp.y);
      ctx.moveTo(mp.x, mp.y - 14);
      ctx.lineTo(mp.x, mp.y - 5);
      ctx.moveTo(mp.x, mp.y + 5);
      ctx.lineTo(mp.x, mp.y + 14);
      ctx.stroke();
    }

    ctx.restore();

    ctx.strokeStyle = '#353535';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    const cardinals: Array<{ label: string; az: number }> = [
      { label: 'N', az: 0 },
      { label: 'NE', az: 45 },
      { label: 'L', az: 90 },
      { label: 'SE', az: 135 },
      { label: 'S', az: 180 },
      { label: 'SO', az: 225 },
      { label: 'O', az: 270 },
      { label: 'NO', az: 315 },
    ];
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const c of cardinals) {
      const azRad = (c.az * Math.PI) / 180;
      const lx = cx - (radius + 14) * Math.sin(azRad);
      const ly = cy - (radius + 14) * Math.cos(azRad);
      ctx.fillStyle = c.az % 90 === 0 ? '#E5E5E5' : '#666666';
      ctx.fillText(c.label, lx, ly);
    }

    ctx.restore();
  }, [
    canvasSize,
    site.lat,
    simDate,
    lstHours,
    mountRaHours,
    mountDecDeg,
    catalogObjects,
    showConstellations,
    showEcliptic,
    showAtmosphere,
  ]);

  const pointerToSky = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const cx = canvasSize / 2;
    const cy = canvasSize / 2;
    const radius = canvasSize * 0.43;

    const dx = cx - x;
    const dy = cy - y;
    const r = Math.hypot(dx, dy);
    if (r > radius) return null;

    const altDeg = 90 - (r / radius) * 90;
    let azDeg = (Math.atan2(dx, dy) * 180) / Math.PI;
    if (azDeg < 0) azDeg += 360;

    const eq = horToEq(altDeg, azDeg, site.lat, lstHours);
    return { x, y, altDeg, azDeg, raHours: eq.raHours, decDeg: eq.decDeg };
  };

  const handleMapMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const info = pointerToSky(e.clientX, e.clientY);
    if (!info) {
      setHoverInfo(null);
      return;
    }
    let matchedLabel: string | undefined;
    for (const h of hitObjectsRef.current) {
      if (Math.hypot(h.x - info.x, h.y - info.y) <= h.r) {
        matchedLabel = h.obj.name;
        break;
      }
    }
    setHoverInfo({
      altDeg: info.altDeg,
      azDeg: info.azDeg,
      raHours: info.raHours,
      decDeg: info.decDeg,
      label: matchedLabel,
    });
  };

  const handleMapClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const info = pointerToSky(e.clientX, e.clientY);
    if (!info) return;
    for (const h of hitObjectsRef.current) {
      if (Math.hypot(h.x - info.x, h.y - info.y) <= h.r) {
        onSlewToCoords(h.obj.raHours, h.obj.decDeg, h.obj);
        return;
      }
    }
    onSlewToCoords(info.raHours, info.decDeg);
  };

  return (
    <div className="bg-[#0A0A0A] border border-slate-800 p-4 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">{title}</h2>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {subtitle ||
              `${site.name} · ${simDate.toLocaleDateString(localeTag())} às ${simDate.toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' })} · Clique para apontar`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showConstellations}
              onChange={(e) => setShowConstellations(e.target.checked)}
              className="accent-cyan-500"
            />
            <span>Constelações</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showEcliptic}
              onChange={(e) => setShowEcliptic(e.target.checked)}
              className="accent-amber-500"
            />
            <span>Eclíptica</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showAtmosphere}
              onChange={(e) => setShowAtmosphere(e.target.checked)}
              className="accent-cyan-500"
            />
            <span>Atmosfera</span>
          </label>
        </div>
      </div>

      <div
        ref={canvasWrapRef}
        style={{ minHeight: minHeightPx }}
        className="flex-1 flex items-center justify-center py-2"
      >
        <canvas
          ref={canvasRef}
          onPointerMove={handleMapMove}
          onPointerLeave={() => setHoverInfo(null)}
          onPointerUp={handleMapClick}
          style={{ width: canvasSize, height: canvasSize }}
          className="cursor-crosshair block"
        />
      </div>

      <div className="pt-2.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
        {hoverInfo ? (
          <div>
            {hoverInfo.label && (
              <span className="text-amber-400 font-sans font-semibold mr-2">
                {hoverInfo.label} ·
              </span>
            )}
            <span>ALT {hoverInfo.altDeg.toFixed(1)}°</span>
            <span className="mx-1.5">/</span>
            <span>AZ {hoverInfo.azDeg.toFixed(1)}°</span>
            <span className="mx-1.5">·</span>
            <span className="text-cyan-400">
              RA {formatRA(hoverInfo.raHours).slice(0, 8)} DEC {formatDec(hoverInfo.decDeg).slice(0, 7)}
            </span>
          </div>
        ) : (
          <span>Clique em qualquer estrela, planeta ou região do céu para apontar.</span>
        )}
        <span className="text-cyan-400 font-sans">⊕ Mira do telescópio</span>
      </div>
    </div>
  );
};
