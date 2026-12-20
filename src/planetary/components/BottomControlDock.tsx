import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  Sparkles,
  Sun,
  Tag,
} from 'lucide-react';
import {
  CELESTIAL_BODIES,
  ScaleMode,
  SPEED_PRESETS,
} from '../data/solarSystemData.ts';
import { SimulationSettings } from './SolarSystemViewport.tsx';

interface BottomControlDockProps {
  selectedBodyId: string;
  onSelectBody: (id: string) => void;
  settings: SimulationSettings;
  onUpdateSettings: (patch: Partial<SimulationSettings>) => void;
  onResetEpoch: () => void;
  onRecenterCamera: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export function BottomControlDock({
  selectedBodyId,
  onSelectBody,
  settings,
  onUpdateSettings,
  onResetEpoch,
  onRecenterCamera,
  isCollapsed,
  onToggleCollapse,
}: BottomControlDockProps) {
  return (
    <>
      {isCollapsed && (
        <button
          type="button"
          onClick={onToggleCollapse}
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap border bg-[#070B0A]/95 border-slate-700 text-slate-200 hover:text-white shadow-xl transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400"
        >
          <ChevronUp className="w-3.5 h-3.5" />
          <span>Mostrar controles (H)</span>
        </button>
      )}

      <div
        className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(980px,95%)] transition-transform duration-300 ease-out ${
          isCollapsed
            ? 'translate-y-[calc(100%+24px)] pointer-events-none'
            : 'translate-y-0'
        }`}
      >
        <div className="flex justify-center mb-1.5">
          <button
            type="button"
            onClick={onToggleCollapse}
            className="flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-medium whitespace-nowrap border bg-[#070B0A]/95 border-slate-800 text-slate-400 hover:text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400"
          >
            <ChevronDown className="w-3.5 h-3.5" />
            <span>Ocultar controles (H)</span>
          </button>
        </div>

        <div className="rounded-xl bg-[#070B0A]/95 border border-slate-800 shadow-2xl p-2.5 space-y-2">
          <div
            className="flex items-center gap-1 overflow-x-auto pb-0.5"
            role="tablist"
            aria-label="Selecionar astro"
          >
            {CELESTIAL_BODIES.map((body) => {
              const active = body.id === selectedBodyId;
              return (
                <button
                  key={body.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectBody(body.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400 ${
                    active
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70 border border-transparent'
                  }`}
                >
                  <span
                    className="inline-block w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: body.accentColor }}
                  />
                  <span>{body.name}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => onUpdateSettings({ isPlaying: !settings.isPlaying })}
                aria-label={settings.isPlaying ? 'Pausar simulação' : 'Retomar simulação'}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                {settings.isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Iniciar</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ direction: settings.direction === 1 ? -1 : 1 })
                }
                title="Inverter direção do tempo"
                className="px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium whitespace-nowrap shrink-0 border border-slate-800 bg-[#050908] text-slate-300 hover:text-white hover:border-slate-700 transition-colors"
              >
                {settings.direction === 1 ? '+ Avanço' : '− Reverso'}
              </button>

              <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#050908] border border-slate-800/90">
                {SPEED_PRESETS.map((preset) => {
                  const isSelected =
                    Math.abs(settings.daysPerSecond - preset.daysPerSecond) < 1e-7;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onUpdateSettings({ daysPerSecond: preset.daysPerSecond })}
                      className={`px-2 py-1 rounded-md text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                        isSelected
                          ? 'bg-slate-800 text-amber-300 font-medium'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                onClick={() => onUpdateSettings({ showOrbits: !settings.showOrbits })}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  settings.showOrbits
                    ? 'border-sky-500/40 bg-sky-500/10 text-sky-300'
                    : 'border-slate-800 bg-[#050908] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Orbit className="w-3.5 h-3.5" />
                <span>Órbitas</span>
              </button>

              <button
                type="button"
                onClick={() => onUpdateSettings({ showLabels: !settings.showLabels })}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  settings.showLabels
                    ? 'border-sky-500/40 bg-sky-500/10 text-sky-300'
                    : 'border-slate-800 bg-[#050908] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Rótulos</span>
              </button>

              <button
                type="button"
                onClick={() => onUpdateSettings({ showBelts: !settings.showBelts })}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  settings.showBelts
                    ? 'border-sky-500/40 bg-sky-500/10 text-sky-300'
                    : 'border-slate-800 bg-[#050908] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Cinturões</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    scaleMode:
                      settings.scaleMode === 'didactic'
                        ? ('realistic' as ScaleMode)
                        : ('didactic' as ScaleMode),
                  })
                }
                title="Alternar entre escala didática e proporções astronômicas reais"
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  settings.scaleMode === 'realistic'
                    ? 'border-amber-500/45 bg-amber-500/15 text-amber-300'
                    : 'border-slate-800 bg-[#050908] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Ruler className="w-3.5 h-3.5" />
                <span>
                  {settings.scaleMode === 'didactic' ? 'Escala Didática' : 'Escala Real'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onUpdateSettings({ ambientBoost: !settings.ambientBoost })}
                title="Alternar iluminação realista de alto contraste vs luz ambiente elevada"
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  settings.ambientBoost
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                    : 'border-slate-800 bg-[#050908] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Luz</span>
              </button>

              <button
                type="button"
                onClick={onRecenterCamera}
                title="Reenquadrar astro selecionado (F)"
                className="p-1.5 rounded-lg border border-slate-800 bg-[#050908] text-slate-300 hover:text-white hover:border-slate-700 transition-colors"
              >
                <Crosshair className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={onResetEpoch}
                title="Redefinir data para hoje"
                className="p-1.5 rounded-lg border border-slate-800 bg-[#050908] text-slate-300 hover:text-white hover:border-slate-700 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
