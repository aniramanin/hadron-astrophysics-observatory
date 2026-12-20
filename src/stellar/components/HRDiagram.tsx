import { localeTag } from '../../i18n/i18n.ts';
import React, { useState } from 'react';
import {
  ALL_PHASES,
  computePhaseMetrics,
  type PhaseId,
} from '../data/stellarPhysics.ts';

interface HRDiagramProps {
  pathway: PhaseId[];
  currentPhaseIndex: number;
  initialMass: number;
  onSelectPhaseIndex: (idx: number) => void;
}

const CHART_W = 540;
const CHART_H = 340;
const PAD_L = 58;
const PAD_R = 24;
const PAD_T = 24;
const PAD_B = 46;
const INNER_W = CHART_W - PAD_L - PAD_R;
const INNER_H = CHART_H - PAD_T - PAD_B;

const LOG_T_MAX = 4.75;
const LOG_T_MIN = 3.35;
const LOG_L_MIN = -5.5;
const LOG_L_MAX = 6.5;

function tempToX(tempK: number): number {
  const clamped = Math.max(2250, Math.min(55000, tempK));
  const logT = Math.log10(clamped);
  const ratio = (LOG_T_MAX - logT) / (LOG_T_MAX - LOG_T_MIN);
  return PAD_L + ratio * INNER_W;
}

function lumToY(lumSolar: number): number {
  const clamped = Math.max(3e-6, Math.min(3e6, lumSolar));
  const logL = Math.log10(clamped);
  const ratio = (logL - LOG_L_MIN) / (LOG_L_MAX - LOG_L_MIN);
  return PAD_T + (1 - ratio) * INNER_H;
}

const TEMP_TICKS = [40000, 20000, 10000, 6000, 4000, 3000];
const LUM_TICKS = [1e6, 1e4, 1e2, 1, 1e-2, 1e-4];
const SPECTRAL_BANDS = [
  { label: 'O', tempK: 36000 },
  { label: 'B', tempK: 17000 },
  { label: 'A', tempK: 9000 },
  { label: 'F', tempK: 6800 },
  { label: 'G', tempK: 5600 },
  { label: 'K', tempK: 4300 },
  { label: 'M', tempK: 3000 },
];

const MAIN_SEQ_BAND = [
  { tempK: 38000, lum: 250000 },
  { tempK: 15000, lum: 800 },
  { tempK: 9500, lum: 40 },
  { tempK: 5778, lum: 1 },
  { tempK: 4000, lum: 0.08 },
  { tempK: 2800, lum: 0.0015 },
];

