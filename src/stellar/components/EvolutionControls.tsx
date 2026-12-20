import { localeTag } from '../../i18n/i18n.ts';
import React from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
} from 'lucide-react';
import {
  ALL_PHASES,
  STAR_PRESETS,
  type PhaseId,
  type PhaseMetrics,
} from '../data/stellarPhysics.ts';

interface EvolutionControlsProps {
  initialMass: number;
  onMassChange: (mass: number) => void;
  regimeLabel: string;
  fateSummary: string;
  pathway: PhaseId[];
  currentPhaseIndex: number;
  onSelectPhaseIndex: (idx: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onReset: () => void;
  metrics: PhaseMetrics;
}

export const EvolutionControls: React.FC<EvolutionControlsProps> = ({
  initialMass,
  onMassChange,
  regimeLabel,
  fateSummary,
  pathway,
  currentPhaseIndex,
  onSelectPhaseIndex,
  isPlaying,
  onTogglePlay,
  onReset,
  metrics,
}) => {
  const sliderFromMass = (m: number): number => {
    const minLog = Math.log(0.08);
    const maxLog = Math.log(40);
    return ((Math.log(m) - minLog) / (maxLog - minLog)) * 100;
  };

  const massFromSlider = (val: number): number => {
    const minLog = Math.log(0.08);
    const maxLog = Math.log(40);
    const raw = Math.exp(minLog + (val / 100) * (maxLog - minLog));
    return raw < 1 ? Number(raw.toFixed(2)) : Number(raw.toFixed(1));
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Mass Control & Stellar Regime Card */}
      <div className="border border-slate-800/90 bg-[#0A0A0A] rounded-xl p-5">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="stellar-mass-slider" className="text-sm font-semibold text-slate-100">
            Massa Inicial da Estrela
          </label>
          <span className="font-mono text-2xl font-bold text-amber-400 tabular-nums">
            {initialMass < 1 ? initialMass.toFixed(2).replace('.', ',') : initialMass.toFixed(1).replace('.', ',')}{' '}
            <span className="text-xs font-normal text-slate-400">M☉</span>
          </span>
        </div>

        <div className="mt-3">
          <input
            id="stellar-mass-slider"
            type="range"
            min={0}
            max={100}
            step={0.5}
            value={sliderFromMass(initialMass)}
            onChange={(e) => onMassChange(massFromSlider(Number(e.target.value)))}
            className="stellar-slider w-full"
          />
          <div className="flex justify-between text-[11px] font-mono text-slate-500 mt-1 tabular-nums">
            <span>0,08 M☉</span>
            <span>0,5 M☉</span>
            <span>1,0 M☉ (Sol)</span>
            <span>8 M☉</span>
            <span>40 M☉</span>
          </div>
        </div>

        {/* Presets */}
        <div className="mt-4 pt-4 border-t border-slate-800/80">
          <div className="text-xs text-slate-400 mb-2">Modelos rápidos de referência:</div>
          <div className="grid grid-cols-2 gap-2">
            {STAR_PRESETS.map((preset) => {
              const isSelected = Math.abs(initialMass - preset.massSolar) < 0.03;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onMassChange(preset.massSolar)}
                  className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-800 border-amber-500/70 text-slate-100'
                      : 'bg-[#060606] border-slate-800 text-slate-300 hover:border-slate-700 hover:text-slate-100'
                  }`}
                >
                  <div className="text-xs font-semibold truncate">{preset.name}</div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                    {preset.massSolar.toString().replace('.', ',')} M☉ · {preset.regimeLabel}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 pt-3.5 border-t border-slate-800/80">
          <div className="text-xs font-medium text-sky-400">{regimeLabel}</div>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed">{fateSummary}</p>
        </div>
      </div>

      {/* Playback & Phase Stepper */}
      <div className="border border-slate-800/90 bg-[#0A0A0A] rounded-xl p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-sm font-semibold text-slate-100">Linha do Tempo Evolutiva</span>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            Fase {currentPhaseIndex + 1} de {pathway.length}
          </span>
        </div>

        {/* Transport Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectPhaseIndex(Math.max(0, currentPhaseIndex - 1))}
            disabled={currentPhaseIndex === 0}
            aria-label="Fase anterior"
            className="flex items-center justify-center w-10 h-10 rounded-lg border border-slate-800 bg-[#060606] text-slate-200 hover:border-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            className="flex-1 flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? 'Pausar Evolução' : 'Avançar Evolução'}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectPhaseIndex(Math.min(pathway.length - 1, currentPhaseIndex + 1))}
            disabled={currentPhaseIndex === pathway.length - 1}
            aria-label="Próxima fase"
            className="flex items-center justify-center w-10 h-10 rounded-lg border border-slate-800 bg-[#060606] text-slate-200 hover:border-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onReset}
            aria-label="Reiniciar ciclo"
            title="Reiniciar do início"
            className="flex items-center justify-center w-10 h-10 rounded-lg border border-slate-800 bg-[#060606] text-slate-300 hover:text-slate-100 hover:border-slate-700 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Clickable Phase Steps List */}
        <div className="mt-4 flex flex-col gap-1.5">
          {pathway.map((pId, idx) => {
            const def = ALL_PHASES[pId];
            const isActive = idx === currentPhaseIndex;
            const isPast = idx < currentPhaseIndex;
            return (
              <button
                key={`${pId}-${idx}`}
                type="button"
                onClick={() => onSelectPhaseIndex(idx)}
                className={`flex items-center justify-between gap-3 px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-slate-800/90 border-amber-500/70 text-slate-100'
                    : isPast
                      ? 'bg-[#0E0E0E] border-slate-800/80 text-slate-300 hover:border-slate-700'
                      : 'bg-[#060606] border-slate-800/60 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`font-mono text-xs tabular-nums shrink-0 ${
                      isActive ? 'text-amber-400 font-semibold' : 'text-slate-500'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="text-xs font-medium truncate">{def.shortTitle}</span>
                </div>
                <span className="text-[11px] font-mono text-slate-500 shrink-0">
                  {isActive ? 'Atual' : isPast ? 'Concluída' : 'Futura'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Telemetry & Force Equilibrium */}
      <div className="border border-slate-800/90 bg-[#0A0A0A] rounded-xl p-5">
        <div className="text-sm font-semibold text-slate-100 mb-3">
          Telemetria Física & Balanço de Forças
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="bg-[#060606] border border-slate-800/80 rounded-lg p-3">
            <div className="text-slate-400">Temp. Central</div>
            <div className="font-mono text-base font-semibold text-slate-100 mt-0.5 tabular-nums">
              {metrics.coreTempMK >= 1000
                ? `${(metrics.coreTempMK / 1000).toFixed(1).replace('.', ',')} GK`
                : metrics.coreTempMK >= 0.01
                  ? `${metrics.coreTempMK.toLocaleString(localeTag())} MK`
                  : '< 0,001 MK'}
            </div>
          </div>
          <div className="bg-[#060606] border border-slate-800/80 rounded-lg p-3">
            <div className="text-slate-400">Luminosidade</div>
            <div className="font-mono text-base font-semibold text-slate-100 mt-0.5 tabular-nums">
              {metrics.luminositySolar >= 1000
                ? `${metrics.luminositySolar.toExponential(1)} L☉`
                : `${metrics.luminositySolar} L☉`}
            </div>
          </div>
          <div className="bg-[#060606] border border-slate-800/80 rounded-lg p-3">
            <div className="text-slate-400">Massa Atual</div>
            <div className="font-mono text-base font-semibold text-slate-100 mt-0.5 tabular-nums">
              {metrics.massSolar.toString().replace('.', ',')} M☉
            </div>
          </div>
          <div className="bg-[#060606] border border-slate-800/80 rounded-lg p-3">
            <div className="text-slate-400">Duração Estimada</div>
            <div className="font-mono text-xs font-semibold text-amber-400 mt-1 tabular-nums leading-snug">
              {metrics.durationLabel}
            </div>
          </div>
        </div>

        {/* Hydrostatic Equilibrium Bar */}
        <div className="mt-4 pt-3.5 border-t border-slate-800/80">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-slate-400">Gravidade vs. Pressão Interna</span>
            <span className="font-mono text-sky-400">{metrics.gravityVsPressure.stateLabel}</span>
          </div>
          <div className="h-2.5 w-full rounded-full overflow-hidden bg-slate-900 border border-slate-800 flex">
            <div
              className="bg-rose-500/85 h-full transition-all duration-300"
              style={{ width: `${metrics.gravityVsPressure.gravity}%` }}
              title={`Gravidade: ${metrics.gravityVsPressure.gravity}%`}
            />
            <div
              className="bg-amber-400 h-full transition-all duration-300"
              style={{ width: `${metrics.gravityVsPressure.thermalRadiation}%` }}
              title={`Pressão Térmica/Radiação: ${metrics.gravityVsPressure.thermalRadiation}%`}
            />
            <div
              className="bg-sky-400 h-full transition-all duration-300"
              style={{ width: `${metrics.gravityVsPressure.quantumDegeneracy}%` }}
              title={`Degenerescência Quântica: ${metrics.gravityVsPressure.quantumDegeneracy}%`}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-[11px] font-mono text-slate-400 tabular-nums">
            <span>Gravidade {metrics.gravityVsPressure.gravity}%</span>
            <span>Térmica/Rad. {metrics.gravityVsPressure.thermalRadiation}%</span>
            <span>Quântica {metrics.gravityVsPressure.quantumDegeneracy}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
