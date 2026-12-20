import { useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import {
  BLACK_HOLE_PRESETS,
  BlackHolePreset,
  ProbeMode,
  computeRelativisticTelemetry,
  formatMassSolarPt,
} from './physics/relativity.ts';
import { BlackHole3DViewport, Vec3Pos } from './components/BlackHole3DViewport.tsx';
import { ControlPanel } from './components/ControlPanel.tsx';
import { TelemetryStrip } from './components/TelemetryStrip.tsx';
import { DilationCurveChart } from './components/DilationCurveChart.tsx';
import { TimeConverterSection } from './components/TimeConverterSection.tsx';
import { EquationsSection } from './components/EquationsSection.tsx';

export default function BlackHoleLabApp() {
  const initialPreset = BLACK_HOLE_PRESETS[1]; // Sagittarius A*

  const [activePresetId, setActivePresetId] = useState<string>(initialPreset.id);
  const [massSolar, setMassSolar] = useState<number>(initialPreset.massSolar);
  const [spin, setSpin] = useState<number>(initialPreset.spin);
  const [probePosRs, setProbePosRs] = useState<Vec3Pos>({
    x: initialPreset.defaultRadiusRs * Math.cos(-Math.PI / 4),
    y: 0,
    z: initialPreset.defaultRadiusRs * Math.sin(-Math.PI / 4),
  });
  const [mode, setMode] = useState<ProbeMode>('circular_orbit');
  const [gravityPull, setGravityPull] = useState<boolean>(true);
  const [timeScale, setTimeScale] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);

  const [probeElapsedSec, setProbeElapsedSec] = useState<number>(0);
  const [earthElapsedSec, setEarthElapsedSec] = useState<number>(0);

  const radiusRs = Math.hypot(probePosRs.x, probePosRs.y, probePosRs.z);
  const cosTheta = radiusRs > 1e-6 ? probePosRs.y / radiusRs : 0;

  const telemetry = useMemo(
    () => computeRelativisticTelemetry(massSolar, spin, radiusRs, mode, cosTheta),
    [massSolar, spin, radiusRs, mode, cosTheta]
  );

  const handleSetRadiusRs = (nextRadiusRs: number) => {
    setProbePosRs((prev) => {
      const curR = Math.hypot(prev.x, prev.y, prev.z);
      if (curR < 1e-6) {
        return { x: nextRadiusRs, y: 0, z: 0 };
      }
      const scale = nextRadiusRs / curR;
      return {
        x: prev.x * scale,
        y: prev.y * scale,
        z: prev.z * scale,
      };
    });
  };

  const stateRef = useRef({
    isPlaying,
    timeScale,
    inverseDilation: telemetry.inverseDilation,
    isValid: telemetry.isValid,
  });
  stateRef.current = {
    isPlaying,
    timeScale,
    inverseDilation: telemetry.inverseDilation,
    isValid: telemetry.isValid,
  };

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      if (stateRef.current.isPlaying && stateRef.current.isValid) {
        const dTau = dt * stateRef.current.timeScale;
        const dT = dTau * stateRef.current.inverseDilation;
        setProbeElapsedSec((prev) => prev + dTau);
        setEarthElapsedSec((prev) =>
          Number.isFinite(dT) ? prev + dT : Infinity
        );
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleSelectPreset = (preset: BlackHolePreset) => {
    setActivePresetId(preset.id);
    setMassSolar(preset.massSolar);
    setSpin(preset.spin);
    setProbePosRs({
      x: preset.defaultRadiusRs * Math.cos(-Math.PI / 4),
      y: 0,
      z: preset.defaultRadiusRs * Math.sin(-Math.PI / 4),
    });
    setMode('circular_orbit');
  };

  const handleChangeMass = (nextMass: number) => {
    setActivePresetId('custom');
    setMassSolar(nextMass);
  };

  const handleChangeSpin = (nextSpin: number) => {
    setActivePresetId('custom');
    setSpin(nextSpin);
  };

  const handleMoveOutsideBarrier = () => {
    const safeBoundary =
      mode === 'circular_orbit'
        ? telemetry.rPhotonRs + 0.05
        : telemetry.rIscoRs + 0.5;
    handleSetRadiusRs(Number(safeBoundary.toFixed(4)));
  };

  const handleToggleGravityPull = () => {
    if (mode !== 'free_3d') {
      setMode('free_3d');
      setGravityPull(true);
    } else {
      setGravityPull((prev) => !prev);
    }
  };

  const handleResetClocks = () => {
    setProbeElapsedSec(0);
    setEarthElapsedSec(0);
  };

  const handleExportTelemetry = () => {
    const payload = {
      timestamp: new Date().toISOString(),
      perfil: activePresetId,
      parametros: {
        massa_solares: massSolar,
        spin_kerr: spin,
        posicao_3d_rs: probePosRs,
        raio_rs: radiusRs,
        regime_sonda: mode,
      },
      resultados_relativísticos: {
        raio_schwarzschild_m: telemetry.rsMeters,
        horizonte_externo_rs: telemetry.rPlusRs,
        esfera_fotons_rs: telemetry.rPhotonRs,
        isco_rs: telemetry.rIscoRs,
        fator_dilatacao_dtau_dt: telemetry.timeDilationFactor,
        inverso_dt_dtau: telemetry.inverseDilation,
        desvio_gravitacional_z: telemetry.redshiftZ,
        velocidade_escape_c: telemetry.escapeVelocityC,
        velocidade_orbital_c: telemetry.orbitalVelocityC,
        gradiente_mare_2m_g: telemetry.tidalGradientEarthG,
        estado: telemetry.statusLabel,
      },
      relogios_acumulados_seg: {
        sonda_tau: probeElapsedSec,
        terra_t: earthElapsedSec,
      },
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `telemetria-relativistica-${activePresetId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const activePreset = BLACK_HOLE_PRESETS.find((p) => p.id === activePresetId);

  return (
    <div className="bh-lab-shell min-h-full bg-[#07090E] text-slate-100 flex flex-col">
      <div className="sticky top-0 z-20 bg-[#07090E]/95 backdrop-blur border-b border-slate-800/90">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-12 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => scrollToSection('bh-simulador')}
            className="text-sm sm:text-base font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Horizonte Relativístico
          </button>

          <nav className="hidden md:flex items-center gap-5 text-xs font-medium text-slate-400">
            <button
              type="button"
              onClick={() => scrollToSection('bh-simulador')}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Simulador
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('bh-curva-temporal')}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Curva Temporal
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('bh-comparador')}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Comparador
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('bh-equacoes')}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Equações
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleExportTelemetry}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Dados</span>
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
        <div id="bh-simulador" className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50 text-balance">
              Simulador de Dilatação Temporal Relativística
            </h1>
            <p className="text-sm text-slate-400 mt-1 max-w-2xl">
              Calcule e visualize o atraso do tempo próprio próximo ao horizonte de eventos nas métricas de Schwarzschild e Kerr.
            </p>
          </div>

          <div className="text-xs font-mono tabular-nums text-slate-400 flex flex-wrap items-center gap-2">
            <span>{activePreset ? activePreset.name : 'Configuração Personalizada'}</span>
            <span aria-hidden="true">·</span>
            <span>Massa {formatMassSolarPt(massSolar)}</span>
            <span aria-hidden="true">·</span>
            <span>Spin a* = {spin.toFixed(3)}</span>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row items-start gap-5">
          <div className="w-full lg:w-[350px] xl:w-[370px] shrink-0">
            <ControlPanel
              activePresetId={activePresetId}
              massSolar={massSolar}
              spin={spin}
              radiusRs={radiusRs}
              probePosRs={probePosRs}
              mode={mode}
              timeScale={timeScale}
              telemetry={telemetry}
              onSelectPreset={handleSelectPreset}
              onChangeMass={handleChangeMass}
              onChangeSpin={handleChangeSpin}
              onChangeRadiusRs={handleSetRadiusRs}
              onChangeProbePosRs={setProbePosRs}
              onChangeMode={setMode}
              onChangeTimeScale={setTimeScale}
            />
          </div>

          <div className="flex-1 min-w-0 w-full flex flex-col gap-5">
            <BlackHole3DViewport
              massSolar={massSolar}
              spin={spin}
              probePosRs={probePosRs}
              mode={mode}
              gravityPull={mode === 'free_3d' && gravityPull}
              telemetry={telemetry}
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              onToggleGravityPull={handleToggleGravityPull}
              onResetClocks={handleResetClocks}
              onRescueProbe={handleMoveOutsideBarrier}
              onChangeProbePosRs={setProbePosRs}
            />

            <TelemetryStrip
              probeElapsedSec={probeElapsedSec}
              earthElapsedSec={earthElapsedSec}
              mode={mode}
              telemetry={telemetry}
              onMoveOutsideBarrier={handleMoveOutsideBarrier}
            />
          </div>
        </div>

        <DilationCurveChart
          massSolar={massSolar}
          spin={spin}
          radiusRs={radiusRs}
          mode={mode}
          telemetry={telemetry}
          onSelectRadiusRs={handleSetRadiusRs}
        />

        <TimeConverterSection
          massSolar={massSolar}
          spin={spin}
          radiusRs={radiusRs}
          mode={mode}
          telemetry={telemetry}
        />

        <EquationsSection />
      </div>

      <footer className="border-t border-slate-800/80 py-5 mt-4">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>Horizonte Relativístico · Modelo físico baseado nas métricas de Schwarzschild e Kerr</span>
          <span className="font-mono">Unidades SI / CODATA</span>
        </div>
      </footer>
    </div>
  );
}
