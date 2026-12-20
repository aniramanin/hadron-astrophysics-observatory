import React, { useState } from 'react';
import { ArrowRight, Atom, BookOpen, Compass, Flame, Scale } from 'lucide-react';
import {
  ALL_PHASES,
  ORDERED_ALL_PHASE_IDS,
  type PhaseId,
  type PhaseMetrics,
  type StellarPhaseDefinition,
} from '../data/stellarPhysics.ts';

interface PhaseExplanationSectionProps {
  activePhase: StellarPhaseDefinition;
  activeMetrics: PhaseMetrics;
  onJumpToPhaseSimulation: (phaseId: PhaseId, suggestedMass: number) => void;
}

type AtlasFilter = 'all' | 'formation' | 'low_solar' | 'massive';

const PHASE_FILTER_MAP: Record<PhaseId, AtlasFilter[]> = {
  nebula: ['formation'],
  protostar: ['formation'],
  main_sequence: ['low_solar', 'massive'],
  blue_dwarf: ['low_solar'],
  subgiant_red_giant: ['low_solar'],
  helium_burning_agb: ['low_solar'],
  planetary_nebula: ['low_solar'],
  white_dwarf: ['low_solar'],
  black_dwarf: ['low_solar'],
  supergiant: ['massive'],
  supernova: ['massive'],
  neutron_star: ['massive'],
  black_hole: ['massive'],
};

const SUGGESTED_MASS_FOR_PHASE: Record<PhaseId, number> = {
  nebula: 1.0,
  protostar: 1.0,
  main_sequence: 1.0,
  blue_dwarf: 0.12,
  subgiant_red_giant: 1.0,
  helium_burning_agb: 1.5,
  planetary_nebula: 1.0,
  white_dwarf: 1.0,
  black_dwarf: 1.0,
  supergiant: 15.0,
  supernova: 15.0,
  neutron_star: 15.0,
  black_hole: 32.0,
};

