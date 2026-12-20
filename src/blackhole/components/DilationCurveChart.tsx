import React, { useMemo, useRef, useState } from 'react';
import {
  ProbeMode,
  RelativisticTelemetry,
  computeRelativisticTelemetry,
  formatDurationPt,
} from '../physics/relativity.ts';

interface DilationCurveChartProps {
  massSolar: number;
  spin: number;
  radiusRs: number;
  mode: ProbeMode;
  telemetry: RelativisticTelemetry;
  onSelectRadiusRs: (r: number) => void;
}

export const DilationCurveChart: React.FC<DilationCurveChartProps> = ({
  massSolar,
  spin,
  radiusRs,
  mode,
  telemetry,
  onSelectRadiusRs,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverXRatio, setHoverXRatio] = useState<number | null>(null);

  const width = 760;
  const height = 280;
  const pad = { top: 24, right: 24, bottom: 40, left: 54 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const rMin = Math.max(0.45, telemetry.rPlusRs * 0.92);
  const rMax = 8.0;

  const xToPx = (r: number) =>
    pad.left + ((Math.min(rMax, Math.max(rMin, r)) - rMin) / (rMax - rMin)) * plotW;
  const yToPx = (val: number) =>
    pad.top + (1 - Math.min(1, Math.max(0, val))) * plotH;

  const { stationaryPath, orbitalPath } = useMemo(() => {
    const steps = 220;
    const statPts: string[] = [];
    const orbPts: string[] = [];

    for (let i = 0; i <= steps; i++) {
      const r = rMin + (i / steps) * (rMax - rMin);
      const stat = computeRelativisticTelemetry(massSolar, spin, r, 'stationary');
      if (stat.isValid) {
        const cmd = statPts.length === 0 ? 'M' : 'L';
        statPts.push(`${cmd} ${xToPx(r).toFixed(2)} ${yToPx(stat.timeDilationFactor).toFixed(2)}`);
      }
      const orb = computeRelativisticTelemetry(massSolar, spin, r, 'circular_orbit');
      if (orb.isValid) {
        const cmd = orbPts.length === 0 ? 'M' : 'L';
        orbPts.push(`${cmd} ${xToPx(r).toFixed(2)} ${yToPx(orb.timeDilationFactor).toFixed(2)}`);
      }
    }

    return {
      stationaryPath: statPts.join(' '),
      orbitalPath: orbPts.join(' '),
    };
  }, [massSolar, spin, rMin]);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scaleX = width / rect.width;
    const svgX = (e.clientX - rect.left) * scaleX;
    const ratio = (svgX - pad.left) / plotW;
    if (ratio >= 0 && ratio <= 1) {
      setHoverXRatio(ratio);
    } else {
      setHoverXRatio(null);
    }
  };

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scaleX = width / rect.width;
    const svgX = (e.clientX - rect.left) * scaleX;
    const ratio = Math.max(0, Math.min(1, (svgX - pad.left) / plotW));
    const clickedR = rMin + ratio * (rMax - rMin);
    const minValid =
      mode === 'circular_orbit' ? telemetry.rPhotonRs + 0.005 : telemetry.rPlusRs + 0.002;
    onSelectRadiusRs(Number(Math.max(minValid, clickedR).toFixed(4)));
  };

  const hoverRadius =
    hoverXRatio !== null ? rMin + hoverXRatio * (rMax - rMin) : null;
  const hoverStat =
    hoverRadius !== null
      ? computeRelativisticTelemetry(massSolar, spin, hoverRadius, 'stationary')
      : null;
  const hoverOrb =
    hoverRadius !== null
      ? computeRelativisticTelemetry(massSolar, spin, hoverRadius, 'circular_orbit')
      : null;

  const probeX = xToPx(radiusRs);
  const probeY = yToPx(telemetry.timeDilationFactor);

  return (
    <section
      id="bh-curva-temporal"
      className="bg-[#070B0A] border border-slate-800 rounded-lg p-5 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Curva de Dilatação Temporal (dτ / dt em função de r / r_s)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Clique em qualquer ponto do gráfico para posicionar a sonda diretamente naquele raio.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono text-slate-300">
          <span className="inline-flex items-center gap-2">
            <span className="w-4 h-0.5 bg-amber-400 inline-block" /> Pairando (Estático)
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-4 h-0.5 border-t-2 border-dashed border-cyan-400 inline-block" /> Órbita Circular
          </span>
        </div>
      </div>

      <div className="relative w-full">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverXRatio(null)}
          onClick={handleClick}
          className="w-full h-auto cursor-crosshair select-none"
          role="img"
          aria-label="Gráfico comparativo da taxa de dilatação temporal dτ/dt em função da distância radial ao buraco negro"
        >
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
            const y = yToPx(tick);
            return (
              <g key={tick}>
                <line
                  x1={pad.left}
                  y1={y}
                  x2={width - pad.right}
                  y2={y}
                  stroke="#1b2523"
                  strokeWidth={1}
                />
                <text
                  x={pad.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {tick.toFixed(2)}
                </text>
              </g>
            );
          })}

          {[1, 2, 3, 4, 5, 6, 7, 8].map((rTick) => {
            if (rTick < rMin || rTick > rMax) return null;
            const x = xToPx(rTick);
            return (
              <g key={rTick}>
                <line
                  x1={x}
                  y1={pad.top}
                  x2={x}
                  y2={height - pad.bottom}
                  stroke="#1b2523"
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={height - pad.bottom + 16}
                  textAnchor="middle"
                  className="fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {rTick} r_s
                </text>
              </g>
            );
          })}

          <text
            x={pad.left + plotW / 2}
            y={height - 6}
            textAnchor="middle"
            className="fill-slate-400 text-[11px] font-mono"
          >
            Distância Radial (r / r_s)
          </text>
          <text
            x={14}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90, 14, ${pad.top + plotH / 2})`}
            className="fill-slate-400 text-[11px] font-mono"
          >
            Taxa Temporal (dτ / dt)
          </text>

          {[
            { r: telemetry.rPlusRs, label: 'r₊', color: '#F43F5E' },
            { r: telemetry.rPhotonRs, label: 'r_ph', color: '#11C4A0' },
            { r: telemetry.rIscoRs, label: 'ISCO', color: '#9DE9D5' },
          ].map((marker) => {
            if (marker.r < rMin || marker.r > rMax) return null;
            const mx = xToPx(marker.r);
            return (
              <g key={marker.label}>
                <line
                  x1={mx}
                  y1={pad.top}
                  x2={mx}
                  y2={height - pad.bottom}
                  stroke={marker.color}
                  strokeOpacity={0.55}
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
                <text
                  x={mx + 3}
                  y={pad.top + 11}
                  fill={marker.color}
                  className="text-[10px] font-mono"
                >
                  {marker.label}
                </text>
              </g>
            );
          })}

          <path
            d={stationaryPath}
            fill="none"
            stroke="#11C4A0"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <path
            d={orbitalPath}
            fill="none"
            stroke="#9DE9D5"
            strokeWidth={2}
            strokeDasharray="6 4"
            strokeLinejoin="round"
          />

          {radiusRs <= rMax && (
            <g>
              <line
                x1={probeX}
                y1={pad.top}
                x2={probeX}
                y2={height - pad.bottom}
                stroke="#F8FAFC"
                strokeOpacity={0.25}
                strokeWidth={1}
              />
              <circle
                cx={probeX}
                cy={probeY}
                r={5}
                fill={mode === 'circular_orbit' ? '#9DE9D5' : '#11C4A0'}
                stroke="#030605"
                strokeWidth={2}
              />
            </g>
          )}

          {hoverRadius !== null && hoverStat && hoverOrb && (
            <g>
              <line
                x1={xToPx(hoverRadius)}
                y1={pad.top}
                x2={xToPx(hoverRadius)}
                y2={height - pad.bottom}
                stroke="#7D8C88"
                strokeWidth={1}
                strokeOpacity={0.5}
              />
              {hoverStat.isValid && (
                <circle
                  cx={xToPx(hoverRadius)}
                  cy={yToPx(hoverStat.timeDilationFactor)}
                  r={3.5}
                  fill="#11C4A0"
                />
              )}
              {hoverOrb.isValid && (
                <circle
                  cx={xToPx(hoverRadius)}
                  cy={yToPx(hoverOrb.timeDilationFactor)}
                  r={3.5}
                  fill="#9DE9D5"
                />
              )}
            </g>
          )}
        </svg>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#030605] border border-slate-800/90 rounded text-xs font-mono tabular-nums text-slate-300">
          {hoverRadius !== null && hoverStat && hoverOrb ? (
            <>
              <span>
                Inspeção em <strong className="text-white">{hoverRadius.toFixed(3)} r_s</strong>
              </span>
              <span className="text-amber-300">
                Pairando: dτ/dt = {hoverStat.timeDilationFactor.toFixed(4)} (1 s ={' '}
                {formatDurationPt(hoverStat.inverseDilation)})
              </span>
              <span className="text-cyan-300">
                Órbita:{' '}
                {hoverOrb.isValid
                  ? `dτ/dt = ${hoverOrb.timeDilationFactor.toFixed(4)} (1 s = ${formatDurationPt(
                      hoverOrb.inverseDilation
                    )})`
                  : '≤ Esfera de Fótons'}
              </span>
            </>
          ) : (
            <>
              <span>
                Posição Atual: <strong className="text-white">{radiusRs.toFixed(4)} r_s</strong>
              </span>
              <span className="text-slate-400">
                Passe o cursor sobre a curva para comparar os dois regimes ponto a ponto.
              </span>
            </>
          )}
        </div>
      </div>
    </section>
  );
};
