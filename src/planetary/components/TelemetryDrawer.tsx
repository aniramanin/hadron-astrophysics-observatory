import { localeTag } from '../../i18n/i18n.ts';
import { Crosshair, X } from 'lucide-react';
import { CelestialBodyData } from '../data/solarSystemData.ts';
import { LiveTelemetry } from './SolarSystemViewport.tsx';

interface TelemetryDrawerProps {
  body: CelestialBodyData;
  telemetry: LiveTelemetry;
  isOpen: boolean;
  onClose: () => void;
  onFocusCamera: () => void;
}

function formatRotation(hours: number): string {
  const absH = Math.abs(hours);
  const suffix = hours < 0 ? ' (Retrógrada)' : '';
  if (absH >= 48) {
    return `${(absH / 24).toFixed(1).replace('.', ',')} dias${suffix}`;
  }
  return `${absH.toFixed(1).replace('.', ',')} h${suffix}`;
}

function formatOrbitalPeriod(days: number): string {
  if (days >= 700) {
    return `${(days / 365.25).toFixed(2).replace('.', ',')} anos`;
  }
  return `${days.toFixed(1).replace('.', ',')} dias`;
}

export function TelemetryDrawer({
  body,
  telemetry,
  isOpen,
  onClose,
  onFocusCamera,
}: TelemetryDrawerProps) {
  const distanceMillionKm = telemetry.selectedBodyDistanceAU * 149.598;

  return (
    <aside
      aria-label={`Dados astronômicos de ${body.name}`}
      className={`absolute top-14 right-4 z-20 w-[340px] max-w-[calc(100%-2rem)] max-h-[calc(100%-10.5rem)] overflow-y-auto rounded-xl bg-[#070B0A]/95 border border-slate-800 text-slate-100 shadow-2xl transition-all duration-200 ease-out ${
        isOpen
          ? 'opacity-100 translate-x-0 pointer-events-auto'
          : 'opacity-0 translate-x-6 pointer-events-none'
      }`}
    >
      <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-800/80">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: body.accentColor }}
            />
            <h2 className="font-display text-xl font-semibold tracking-tight text-white truncate">
              {body.name}
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            {body.categoryLabel}
            {body.semiMajorAxisAU > 0 && (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {body.semiMajorAxisAU.toFixed(2).replace('.', ',')} UA
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onFocusCamera}
            title="Centralizar câmera neste astro"
            className="p-2 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-slate-800/70 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400"
          >
            <Crosshair className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel de dados"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {body.semiMajorAxisAU > 0 && (
        <div className="grid grid-cols-2 gap-4 px-5 py-3.5 border-b border-slate-800/80 bg-[#050908]">
          <div>
            <div className="text-[11px] text-slate-400">Distância Heliocêntrica</div>
            <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-amber-300">
              {telemetry.selectedBodyDistanceAU.toFixed(4).replace('.', ',')}
              <span className="ml-1 text-[11px] font-normal text-slate-400">UA</span>
            </div>
            <div className="font-mono tabular-nums text-[11px] text-slate-500">
              {distanceMillionKm.toFixed(1).replace('.', ',')} × 10⁶ km
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Velocidade Orbital</div>
            <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-sky-300">
              {telemetry.selectedBodySpeedKms.toFixed(2).replace('.', ',')}
              <span className="ml-1 text-[11px] font-normal text-slate-400">km/s</span>
            </div>
            <div className="font-mono tabular-nums text-[11px] text-slate-500">
              {(telemetry.selectedBodySpeedKms * 3600).toLocaleString(localeTag(), {
                maximumFractionDigits: 0,
              })}{' '}
              km/h
            </div>
          </div>
        </div>
      )}

      <div className="px-5 py-4 space-y-4">
        <p className="text-xs leading-relaxed text-slate-300">{body.summary}</p>

        <div className="border-t border-slate-800/80 pt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
          <div>
            <div className="text-slate-500">Raio Equatorial</div>
            <div className="font-mono tabular-nums text-slate-200">
              {body.radiusKm.toLocaleString(localeTag())} km
            </div>
          </div>
          <div>
            <div className="text-slate-500">Massa</div>
            <div className="font-mono tabular-nums text-slate-200">{body.massDisplay}</div>
          </div>
          <div>
            <div className="text-slate-500">Gravidade</div>
            <div className="font-mono tabular-nums text-slate-200">
              {body.gravityMs2.toFixed(2).replace('.', ',')} m/s²
            </div>
          </div>
          <div>
            <div className="text-slate-500">Temp. Média</div>
            <div className="font-mono tabular-nums text-slate-200">
              {body.meanTempC} °C
            </div>
          </div>
          <div>
            <div className="text-slate-500">Rotação Sideral</div>
            <div className="font-mono tabular-nums text-slate-200">
              {formatRotation(body.rotationPeriodHours)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Inclinação Axial</div>
            <div className="font-mono tabular-nums text-slate-200">
              {body.axialTiltDeg.toFixed(2).replace('.', ',')}°
            </div>
          </div>
          {body.semiMajorAxisAU > 0 && (
            <>
              <div>
                <div className="text-slate-500">Período Orbital</div>
                <div className="font-mono tabular-nums text-slate-200">
                  {formatOrbitalPeriod(body.orbitalPeriodDays)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Excentricidade (e)</div>
                <div className="font-mono tabular-nums text-slate-200">
                  {body.eccentricity.toFixed(4).replace('.', ',')}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Inclinação Orbital</div>
                <div className="font-mono tabular-nums text-slate-200">
                  {body.inclinationDeg.toFixed(2).replace('.', ',')}°
                </div>
              </div>
              <div>
                <div className="text-slate-500">Vel. de Escape</div>
                <div className="font-mono tabular-nums text-slate-200">
                  {body.escapeVelocityKms.toFixed(2).replace('.', ',')} km/s
                </div>
              </div>
            </>
          )}
        </div>

        <div className="border-t border-slate-800/80 pt-3">
          <div className="text-[11px] text-slate-500 mb-1">Composição Atmosférica</div>
          <div className="text-xs text-slate-200">{body.atmosphereComposition}</div>
        </div>

        {body.moons.length > 0 && (
          <div className="border-t border-slate-800/80 pt-3">
            <div className="text-[11px] text-slate-500 mb-2">
              Principais Satélites em Órbita ({body.moonsCount} conhecidos)
            </div>
            <div className="space-y-2">
              {body.moons.map((m) => (
                <div key={m.id} className="text-xs">
                  <div className="flex items-center justify-between font-medium text-slate-200">
                    <span>{m.name}</span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-400">
                      {m.orbitalPeriodDays.toFixed(1).replace('.', ',')} d
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">{m.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
