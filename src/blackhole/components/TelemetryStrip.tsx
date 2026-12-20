import React from 'react';
import {
  ProbeMode,
  RelativisticTelemetry,
  formatClockDisplay,
  formatDurationPt,
  formatWavelengthPt,
} from '../physics/relativity.ts';

interface TelemetryStripProps {
  probeElapsedSec: number;
  earthElapsedSec: number;
  mode: ProbeMode;
  telemetry: RelativisticTelemetry;
  onMoveOutsideBarrier: () => void;
}

export const TelemetryStrip: React.FC<TelemetryStripProps> = ({
  probeElapsedSec,
  earthElapsedSec,
  mode,
  telemetry,
  onMoveOutsideBarrier,
}) => {
  const probeClock = formatClockDisplay(probeElapsedSec);
  const earthClock = formatClockDisplay(earthElapsedSec);
  const laser = formatWavelengthPt(telemetry.observedLaserNm);
  const dilationPercent = telemetry.timeDilationFactor * 100;

  const getStatusPresentation = () => {
    switch (telemetry.status) {
      case 'stable_orbit':
        return { glyph: '●', color: 'text-emerald-400' };
      case 'unstable_orbit':
      case 'ergosphere_hover':
        return { glyph: '▲', color: 'text-amber-400' };
      case 'photon_barrier':
      case 'inside_horizon':
        return { glyph: '✖', color: 'text-rose-400' };
    }
  };
  const statusMeta = getStatusPresentation();

  const getTidalMeta = () => {
    const g = telemetry.tidalGradientEarthG;
    if (g < 1) return { glyph: '●', label: 'Maré Insignificante', color: 'text-emerald-400' };
    if (g < 15) return { glyph: '▲', label: 'Estresse de Maré Moderado', color: 'text-amber-400' };
    return { glyph: '✖', label: 'Espaguetificação Crítica', color: 'text-rose-400' };
  };
  const tidalMeta = getTidalMeta();

  return (
    <section aria-label="Telemetria Relativística em Tempo Real" className="flex flex-col gap-3">
      {!telemetry.isValid && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg border border-rose-500/40 bg-rose-950/25 text-rose-200 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-mono text-rose-400">✖</span>
            <span>
              <strong>{telemetry.statusLabel}.</strong>{' '}
              {mode === 'circular_orbit'
                ? `Nenhuma órbita circular com massa é possível em r ≤ ${telemetry.rPhotonRs.toFixed(3)} r_s. Apenas fótons orbitam na esfera de fótons.`
                : 'Dentro do horizonte de eventos, o tempo coordenado t diverge e nenhum sinal escapa ao observador distante.'}
            </span>
          </div>
          <button
            type="button"
            onClick={onMoveOutsideBarrier}
            className="px-3 py-1.5 rounded bg-rose-500/20 border border-rose-500/50 text-rose-100 font-medium hover:bg-rose-500/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Mover Sonda para Limite Seguro
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="bg-[#070B0A] border border-slate-800 rounded-lg p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Tempo Próprio na Sonda (τ)</span>
            <span className="font-mono text-cyan-400">Local</span>
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-50 tracking-tight">
            {probeClock.main}
          </div>
          <div className="mt-1.5 flex items-center justify-between text-xs font-mono tabular-nums text-slate-400">
            <span>{probeClock.sub}</span>
            <span className={statusMeta.color}>
              {statusMeta.glyph} {telemetry.isValid ? 'Fluxo Ativo' : 'Congelado'}
            </span>
          </div>
        </div>

        <div className="bg-[#070B0A] border border-slate-800 rounded-lg p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Tempo na Terra / Infinito (t)</span>
            <span className="font-mono text-amber-400">Coordenado</span>
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-amber-300 tracking-tight">
            {earthClock.main}
          </div>
          <div className="mt-1.5 flex items-center justify-between text-xs font-mono tabular-nums text-slate-400">
            <span>{earthClock.sub}</span>
            <span>
              {telemetry.isValid
                ? `1 s local = ${formatDurationPt(telemetry.inverseDilation)}`
                : '∞ na Terra'}
            </span>
          </div>
        </div>

        <div className="bg-[#070B0A] border border-slate-800 rounded-lg p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Fator de Dilatação (dτ / dt)</span>
            <span className="font-mono text-slate-400">Taxa Relativa</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono tabular-nums text-2xl font-semibold text-slate-50">
              {telemetry.timeDilationFactor.toFixed(
                telemetry.timeDilationFactor < 0.01 ? 6 : 4
              )}
            </span>
            <span className="text-xs font-mono text-slate-400">
              ({dilationPercent.toFixed(2)}%)
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-xs font-mono tabular-nums text-slate-400">
            <span>
              dt/dτ ={' '}
              {Number.isFinite(telemetry.inverseDilation)
                ? telemetry.inverseDilation < 1e4
                  ? telemetry.inverseDilation.toFixed(3) + '×'
                  : telemetry.inverseDilation.toExponential(2) + '×'
                : '∞'}
            </span>
            <span className={statusMeta.color}>
              {statusMeta.glyph} {telemetry.statusLabel.split('(')[0].trim()}
            </span>
          </div>
        </div>

        <div className="bg-[#070B0A] border border-slate-800 rounded-lg p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Desvio Espectral (z) · Maré (2 m)</span>
            <span className="font-mono text-slate-400">532 nm →</span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono tabular-nums text-2xl font-semibold text-slate-50">
              {Number.isFinite(telemetry.redshiftZ)
                ? telemetry.redshiftZ < 100
                  ? telemetry.redshiftZ.toFixed(3)
                  : telemetry.redshiftZ.toExponential(2)
                : '∞'}
            </span>
            <span className="text-xs font-mono text-amber-300">
              {laser.value} ({laser.band})
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-xs font-mono tabular-nums text-slate-400">
            <span>
              Δg ={' '}
              {telemetry.tidalGradientEarthG < 1000
                ? `${telemetry.tidalGradientEarthG.toFixed(2)} g`
                : `${telemetry.tidalGradientEarthG.toExponential(2)} g`}
            </span>
            <span className={tidalMeta.color}>
              {tidalMeta.glyph} {tidalMeta.label.split(' ')[0]}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
