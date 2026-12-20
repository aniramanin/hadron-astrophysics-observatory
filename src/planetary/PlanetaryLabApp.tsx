import { localeTag } from '../i18n/i18n.ts';
import { HelpCircle, Info, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BottomControlDock } from './components/BottomControlDock.tsx';
import {
  LiveTelemetry,
  SimulationSettings,
  SolarSystemViewport,
} from './components/SolarSystemViewport.tsx';
import { TelemetryDrawer } from './components/TelemetryDrawer.tsx';
import { CELESTIAL_BODIES, SPEED_PRESETS } from './data/solarSystemData.ts';

const dateFormatter = () => new Intl.DateTimeFormat(localeTag(), {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});

export default function PlanetaryLabApp() {
  const [selectedBodyId, setSelectedBodyId] = useState<string>('sun');
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [isDockCollapsed, setIsDockCollapsed] = useState<boolean>(false);
  const [showHelp, setShowHelp] = useState<boolean>(false);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [flyToSignal, setFlyToSignal] = useState<number>(0);

  const [settings, setSettings] = useState<SimulationSettings>({
    isPlaying: true,
    daysPerSecond: SPEED_PRESETS[2].daysPerSecond,
    direction: 1,
    scaleMode: 'didactic',
    showOrbits: true,
    showLabels: true,
    showBelts: true,
    ambientBoost: false,
  });

  const [telemetry, setTelemetry] = useState<LiveTelemetry>({
    simDateMs: Date.now(),
    selectedBodyDistanceAU: 0,
    selectedBodySpeedKms: 0,
  });

  const selectedBody = useMemo(
    () => CELESTIAL_BODIES.find((b) => b.id === selectedBodyId) ?? CELESTIAL_BODIES[0],
    [selectedBodyId]
  );

  const handleSelectBody = useCallback((id: string) => {
    setSelectedBodyId(id);
    setIsDrawerOpen(true);
    setFlyToSignal((s) => s + 1);
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<SimulationSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetEpoch = useCallback(() => {
    setResetSignal((s) => s + 1);
  }, []);

  const handleRecenterCamera = useCallback(() => {
    setFlyToSignal((s) => s + 1);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setSettings((prev) => ({ ...prev, isPlaying: !prev.isPlaying }));
      } else if (e.key === 'h' || e.key === 'H') {
        setIsDockCollapsed((prev) => !prev);
      } else if (e.key === 'f' || e.key === 'F') {
        setFlyToSignal((s) => s + 1);
      } else if (e.key === 'Escape') {
        setIsDrawerOpen(false);
        setShowHelp(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="planetary-lab-root relative w-full h-full min-h-[600px] overflow-hidden bg-[#070707] text-slate-100 select-none">
      <SolarSystemViewport
        selectedBodyId={selectedBodyId}
        onSelectBody={handleSelectBody}
        settings={settings}
        resetSignal={resetSignal}
        flyToSignal={flyToSignal}
        onTelemetryUpdate={setTelemetry}
      />

      <header className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between gap-4 px-5 h-12 bg-[#0A0A0A]/90 border-b border-slate-800/80">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-display text-sm sm:text-base font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
            Sistema Solar
          </h1>
          <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap">
            Simulação Kepleriana J2000
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-200 whitespace-nowrap">
          <span>{dateFormatter().format(new Date(telemetry.simDateMs))} UTC</span>
          <span className="hidden md:inline text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="hidden md:inline text-slate-400">
            {settings.scaleMode === 'didactic' ? 'Escala Didática' : 'Escala Real'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsDrawerOpen((prev) => !prev)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
              isDrawerOpen
                ? 'border-amber-500/45 bg-amber-500/15 text-amber-300'
                : 'border-slate-800 bg-[#080808] text-slate-200 hover:border-slate-700'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Dados: {selectedBody.name}</span>
            <span className="sm:hidden">Dados</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHelp((prev) => !prev)}
            aria-label="Ajuda e atalhos de teclado"
            className="p-1.5 rounded-lg border border-slate-800 bg-[#080808] text-slate-300 hover:text-white hover:border-slate-700 transition-colors"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </header>

      <TelemetryDrawer
        body={selectedBody}
        telemetry={telemetry}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onFocusCamera={handleRecenterCamera}
      />

      {showHelp && (
        <div className="absolute top-14 right-4 z-30 w-72 rounded-xl bg-[#0A0A0A] border border-slate-800 shadow-2xl p-4 text-xs text-slate-300 space-y-2.5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="font-display font-semibold text-sm text-white">
              Navegação e Atalhos
            </span>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="text-slate-400 hover:text-white"
              aria-label="Fechar ajuda"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between">
              <span className="text-slate-400">Orbitar câmera</span>
              <span className="font-mono text-slate-200">Arrastar botão esq.</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Mover alvo (pan)</span>
              <span className="font-mono text-slate-200">Arrastar botão dir.</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Aproximar / Afastar</span>
              <span className="font-mono text-slate-200">Roda do mouse</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Selecionar astro</span>
              <span className="font-mono text-slate-200">Clique no planeta</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Pausar / Retomar</span>
              <span className="font-mono text-slate-200">Espaço</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Centralizar astro</span>
              <span className="font-mono text-slate-200">F</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Modo Cinema (ocultar)</span>
              <span className="font-mono text-slate-200">H</span>
            </div>
          </div>
        </div>
      )}

      <BottomControlDock
        selectedBodyId={selectedBodyId}
        onSelectBody={handleSelectBody}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onResetEpoch={handleResetEpoch}
        onRecenterCamera={handleRecenterCamera}
        isCollapsed={isDockCollapsed}
        onToggleCollapse={() => setIsDockCollapsed((prev) => !prev)}
      />
    </div>
  );
}
