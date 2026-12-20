import { useEffect, useMemo, useState } from 'react';
import {
  ALL_PHASES,
  computePhaseMetrics,
  getRegimeInfo,
  type PhaseId,
} from './data/stellarPhysics.ts';
import { StarCanvasStage } from './components/StarCanvasStage.tsx';
import { EvolutionControls } from './components/EvolutionControls.tsx';
import { HRDiagram } from './components/HRDiagram.tsx';
import { PhaseExplanationSection } from './components/PhaseExplanationSection.tsx';

export default function StellarLabApp() {
  const [initialMass, setInitialMass] = useState<number>(1.0);
  const [currentPhaseIndex, setCurrentPhaseIndex] = useState<number>(2); // Starts on Main Sequence (Sol)
  const [viewMode, setViewMode] = useState<'external' | 'cutaway'>('external');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const regimeInfo = useMemo(() => getRegimeInfo(initialMass), [initialMass]);
  const pathway = regimeInfo.pathway;

  const safePhaseIndex = Math.min(currentPhaseIndex, pathway.length - 1);
  const activePhaseId = pathway[safePhaseIndex];
  const activePhase = ALL_PHASES[activePhaseId];
  const activeMetrics = useMemo(
    () => computePhaseMetrics(activePhaseId, initialMass),
    [activePhaseId, initialMass]
  );

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setCurrentPhaseIndex((prev) => {
        if (prev >= pathway.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 3600);
    return () => window.clearInterval(timer);
  }, [isPlaying, pathway.length]);

  const handleMassChange = (newMass: number) => {
    const nextRegime = getRegimeInfo(newMass);
    const currentId = pathway[safePhaseIndex];
    const preservedIdx = nextRegime.pathway.indexOf(currentId);
    setInitialMass(newMass);
    if (preservedIdx >= 0) {
      setCurrentPhaseIndex(preservedIdx);
    } else {
      setCurrentPhaseIndex((prev) => Math.min(prev, nextRegime.pathway.length - 1));
    }
  };

  const handleReset = () => {
    setIsPlaying(false);
    setCurrentPhaseIndex(0);
    setViewMode('external');
  };

  const handleTogglePlay = () => {
    if (!isPlaying && safePhaseIndex >= pathway.length - 1) {
      setCurrentPhaseIndex(0);
      setIsPlaying(true);
    } else {
      setIsPlaying((prev) => !prev);
    }
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleJumpToPhaseSimulation = (phaseId: PhaseId, suggestedMass: number) => {
    setIsPlaying(false);
    if (pathway.includes(phaseId)) {
      setCurrentPhaseIndex(pathway.indexOf(phaseId));
    } else {
      const targetRegime = getRegimeInfo(suggestedMass);
      setInitialMass(suggestedMass);
      const targetIdx = targetRegime.pathway.indexOf(phaseId);
      setCurrentPhaseIndex(targetIdx >= 0 ? targetIdx : 0);
    }
    scrollToSection('stellar-simulador');
  };

  return (
    <div className="stellar-lab-root min-h-full bg-[#040706] text-slate-100 flex flex-col selection:bg-amber-500/30 selection:text-amber-100">
      {/* Sub-navigation bar inside the scrollable Stellar host */}
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-[#040706]/95 backdrop-blur-sm">
        <div className="max-w-[1380px] mx-auto px-5 sm:px-8 h-14 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => scrollToSection('stellar-simulador')}
            className="text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Stellar
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
            <button
              type="button"
              onClick={() => scrollToSection('stellar-simulador')}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Simulador
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('stellar-diagrama-hr')}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Diagrama H-R
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('stellar-todas-as-fases')}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Todas as Fases
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('stellar-comparativo')}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Comparativo
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reiniciar Ciclo
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-5 sm:px-8 py-8 flex flex-col gap-10">
        <section id="stellar-simulador" className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <div className="text-xs text-slate-400">
              Laboratório de Astrofísica Estelar · Ciclo Completo de Vida e Morte das Estrelas
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-100 mt-1">
              Simulador de Evolução Estelar
            </h1>
          </div>
          <div className="text-xs sm:text-sm text-slate-400 max-w-md">
            Ajuste a massa inicial para observar como gravidade, fusão nuclear e pressão quântica moldam cada fase — da nebulosa ao remanescente final.
          </div>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 flex flex-col gap-6">
            <StarCanvasStage
              phase={activePhase}
              metrics={activeMetrics}
              initialMass={initialMass}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              isPlaying={isPlaying}
            />

            <HRDiagram
              pathway={pathway}
              currentPhaseIndex={safePhaseIndex}
              initialMass={initialMass}
              onSelectPhaseIndex={(idx) => {
                setIsPlaying(false);
                setCurrentPhaseIndex(idx);
              }}
            />
          </div>

          <aside className="lg:col-span-4">
            <EvolutionControls
              initialMass={initialMass}
              onMassChange={handleMassChange}
              regimeLabel={regimeInfo.label}
              fateSummary={regimeInfo.fateSummary}
              pathway={pathway}
              currentPhaseIndex={safePhaseIndex}
              onSelectPhaseIndex={(idx) => {
                setIsPlaying(false);
                setCurrentPhaseIndex(idx);
              }}
              isPlaying={isPlaying}
              onTogglePlay={handleTogglePlay}
              onReset={handleReset}
              metrics={activeMetrics}
            />
          </aside>
        </section>

        <PhaseExplanationSection
          activePhase={activePhase}
          activeMetrics={activeMetrics}
          onJumpToPhaseSimulation={handleJumpToPhaseSimulation}
        />
      </main>

      <footer className="border-t border-slate-800/80 py-6 px-5 sm:px-8 mt-8">
        <div className="max-w-[1380px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>Stellar · Simulação Educacional de Astrofísica</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => scrollToSection('stellar-simulador')}
              className="hover:text-slate-300 transition-colors cursor-pointer"
            >
              Topo
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('stellar-todas-as-fases')}
              className="hover:text-slate-300 transition-colors cursor-pointer"
            >
              Atlas de Fases
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
