import React from 'react';
import {
  BLACK_HOLE_PRESETS,
  BlackHolePreset,
  ProbeMode,
  RelativisticTelemetry,
  formatDistancePt,
  formatMassSolarPt,
} from '../physics/relativity.ts';

interface Vec3Pos {
  x: number;
  y: number;
  z: number;
}

interface ControlPanelProps {
  activePresetId: string;
  massSolar: number;
  spin: number;
  radiusRs: number;
  probePosRs: Vec3Pos;
  mode: ProbeMode;
  timeScale: number;
  telemetry: RelativisticTelemetry;
  onSelectPreset: (preset: BlackHolePreset) => void;
  onChangeMass: (massSolar: number) => void;
  onChangeSpin: (spin: number) => void;
  onChangeRadiusRs: (radiusRs: number) => void;
  onChangeProbePosRs: (pos: Vec3Pos) => void;
  onChangeMode: (mode: ProbeMode) => void;
  onChangeTimeScale: (scale: number) => void;
}

const TIME_SCALES = [
  { label: '1×', value: 1 },
  { label: '60×', value: 60 },
  { label: '1 h/s', value: 3600 },
  { label: '1 d/s', value: 86400 },
  { label: '1 ano/s', value: 365.25 * 86400 },
];

export const ControlPanel: React.FC<ControlPanelProps> = ({
  activePresetId,
  massSolar,
  spin,
  radiusRs,
  probePosRs,
  mode,
  timeScale,
  telemetry,
  onSelectPreset,
  onChangeMass,
  onChangeSpin,
  onChangeRadiusRs,
  onChangeProbePosRs,
  onChangeMode,
  onChangeTimeScale,
}) => {
  const logMass = Math.log10(Math.max(3, massSolar));
  const boundaryRs = mode === 'circular_orbit' ? telemetry.rPhotonRs : telemetry.rPlusRs;

  const deltaRs = Math.max(1e-6, radiusRs - boundaryRs);
  const logDeltaMin = -6;
  const logDeltaMax = Math.log10(11.0);
  const logDeltaVal = Math.max(logDeltaMin, Math.min(logDeltaMax, Math.log10(deltaRs)));

  const handleLogDeltaChange = (nextLogDelta: number) => {
    const nextDelta = Math.pow(10, nextLogDelta);
    const nextRadius = boundaryRs + nextDelta;
    onChangeRadiusRs(nextRadius);
  };

  const quickProximityTargets = [
    { label: 'ISCO', value: telemetry.rIscoRs },
    { label: '+0,1 r_s', value: boundaryRs + 0.1 },
    { label: '+0,01 r_s', value: boundaryRs + 0.01 },
    { label: '+10⁻⁵ r_s', value: boundaryRs + 1e-5 },
  ];

  return (
    <aside className="bg-[#070B0A] border border-slate-800 rounded-lg p-5 flex flex-col gap-6">
      <div>
        <div className="flex items-baseline justify-between mb-2.5">
          <h2 className="text-sm font-semibold text-slate-100">
            Perfis Astrofísicos
          </h2>
          <span className="text-xs font-mono text-slate-400">
            {activePresetId === 'custom' ? 'Personalizado' : 'Catálogo'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {BLACK_HOLE_PRESETS.map((preset) => {
            const isActive = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={`text-left px-3 py-2 rounded border transition-colors cursor-pointer ${
                  isActive
                    ? 'border-amber-500/60 bg-amber-500/10 text-amber-100'
                    : 'border-slate-800 bg-[#0E131F] text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                <div className="text-xs font-semibold truncate">{preset.name}</div>
                <div className="text-[11px] font-mono tabular-nums text-slate-400 truncate mt-0.5">
                  {formatMassSolarPt(preset.massSolar)} · a* {preset.spin.toFixed(2)}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <hr className="border-slate-800/80" />

      <div>
        <div className="flex items-baseline justify-between mb-2">
          <label className="text-sm font-semibold text-slate-100">
            Regime da Sonda
          </label>
          <span className="text-xs font-mono text-slate-400">
            {mode === 'circular_orbit'
              ? 'Geodésica'
              : mode === 'free_3d'
              ? 'Piloto Livre'
              : 'ZAMO / Impulso'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 bg-[#030605] border border-slate-800 rounded-md">
          <button
            type="button"
            onClick={() => onChangeMode('free_3d')}
            className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'free_3d'
                ? 'bg-slate-800 text-emerald-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Livre 3D
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('stationary')}
            className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'stationary'
                ? 'bg-slate-800 text-amber-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Pairando
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('circular_orbit')}
            className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'circular_orbit'
                ? 'bg-slate-800 text-cyan-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Órbita
          </button>
        </div>

        <p className="text-xs text-slate-400 mt-2 leading-relaxed">
          {mode === 'circular_orbit'
            ? 'Órbita em queda livre; arraste ou use WASD+Q/E para mudar raio e plano.'
            : mode === 'free_3d'
            ? 'Mova livremente em X, Y e Z pelo mouse, teclas WASD + Q/E ou controles abaixo.'
            : 'Sonda mantida estacionária no ponto 3D escolhido contra a gravidade.'}
        </p>
      </div>

      <hr className="border-slate-800/80" />

      <div>
        <div className="flex items-baseline justify-between mb-1.5">
          <label htmlFor="radial-proximity-slider" className="text-sm font-semibold text-slate-100">
            Distância Radial (r)
          </label>
          <span className="text-xs font-mono tabular-nums text-amber-300">
            {radiusRs.toFixed(radiusRs - boundaryRs < 0.001 ? 6 : 4)} r_s
          </span>
        </div>

        <input
          id="radial-proximity-slider"
          type="range"
          min={logDeltaMin}
          max={logDeltaMax}
          step={0.01}
          value={logDeltaVal}
          onChange={(e) => handleLogDeltaChange(parseFloat(e.target.value))}
          className="w-full precision-slider"
        />

        <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500 mt-1">
          <span>Limite ({boundaryRs.toFixed(3)} r_s)</span>
          <span>Δ = {deltaRs < 0.001 ? deltaRs.toExponential(1) : deltaRs.toFixed(3)} r_s</span>
          <span>+11 r_s</span>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs font-mono tabular-nums bg-[#030605] border border-slate-800/90 rounded px-3 py-2">
          <div>
            <div className="text-[11px] text-slate-500">Raio Físico</div>
            <div className="text-slate-200 mt-0.5">{formatDistancePt(telemetry.radiusMeters)}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Altitude s/ r₊</div>
            <div className="text-slate-200 mt-0.5">
              {formatDistancePt(telemetry.altitudeAboveHorizonMeters)}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 mt-2.5">
          {quickProximityTargets.map((target) => (
            <button
              key={target.label}
              type="button"
              onClick={() => onChangeRadiusRs(target.value)}
              className="px-2 py-1 text-[11px] font-mono rounded border border-slate-800 bg-[#0E131F] text-slate-300 hover:border-amber-500/50 hover:text-amber-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {target.label}
            </button>
          ))}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-800/70 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">
              Posição 3D (X, Y, Z)
            </span>
            <button
              type="button"
              onClick={() =>
                onChangeProbePosRs({
                  x: probePosRs.x,
                  y: 0,
                  z: probePosRs.z,
                })
              }
              className="text-[11px] font-mono text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
            >
              Nivelar Y=0
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { axis: 'x', label: 'X' },
                { axis: 'y', label: 'Y (Alt.)' },
                { axis: 'z', label: 'Z' },
              ] as const
            ).map(({ axis, label }) => (
              <div key={axis} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span className="text-slate-400">{label}</span>
                  <span className="text-slate-200">{probePosRs[axis].toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={-8}
                  max={8}
                  step={0.05}
                  value={Math.max(-8, Math.min(8, probePosRs[axis]))}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    const next = { ...probePosRs, [axis]: val };
                    if (Math.hypot(next.x, next.y, next.z) < 0.08) {
                      next[axis] = val >= 0 ? 0.1 : -0.1;
                    }
                    onChangeProbePosRs(next);
                  }}
                  aria-label={`Coordenada ${label}`}
                  className="w-full precision-slider"
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      <hr className="border-slate-800/80" />

      <div className="flex flex-col gap-4">
        <div>
          <div className="flex items-baseline justify-between mb-1.5">
            <label htmlFor="mass-slider" className="text-sm font-semibold text-slate-100">
              Massa (M)
            </label>
            <span className="text-xs font-mono tabular-nums text-slate-200">
              {formatMassSolarPt(massSolar)}
            </span>
          </div>
          <input
            id="mass-slider"
            type="range"
            min={0.5}
            max={10.2}
            step={0.02}
            value={logMass}
            onChange={(e) => onChangeMass(Math.pow(10, parseFloat(e.target.value)))}
            className="w-full precision-slider"
          />
          <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500 mt-1">
            <span>3 M☉</span>
            <span>r_s = {formatDistancePt(telemetry.rsMeters)}</span>
            <span>10¹⁰ M☉</span>
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between mb-1.5">
            <label htmlFor="spin-slider" className="text-sm font-semibold text-slate-100">
              Spin de Kerr (a*)
            </label>
            <span className="text-xs font-mono tabular-nums text-cyan-300">
              {spin.toFixed(3)}
            </span>
          </div>
          <input
            id="spin-slider"
            type="range"
            min={0}
            max={0.998}
            step={0.002}
            value={spin}
            onChange={(e) => onChangeSpin(parseFloat(e.target.value))}
            className="w-full precision-slider"
          />
          <div className="flex justify-between text-[11px] font-mono text-slate-500 mt-1">
            <span>0.000 (Schwarzschild)</span>
            <span>0.998 (Extremo)</span>
          </div>
        </div>
      </div>

      <hr className="border-slate-800/80" />

      <div>
        <div className="flex items-baseline justify-between mb-2">
          <span className="text-sm font-semibold text-slate-100">
            Taxa do Relógio Local
          </span>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            Passo de τ
          </span>
        </div>

        <div className="grid grid-cols-5 gap-1">
          {TIME_SCALES.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onChangeTimeScale(item.value)}
              className={`py-1.5 text-[11px] font-mono rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                Math.abs(timeScale - item.value) < 1e-6
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                  : 'border-slate-800 bg-[#0E131F] text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
};
