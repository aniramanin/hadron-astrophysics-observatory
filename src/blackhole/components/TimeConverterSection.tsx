import { localeTag } from '../../i18n/i18n.ts';
import React, { useState } from 'react';
import {
  BLACK_HOLE_PRESETS,
  ProbeMode,
  RelativisticTelemetry,
  SECONDS_PER_YEAR,
  computeRelativisticTelemetry,
  formatDistancePt,
  formatDurationPt,
  formatMassSolarPt,
} from '../physics/relativity.ts';

interface TimeConverterSectionProps {
  massSolar: number;
  spin: number;
  radiusRs: number;
  mode: ProbeMode;
  telemetry: RelativisticTelemetry;
}

type DurationUnit = 'seconds' | 'minutes' | 'hours' | 'days' | 'years';

const UNIT_MULTIPLIERS: Record<DurationUnit, { label: string; sec: number }> = {
  seconds: { label: 'segundos', sec: 1 },
  minutes: { label: 'minutos', sec: 60 },
  hours: { label: 'horas', sec: 3600 },
  days: { label: 'dias', sec: 86400 },
  years: { label: 'anos', sec: SECONDS_PER_YEAR },
};

export const TimeConverterSection: React.FC<TimeConverterSectionProps> = ({
  radiusRs,
  mode,
  telemetry,
}) => {
  const [probeDuration, setProbeDuration] = useState<string>('1');
  const [unit, setUnit] = useState<DurationUnit>('hours');

  const numericDuration = Math.max(0, parseFloat(probeDuration) || 0);
  const probeSeconds = numericDuration * UNIT_MULTIPLIERS[unit].sec;
  const earthSeconds = telemetry.isValid
    ? probeSeconds * telemetry.inverseDilation
    : Infinity;

  const earthYears = earthSeconds / SECONDS_PER_YEAR;
  const ageDifferenceSec = Number.isFinite(earthSeconds)
    ? Math.max(0, earthSeconds - probeSeconds)
    : Infinity;

  return (
    <section
      id="bh-comparador"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5"
    >
      <div className="lg:col-span-5 bg-[#070B0A] border border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Calculadora de Tempo Decorrente
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Converta qualquer intervalo medido pelo relógio da sonda para o tempo observado na Terra.
          </p>

          <div className="mt-4 flex flex-col gap-3">
            <label className="text-xs font-medium text-slate-300">
              Permanência na Sonda (τ) em {radiusRs.toFixed(4)} r_s
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min="0"
                step="any"
                value={probeDuration}
                onChange={(e) => setProbeDuration(e.target.value)}
                aria-label="Duração na sonda"
                className="w-32 px-3 py-2 bg-[#030605] border border-slate-700 rounded text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-500"
              />
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as DurationUnit)}
                aria-label="Unidade de tempo"
                className="flex-1 px-3 py-2 bg-[#030605] border border-slate-700 rounded text-sm text-slate-100 focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                {Object.entries(UNIT_MULTIPLIERS).map(([key, item]) => (
                  <option key={key} value={key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="bg-[#030605] border border-slate-800 rounded p-4 flex flex-col gap-2">
          <div className="text-xs text-slate-400">
            Tempo transcorrido na Terra (t)
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-amber-300">
            {formatDurationPt(earthSeconds)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs font-mono tabular-nums text-slate-400">
            <span>
              Diferença etária:{' '}
              <strong className="text-slate-200">
                +{formatDurationPt(ageDifferenceSec)}
              </strong>
            </span>
            {Number.isFinite(earthYears) && earthYears >= 0.01 && (
              <span>({earthYears.toLocaleString(localeTag(), { maximumFractionDigits: 2 })} anos)</span>
            )}
          </div>
        </div>
      </div>

      <div className="lg:col-span-7 bg-[#070B0A] border border-slate-800 rounded-lg p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-100">
            Parâmetros Físicos e Comparativo de Objetos
          </h2>
          <span className="text-xs font-mono text-slate-400">
            Proporcionalidade em r = {radiusRs.toFixed(3)} r_s
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums bg-[#030605] border border-slate-800 rounded p-3">
          <div>
            <div className="text-slate-500">Vel. de Escape</div>
            <div className="text-slate-100 text-sm font-semibold mt-0.5">
              {(telemetry.escapeVelocityC * 100).toFixed(2)}% c
            </div>
          </div>
          <div>
            <div className="text-slate-500">
              {mode === 'circular_orbit' ? 'Vel. Orbital' : 'Impulso Pairamento'}
            </div>
            <div className="text-cyan-300 text-sm font-semibold mt-0.5">
              {mode === 'circular_orbit'
                ? `${(telemetry.orbitalVelocityC * 100).toFixed(2)}% c`
                : Number.isFinite(telemetry.hoverAccelerationG)
                ? telemetry.hoverAccelerationG < 1e4
                  ? `${telemetry.hoverAccelerationG.toFixed(1)} g`
                  : `${telemetry.hoverAccelerationG.toExponential(2)} g`
                : '∞'}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Período Orbital</div>
            <div className="text-slate-100 text-sm font-semibold mt-0.5">
              {mode === 'circular_orbit' && Number.isFinite(telemetry.orbitalPeriodCoordSec)
                ? formatDurationPt(telemetry.orbitalPeriodCoordSec)
                : '—'}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Horizonte (r₊)</div>
            <div className="text-slate-100 text-sm font-semibold mt-0.5">
              {formatDistancePt(telemetry.rPlusMeters)}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-mono">
                <th className="py-2 pr-3 font-medium">Objeto</th>
                <th className="py-2 px-3 font-medium">Massa</th>
                <th className="py-2 px-3 font-medium">Raio r_s</th>
                <th className="py-2 px-3 font-medium">1 h local (órbita +0,01 r_s)</th>
                <th className="py-2 pl-3 font-medium text-right">Maré (2 m)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
              {BLACK_HOLE_PRESETS.map((p) => {
                const refPhoton = computeRelativisticTelemetry(p.massSolar, p.spin, 10, 'circular_orbit').rPhotonRs;
                const sample = computeRelativisticTelemetry(
                  p.massSolar,
                  p.spin,
                  refPhoton + 0.01,
                  'circular_orbit'
                );
                return (
                  <tr key={p.id} className="text-slate-300 hover:bg-slate-800/30">
                    <td className="py-2.5 pr-3 font-sans font-medium text-slate-100 whitespace-nowrap">
                      {p.name}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {formatMassSolarPt(p.massSolar)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {formatDistancePt(sample.rsMeters)}
                    </td>
                    <td className="py-2.5 px-3 text-amber-300 whitespace-nowrap">
                      {formatDurationPt(3600 * sample.inverseDilation)}
                    </td>
                    <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                      {sample.tidalGradientEarthG < 1
                        ? `${sample.tidalGradientEarthG.toExponential(1)} g`
                        : sample.tidalGradientEarthG < 1000
                        ? `${sample.tidalGradientEarthG.toFixed(1)} g`
                        : `${sample.tidalGradientEarthG.toExponential(1)} g`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
