import React, { useMemo } from 'react';
import { eqToHor, getLSTHours, normalizeHours } from '../astronomy/coordinates.ts';
import { CelestialObject, ObservatorySite, OpticalFilterId } from '../astronomy/types.ts';

interface TelemetryChartsProps {
  centerRaHours: number;
  centerDecDeg: number;
  selectedObject: CelestialObject | null;
  site: ObservatorySite;
  simTimeMs: number;
  focusMm: number;
  seeingArcsec: number;
  exposureSec: number;
  stackFrames: number;
  filter: OpticalFilterId;
}

export const TelemetryCharts: React.FC<TelemetryChartsProps> = ({
  centerRaHours,
  centerDecDeg,
  selectedObject,
  site,
  simTimeMs,
  focusMm,
  seeingArcsec,
  exposureSec,
  stackFrames,
  filter,
}) => {
  const targetRa = selectedObject ? selectedObject.raHours : centerRaHours;
  const targetDec = selectedObject ? selectedObject.decDeg : centerDecDeg;
  const targetName = selectedObject ? selectedObject.name : 'Eixo Óptico Atual';

  const altitudeCurve = useMemo(() => {
    const points: Array<{ offsetH: number; altDeg: number; label: string }> = [];
    for (let h = -6; h <= 18; h += 0.5) {
      const t = new Date(simTimeMs + h * 3600000);
      const lst = getLSTHours(t, site.lon);
      const hor = eqToHor(targetRa, targetDec, site.lat, lst);
      const hh = String(t.getHours()).padStart(2, '0');
      const mm = String(t.getMinutes()).padStart(2, '0');
      points.push({ offsetH: h, altDeg: hor.altDeg, label: `${hh}:${mm}` });
    }
    return points;
  }, [targetRa, targetDec, site.lat, site.lon, simTimeMs]);

  const maxAlt = useMemo(
    () => Math.max(...altitudeCurve.map((p) => p.altDeg)),
    [altitudeCurve]
  );
  const currentAlt = useMemo(() => {
    const lst = getLSTHours(new Date(simTimeMs), site.lon);
    return eqToHor(targetRa, targetDec, site.lat, lst).altDeg;
  }, [targetRa, targetDec, site.lat, site.lon, simTimeMs]);

  const w1 = 420;
  const h1 = 112;
  const padL = 32;
  const padR = 12;
  const padT = 10;
  const padB = 22;
  const plotW1 = w1 - padL - padR;
  const plotH1 = h1 - padT - padB;

  const altToY = (alt: number) => padT + ((90 - alt) / 180) * plotH1;
  const offsetToX = (off: number) => padL + ((off + 6) / 24) * plotW1;

  const altPathD = altitudeCurve
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${offsetToX(p.offsetH).toFixed(1)} ${altToY(p.altDeg).toFixed(1)}`)
    .join(' ');

  const horizonY = altToY(0);
  const nowX = offsetToX(0);

  const fwhm = Number((seeingArcsec + Math.abs(focusMm) * 1.45).toFixed(2));
  const snrEstimate = Number(
    (Math.sqrt(exposureSec * stackFrames) * (10 / (site.bortle + 2)) * (2.5 / fwhm)).toFixed(1)
  );

  const psfPoints = useMemo(() => {
    const sigma = Math.max(0.45, fwhm / 2.355);
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = -40; i <= 40; i++) {
      const arcsec = i * 0.25;
      const intensity = Math.exp(-(arcsec * arcsec) / (2 * sigma * sigma));
      pts.push({ x: arcsec, y: intensity });
    }
    return pts;
  }, [fwhm]);

  const w2 = 340;
  const h2 = 112;
  const plotW2 = w2 - 44;
  const plotH2 = h2 - 32;
  const psfPathD = psfPoints
    .map((p, i) => {
      const px = 28 + ((p.x + 10) / 20) * plotW2;
      const py = 10 + (1 - p.y) * plotH2;
      return `${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
    })
    .join(' ');

  const psfColor =
    filter === 'h_alpha'
      ? '#f43f5e'
      : filter === 'oiii'
        ? '#2dd4bf'
        : filter === 'night_vision'
          ? '#ef4444'
          : '#9DE9D5';

  const lstNow = getLSTHours(new Date(simTimeMs), site.lon);
  const transitDeltaH = normalizeHours(targetRa - lstNow);
  const transitHoursDisplay =
    transitDeltaH > 12 ? transitDeltaH - 24 : transitDeltaH;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 border-t border-slate-800 bg-[#070B0A]">
      <div className="p-3 border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-4 mb-1.5">
          <div className="min-w-0">
            <h3 className="text-xs font-medium text-slate-300 truncate">
              Efeméride de Altitude (24h) · <span className="text-amber-400">{targetName}</span>
            </h3>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400 shrink-0">
            <span>Atual: <strong className={currentAlt >= 0 ? 'text-cyan-400' : 'text-rose-400'}>{currentAlt.toFixed(1)}°</strong></span>
            <span>Máx: <strong className="text-slate-200">{maxAlt.toFixed(1)}°</strong></span>
            <span>Meridiano: <strong className="text-slate-200">{transitHoursDisplay >= 0 ? '+' : ''}{transitHoursDisplay.toFixed(1)}h</strong></span>
          </div>
        </div>

        <svg viewBox={`0 0 ${w1} ${h1}`} className="w-full h-[108px] overflow-visible">
          {[-45, 0, 45, 90].map((deg) => {
            const y = altToY(deg);
            return (
              <g key={deg}>
                <line
                  x1={padL}
                  y1={y}
                  x2={w1 - padR}
                  y2={y}
                  stroke={deg === 0 ? '#11C4A0' : '#1b2523'}
                  strokeWidth={deg === 0 ? 1 : 0.75}
                  strokeDasharray={deg === 0 ? '4 3' : undefined}
                  opacity={deg === 0 ? 0.65 : 1}
                />
                <text
                  x={padL - 5}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-500 text-[9px] font-mono"
                >
                  {deg}°
                </text>
              </g>
            );
          })}

          <rect
            x={padL}
            y={horizonY}
            width={plotW1}
            height={h1 - padB - horizonY}
            fill="rgba(244, 63, 94, 0.05)"
          />

          <line
            x1={nowX}
            y1={padT}
            x2={nowX}
            y2={h1 - padB}
            stroke="#9DE9D5"
            strokeWidth={1}
            strokeDasharray="2 2"
          />

          <path
            d={altPathD}
            fill="none"
            stroke="#11C4A0"
            strokeWidth={1.75}
          />

          <circle
            cx={nowX}
            cy={altToY(currentAlt)}
            r={3.2}
            fill="#9DE9D5"
            stroke="#070B0A"
            strokeWidth={1}
          />

          {[0, 12, 24, 36, 48].map((idx) => {
            const pt = altitudeCurve[idx];
            if (!pt) return null;
            return (
              <text
                key={idx}
                x={offsetToX(pt.offsetH)}
                y={h1 - 6}
                textAnchor="middle"
                className="fill-slate-500 text-[9px] font-mono"
              >
                {pt.label}
              </text>
            );
          })}
        </svg>
      </div>

      <div className="p-3 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-4 mb-1.5">
          <h3 className="text-xs font-medium text-slate-300">
            Perfil de Foco Estelar (PSF) e Relação Sinal-Ruído
          </h3>
          <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400 shrink-0">
            <span>FWHM: <strong className={Math.abs(focusMm) < 0.35 ? 'text-emerald-400' : 'text-amber-400'}>{fwhm.toFixed(2)}&Prime;</strong></span>
            <span>SNR: <strong className="text-cyan-400">{snrEstimate} dB</strong></span>
            <span>Bortle: <strong className="text-slate-200">{site.bortle}</strong></span>
          </div>
        </div>

        <svg viewBox={`0 0 ${w2} ${h2}`} className="w-full h-[108px] overflow-visible">
          <line x1={28} y1={10 + plotH2} x2={w2 - 16} y2={10 + plotH2} stroke="#1b2523" strokeWidth={1} />
          <line
            x1={28}
            y1={10 + plotH2 * 0.5}
            x2={w2 - 16}
            y2={10 + plotH2 * 0.5}
            stroke="#2D3936"
            strokeWidth={0.75}
            strokeDasharray="3 3"
          />
          <text x={24} y={10 + plotH2 * 0.5 + 3} textAnchor="end" className="fill-slate-500 text-[9px] font-mono">
            0.5
          </text>
          <text x={24} y={14} textAnchor="end" className="fill-slate-500 text-[9px] font-mono">
            1.0
          </text>

          <line
            x1={28 + plotW2 * 0.5}
            y1={10}
            x2={28 + plotW2 * 0.5}
            y2={10 + plotH2}
            stroke="#1b2523"
            strokeWidth={1}
          />

          <path d={psfPathD} fill="none" stroke={psfColor} strokeWidth={2} />

          {[-10, -5, 0, 5, 10].map((arc) => {
            const x = 28 + ((arc + 10) / 20) * plotW2;
            return (
              <text
                key={arc}
                x={x}
                y={h2 - 6}
                textAnchor="middle"
                className="fill-slate-500 text-[9px] font-mono"
              >
                {arc > 0 ? `+${arc}` : arc}&Prime;
              </text>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