export const PhaseExplanationSection: React.FC<PhaseExplanationSectionProps> = ({
  activePhase,
  activeMetrics,
  onJumpToPhaseSimulation,
}) => {
  const [atlasFilter, setAtlasFilter] = useState<AtlasFilter>('all');
  const [inspectedAtlasId, setInspectedAtlasId] = useState<PhaseId>(activePhase.id);

  const filteredIds = ORDERED_ALL_PHASE_IDS.filter((id) => {
    if (atlasFilter === 'all') return true;
    return PHASE_FILTER_MAP[id].includes(atlasFilter);
  });

  const inspectedPhase = ALL_PHASES[inspectedAtlasId];

  return (
    <div className="flex flex-col gap-12">
      {/* 1. Deep Scientific Breakdown of the Currently Simulated Phase */}
      <section
        aria-labelledby="explicacao-fase-atual"
        className="border border-slate-800/90 bg-[#0B0F1A] rounded-xl overflow-hidden"
      >
        <div className="px-6 py-5 border-b border-slate-800/80 bg-[#0E1320]">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>Explicação Científica Completa</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-400">{activePhase.categoryLabel}</span>
            <span aria-hidden="true">·</span>
            <span>Aplicável a: {activePhase.massApplicability}</span>
          </div>
          <h2 id="explicacao-fase-atual" className="text-2xl font-semibold text-slate-100 mt-1">
            {activePhase.orderIndex.toString().padStart(2, '0')}. {activePhase.title}
          </h2>
          <p className="text-sm text-slate-300 mt-1.5 max-w-3xl leading-relaxed">
            {activePhase.summary}
          </p>
        </div>

        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left 7 Cols: Detailed Physics Narrative & Internal Structure */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100 mb-3">
                <BookOpen className="w-4 h-4 text-amber-400" />
                <h3>O que acontece fisicamente nesta fase</h3>
              </div>
              <div className="flex flex-col gap-3.5 text-[15px] text-slate-300 leading-relaxed">
                {activePhase.detailedPhysics.map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
              </div>
            </div>

            <div className="pt-5 border-t border-slate-800/80">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100 mb-3">
                <Scale className="w-4 h-4 text-sky-400" />
                <h3>Equilíbrio Hidrostático e Forças Dominantes</h3>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                {activePhase.hydrostaticBalance}
              </p>
              <div className="mt-3 text-xs font-mono text-slate-400">
                Pressão dominante atual: <span className="text-slate-200">{activeMetrics.dominantPressure}</span>
              </div>
            </div>

            <div className="pt-5 border-t border-slate-800/80">
              <h3 className="text-sm font-semibold text-slate-100 mb-3">
                Camadas Internas Presentes
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeMetrics.layers.map((layer) => (
                  <div
                    key={layer.name}
                    className="bg-[#070A12] border border-slate-800/80 rounded-lg p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: layer.color }}
                        />
                        <span className="text-xs font-semibold text-slate-100 truncate">
                          {layer.name}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-amber-400 shrink-0 tabular-nums">
                        {layer.temperatureLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                      {layer.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right 5 Cols: Nuclear Equations, Key Facts, Real Examples */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            <div className="bg-[#070A12] border border-slate-800/80 rounded-xl p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100 mb-3">
                <Atom className="w-4 h-4 text-amber-400" />
                <h3>Reações Nucleares e Física</h3>
              </div>
              <div className="flex flex-col gap-4">
                {activePhase.nuclearEquations.map((eq) => (
                  <div key={eq.name} className="pb-3 border-b border-slate-800/70 last:border-b-0 last:pb-0">
                    <div className="text-xs font-medium text-sky-400">{eq.name}</div>
                    <div className="font-mono text-sm text-slate-100 bg-[#0E1320] border border-slate-800 rounded-md px-3 py-2 mt-1.5 overflow-x-auto">
                      {eq.equation}
                    </div>
                    <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{eq.energyNote}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#070A12] border border-slate-800/80 rounded-xl p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100 mb-3">
                <Flame className="w-4 h-4 text-amber-400" />
                <h3>Pontos Essenciais da Fase</h3>
              </div>
              <ul className="flex flex-col gap-2.5 text-xs text-slate-300 leading-relaxed">
                {activePhase.keyFacts.map((fact, idx) => (
                  <li key={idx} className="flex gap-2.5">
                    <span className="font-mono text-amber-400 shrink-0">0{idx + 1}.</span>
                    <span>{fact}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-[#070A12] border border-slate-800/80 rounded-xl p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100 mb-3">
                <Compass className="w-4 h-4 text-sky-400" />
                <h3>Exemplos Reais Observados</h3>
              </div>
              <div className="flex flex-col gap-3">
                {activePhase.realExamples.map((ex) => (
                  <div key={ex.name}>
                    <div className="text-xs font-semibold text-slate-100">{ex.name}</div>
                    <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{ex.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Complete Encyclopedia of ALL 13 Stellar Phases */}
      <section
        id="stellar-todas-as-fases"
        className="border border-slate-800/90 bg-[#0B0F1A] rounded-xl overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-slate-800/80 bg-[#0E1320]">
          <div>
            <h2 className="text-xl font-semibold text-slate-100">
              Atlas Completo: Todas as 13 Fases Estelares
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Explore cada estágio possível do ciclo estelar — do nascimento na nebulosa aos remanescentes extremos
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#070A12] border border-slate-800 rounded-lg">
            {(
              [
                { id: 'all', label: 'Todas (13)' },
                { id: 'formation', label: 'Formação' },
                { id: 'low_solar', label: 'Massa Baixa e Solar' },
                { id: 'massive', label: 'Alta Massa' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAtlasFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  atlasFilter === tab.id
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 flex flex-col gap-2">
            {filteredIds.map((id) => {
              const item = ALL_PHASES[id];
              const isSelected = inspectedAtlasId === id;
              const isCurrentlySimulated = activePhase.id === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setInspectedAtlasId(id)}
                  className={`w-full text-left px-4 py-3 rounded-lg border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-800/90 border-amber-500/70'
                      : 'bg-[#070A12] border-slate-800/80 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-xs text-amber-400 tabular-nums shrink-0">
                        {String(item.orderIndex).padStart(2, '0')}
                      </span>
                      <span className="text-sm font-semibold text-slate-100 truncate">
                        {item.shortTitle}
                      </span>
                    </div>
                    {isCurrentlySimulated && (
                      <span className="text-[11px] font-mono text-sky-400 shrink-0">
                        Em simulação
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 mt-1 truncate">
                    {item.categoryLabel} · {item.massApplicability}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 bg-[#070A12] border border-slate-800/80 rounded-xl p-6 flex flex-col justify-between gap-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
                <div>
                  <div className="text-xs text-slate-400">
                    Fase {inspectedPhase.orderIndex.toString().padStart(2, '0')} · {inspectedPhase.categoryLabel} ·{' '}
                    {inspectedPhase.massApplicability}
                  </div>
                  <h3 className="text-xl font-semibold text-slate-100 mt-1">
                    {inspectedPhase.title}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">{inspectedPhase.subtitle}</p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onJumpToPhaseSimulation(
                      inspectedPhase.id,
                      SUGGESTED_MASS_FOR_PHASE[inspectedPhase.id]
                    )
                  }
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Simular esta fase</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="mt-4 flex flex-col gap-3 text-sm text-slate-300 leading-relaxed">
                <p className="text-slate-200 font-medium">{inspectedPhase.summary}</p>
                {inspectedPhase.detailedPhysics.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>

              <div className="mt-5 pt-4 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-200 mb-1.5">
                    Equação Nuclear / Física Chave
                  </div>
                  {inspectedPhase.nuclearEquations.map((eq) => (
                    <div key={eq.name} className="mb-2 last:mb-0">
                      <div className="font-mono text-xs text-amber-300 bg-[#0E1320] border border-slate-800 rounded px-2.5 py-1.5">
                        {eq.equation}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">{eq.energyNote}</div>
                    </div>
                  ))}
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-200 mb-1.5">
                    Exemplos Reais & Balanço
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed mb-2">
                    {inspectedPhase.hydrostaticBalance}
                  </p>
                  {inspectedPhase.realExamples.map((ex) => (
                    <div key={ex.name} className="text-xs text-slate-300 mt-1">
                      <span className="font-semibold text-sky-400">{ex.name}:</span> {ex.detail}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Comparative Scientific Table by Mass Regime */}
      <section
        id="stellar-comparativo"
        className="border border-slate-800/90 bg-[#0B0F1A] rounded-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-800/80 bg-[#0E1320]">
          <h2 className="text-xl font-semibold text-slate-100">
            Comparativo Evolutivo por Massa Inicial
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            A massa inicial de nascimento é o fator determinante do ritmo de fusão, brilho e destino final da estrela
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-800/80 text-xs text-slate-400 bg-[#070A12]">
                <th className="py-3.5 px-5 font-medium">Regime de Massa</th>
                <th className="py-3.5 px-5 font-medium">Vida na Seq. Principal</th>
                <th className="py-3.5 px-5 font-medium">Elemento Limite Fundido</th>
                <th className="py-3.5 px-5 font-medium">Evento de Transição</th>
                <th className="py-3.5 px-5 font-medium">Remanescente Final</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs sm:text-sm">
              <tr className="hover:bg-slate-800/20 transition-colors">
                <td className="py-3.5 px-5 font-semibold text-slate-100 font-mono tabular-nums">
                  0,08 – 0,5 M☉
                </td>
                <td className="py-3.5 px-5 font-mono text-slate-300 tabular-nums">
                  100 bilhões – 5 trilhões anos
                </td>
                <td className="py-3.5 px-5 text-slate-300">Hélio (⁴He)</td>
                <td className="py-3.5 px-5 text-slate-300">Aquecimento em Anã Azul (sem gigante)</td>
                <td className="py-3.5 px-5 text-sky-400 font-medium">Anã Branca de Hélio → Anã Negra</td>
              </tr>
              <tr className="hover:bg-slate-800/20 transition-colors">
                <td className="py-3.5 px-5 font-semibold text-slate-100 font-mono tabular-nums">
                  0,5 – 8,0 M☉
                </td>
                <td className="py-3.5 px-5 font-mono text-slate-300 tabular-nums">
                  40 milhões – 20 bilhões anos
                </td>
                <td className="py-3.5 px-5 text-slate-300">Carbono / Oxigênio (¹²C / ¹⁶O)</td>
                <td className="py-3.5 px-5 text-slate-300">Gigante Vermelha → Nebulosa Planetária</td>
                <td className="py-3.5 px-5 text-sky-400 font-medium">Anã Branca C/O → Anã Negra</td>
              </tr>
              <tr className="hover:bg-slate-800/20 transition-colors">
                <td className="py-3.5 px-5 font-semibold text-slate-100 font-mono tabular-nums">
                  8,0 – 20 M☉
                </td>
                <td className="py-3.5 px-5 font-mono text-slate-300 tabular-nums">
                  8 – 35 milhões anos
                </td>
                <td className="py-3.5 px-5 text-slate-300">Ferro (⁵⁶Fe — endotérmico)</td>
                <td className="py-3.5 px-5 text-slate-300">Supergigante → Supernova Tipo II</td>
                <td className="py-3.5 px-5 text-amber-400 font-medium">Estrela de Nêutrons / Pulsar</td>
              </tr>
              <tr className="hover:bg-slate-800/20 transition-colors">
                <td className="py-3.5 px-5 font-semibold text-slate-100 font-mono tabular-nums">
                  &gt; 20 M☉
                </td>
                <td className="py-3.5 px-5 font-mono text-slate-300 tabular-nums">
                  2 – 8 milhões anos
                </td>
                <td className="py-3.5 px-5 text-slate-300">Ferro (⁵⁶Fe — colapso rápido)</td>
                <td className="py-3.5 px-5 text-slate-300">Supernova / Hipernova</td>
                <td className="py-3.5 px-5 text-rose-400 font-medium">Buraco Negro Estelar</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