export const HRDiagram: React.FC<HRDiagramProps> = ({
  pathway,
  currentPhaseIndex,
  initialMass,
  onSelectPhaseIndex,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const plottedPoints = pathway.map((phaseId, idx) => {
    const metrics = computePhaseMetrics(phaseId, initialMass);
    const def = ALL_PHASES[phaseId];
    return {
      idx,
      phaseId,
      title: def.shortTitle,
      tempK: metrics.hrCoords.tempK,
      lumSolar: metrics.hrCoords.luminositySolar,
      x: tempToX(metrics.hrCoords.tempK),
      y: lumToY(metrics.hrCoords.luminositySolar),
      color: metrics.visualColorHex,
    };
  });

  const trackPoints = plottedPoints.filter((p) => p.phaseId !== 'nebula');
  const pathD = trackPoints
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const mainSeqD = MAIN_SEQ_BAND.map(
    (pt, i) => `${i === 0 ? 'M' : 'L'} ${tempToX(pt.tempK).toFixed(1)} ${lumToY(pt.lum).toFixed(1)}`
  ).join(' ');

  const activePoint =
    hoveredIdx !== null ? plottedPoints[hoveredIdx] : plottedPoints[currentPhaseIndex];

  return (
    <section
      id="stellar-diagrama-hr"
      className="border border-slate-800/90 bg-[#0A0A0A] rounded-xl overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-800/80 bg-[#0E0E0E]">
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            Diagrama Hertzsprung–Russell (Trajetória Evolutiva)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Clique em qualquer nó da curva para saltar para essa fase da estrela
          </p>
        </div>

        {activePoint && (
          <div className="text-right text-xs font-mono tabular-nums">
            <div className="text-amber-400 font-medium">{activePoint.title}</div>
            <div className="text-slate-400">
              {activePoint.tempK.toLocaleString(localeTag())} K ·{' '}
              {activePoint.lumSolar >= 100
                ? activePoint.lumSolar.toExponential(1)
                : activePoint.lumSolar.toPrecision(2)}{' '}
              L☉
            </div>
          </div>
        )}
      </div>

      <div className="p-4">
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label="Diagrama Hertzsprung-Russell mostrando temperatura versus luminosidade da estrela"
        >
          {TEMP_TICKS.map((t) => {
            const x = tempToX(t);
            return (
              <g key={`tx-${t}`}>
                <line
                  x1={x}
                  y1={PAD_T}
                  x2={x}
                  y2={PAD_T + INNER_H}
                  stroke="rgba(148, 163, 184, 0.12)"
                  strokeWidth="1"
                />
                <text
                  x={x}
                  y={PAD_T + INNER_H + 16}
                  textAnchor="middle"
                  className="fill-slate-400 text-[10px] font-mono"
                >
                  {t >= 1000 ? `${t / 1000}k` : t}
                </text>
              </g>
            );
          })}

          {LUM_TICKS.map((l) => {
            const y = lumToY(l);
            const exp = Math.round(Math.log10(l));
            return (
              <g key={`ly-${l}`}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={PAD_L + INNER_W}
                  y2={y}
                  stroke="rgba(148, 163, 184, 0.12)"
                  strokeWidth="1"
                />
                <text
                  x={PAD_L - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono"
                >
                  {exp === 0 ? '1' : `10^${exp}`}
                </text>
              </g>
            );
          })}

          {SPECTRAL_BANDS.map((band) => (
            <text
              key={band.label}
              x={tempToX(band.tempK)}
              y={PAD_T - 8}
              textAnchor="middle"
              className="fill-slate-500 text-[10px] font-mono font-semibold"
            >
              {band.label}
            </text>
          ))}

          <path
            d={mainSeqD}
            fill="none"
            stroke="rgba(157, 233, 213, 0.22)"
            strokeWidth="16"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text
            x={tempToX(7400)}
            y={lumToY(2.2) + 18}
            transform={`rotate(24 ${tempToX(7400)} ${lumToY(2.2) + 18})`}
            className="fill-sky-400/50 text-[9px] font-mono"
          >
            SEQUÊNCIA PRINCIPAL
          </text>

          <text
            x={tempToX(4400)}
            y={lumToY(3e5)}
            className="fill-slate-500/70 text-[9px] font-mono"
          >
            SUPERGIGANTES
          </text>
          <text
            x={tempToX(3500)}
            y={lumToY(350)}
            textAnchor="middle"
            className="fill-slate-500/70 text-[9px] font-mono"
          >
            GIGANTES VERMELHAS
          </text>
          <text
            x={tempToX(18000)}
            y={lumToY(5e-3)}
            textAnchor="middle"
            className="fill-slate-500/70 text-[9px] font-mono"
          >
            ANÃS BRANCAS
          </text>

          <g opacity="0.55">
            <circle
              cx={tempToX(5778)}
              cy={lumToY(1)}
              r="3.5"
              fill="none"
              stroke="#FDE68A"
              strokeWidth="1"
            />
            <text
              x={tempToX(5778) + 7}
              y={lumToY(1) + 3}
              className="fill-amber-200/80 text-[9px] font-mono"
            >
              Sol
            </text>
          </g>

          {pathD && (
            <path
              d={pathD}
              fill="none"
              stroke="#E5E5E5"
              strokeWidth="2"
              strokeDasharray="4 3"
              opacity="0.8"
            />
          )}

          {plottedPoints.map((pt) => {
            if (pt.phaseId === 'nebula') return null;
            const isActive = pt.idx === currentPhaseIndex;
            const isHovered = pt.idx === hoveredIdx;
            return (
              <g
                key={pt.phaseId}
                className="cursor-pointer"
                onClick={() => onSelectPhaseIndex(pt.idx)}
                onMouseEnter={() => setHoveredIdx(pt.idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {isActive && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="11"
                    fill="rgba(229, 229, 229, 0.18)"
                    stroke="#E5E5E5"
                    strokeWidth="1.5"
                  />
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isActive ? 5.5 : isHovered ? 5.5 : 4}
                  fill={isActive ? '#E5E5E5' : pt.color}
                  stroke="#060606"
                  strokeWidth="1.5"
                />
                <text
                  x={pt.x}
                  y={pt.y - 10}
                  textAnchor="middle"
                  className={`text-[9.5px] font-sans ${
                    isActive || isHovered ? 'fill-amber-300 font-semibold' : 'fill-slate-300/80'
                  }`}
                >
                  {pt.title}
                </text>
              </g>
            );
          })}

          <rect
            x={PAD_L}
            y={PAD_T}
            width={INNER_W}
            height={INNER_H}
            fill="none"
            stroke="rgba(148, 163, 184, 0.25)"
            strokeWidth="1"
          />

          <text
            x={PAD_L + INNER_W / 2}
            y={CHART_H - 8}
            textAnchor="middle"
            className="fill-slate-400 text-[10.5px] font-sans"
          >
            Temperatura Superficial (K) — Mais quente à esquerda → Mais fria à direita
          </text>
          <text
            x={16}
            y={PAD_T + INNER_H / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${PAD_T + INNER_H / 2})`}
            className="fill-slate-400 text-[10.5px] font-sans"
          >
            Luminosidade (L / L☉)
          </text>
        </svg>
      </div>
    </section>
  );
};
