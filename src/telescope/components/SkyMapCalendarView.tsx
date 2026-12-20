import React, { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Crosshair, RotateCcw } from 'lucide-react';
import {
  getMonthAstronomicalEvents,
  getMonthCalendarData,
} from '../astronomy/calendar.ts';
import { CelestialObject, ObservatorySite } from '../astronomy/types.ts';
import { SkyDomeMap } from './SkyDomeMap.tsx';

interface SkyMapCalendarViewProps {
  site: ObservatorySite;
  simDate: Date;
  lstHours: number;
  mountRaHours: number;
  mountDecDeg: number;
  catalogObjects: CelestialObject[];
  onSlewToCoords: (raHours: number, decDeg: number, matchedObj?: CelestialObject) => void;
  onSimulateDate: (targetDate: Date) => void;
  onResetTimeToNow: () => void;
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function MoonPhaseSvg({
  ageDays,
  size = 16,
}: {
  ageDays: number;
  size?: number;
}) {
  const frac = (ageDays % 29.53058867) / 29.53058867;
  const r = size / 2 - 1;
  const cx = size / 2;
  const cy = size / 2;

  const waxing = frac < 0.5;
  const k = Math.cos(frac * Math.PI * 2);
  const rx = Math.abs(k) * r;

  const sweepOuter = waxing ? 1 : 0;
  const sweepInner = waxing ? (k > 0 ? 0 : 1) : k > 0 ? 1 : 0;

  const d =
    frac < 0.02 || frac > 0.98
      ? ''
      : frac > 0.48 && frac < 0.52
        ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r}`
        : `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${sweepOuter} ${cx} ${cy + r} A ${rx.toFixed(2)} ${r} 0 0 ${sweepInner} ${cx} ${cy - r}`;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={cx} cy={cy} r={r} fill="#0C1210" stroke="#2D3936" strokeWidth="1" />
      {d && <path d={d} fill="#E4EAE8" />}
    </svg>
  );
}

export const SkyMapCalendarView: React.FC<SkyMapCalendarViewProps> = ({
  site,
  simDate,
  lstHours,
  mountRaHours,
  mountDecDeg,
  catalogObjects,
  onSlewToCoords,
  onSimulateDate,
  onResetTimeToNow,
}) => {
  const [calYear, setCalYear] = useState(() => simDate.getFullYear());
  const [calMonth, setCalMonth] = useState(() => simDate.getMonth());
  const [selectedDay, setSelectedDay] = useState(() => simDate.getDate());

  const monthDays = useMemo(
    () => getMonthCalendarData(calYear, calMonth),
    [calYear, calMonth]
  );
  const monthEvents = useMemo(
    () => getMonthAstronomicalEvents(calYear, calMonth, site.lat, site.lon),
    [calYear, calMonth, site.lat, site.lon]
  );

  const firstWeekday = useMemo(
    () => new Date(calYear, calMonth, 1).getDay(),
    [calYear, calMonth]
  );

  const selectedDayInfo = useMemo(
    () => monthDays.find((d) => d.day === selectedDay) || monthDays[0],
    [monthDays, selectedDay]
  );

  const changeMonth = (delta: number) => {
    const d = new Date(calYear, calMonth + delta, 1);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
    setSelectedDay(1);
  };

  return (
    <div className="flex-1 overflow-y-auto obs-scroll p-6 bg-[#030605]">
      <div className="max-w-[1360px] mx-auto grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-6 flex flex-col">
          <SkyDomeMap
            site={site}
            simDate={simDate}
            lstHours={lstHours}
            mountRaHours={mountRaHours}
            mountDecDeg={mountDecDeg}
            catalogObjects={catalogObjects}
            onSlewToCoords={onSlewToCoords}
            title="Mapa do Céu (Planisfério ao Vivo)"
            minHeightPx={440}
          />
        </div>

        <section className="xl:col-span-6 flex flex-col gap-5">
          <div className="bg-[#070B0A] border border-slate-800 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-cyan-400" />
                <h2 className="text-base font-semibold text-slate-100">
                  Calendário Astronômico · {MONTH_NAMES[calMonth]} {calYear}
                </h2>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => changeMonth(-1)}
                  className="p-1.5 border border-slate-800 bg-[#030605] text-slate-300 hover:bg-slate-800 cursor-pointer"
                  aria-label="Mês anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    setCalYear(now.getFullYear());
                    setCalMonth(now.getMonth());
                    setSelectedDay(now.getDate());
                    onResetTimeToNow();
                  }}
                  className="px-2.5 py-1 text-xs border border-slate-800 bg-[#030605] text-cyan-300 hover:bg-slate-800 cursor-pointer"
                >
                  Hoje
                </button>
                <button
                  type="button"
                  onClick={() => changeMonth(1)}
                  className="p-1.5 border border-slate-800 bg-[#030605] text-slate-300 hover:bg-slate-800 cursor-pointer"
                  aria-label="Próximo mês"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 mt-3 text-center text-[11px] font-medium text-slate-400">
              {WEEKDAYS.map((w) => (
                <div key={w} className="py-1">
                  {w}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 mt-1">
              {Array.from({ length: firstWeekday }).map((_, i) => (
                <div key={`empty_${i}`} className="h-14 bg-[#030605]/40 border border-slate-800/40" />
              ))}

              {monthDays.map((d) => {
                const isSelected = d.day === selectedDay;
                const isSimDay =
                  simDate.getFullYear() === calYear &&
                  simDate.getMonth() === calMonth &&
                  simDate.getDate() === d.day;

                const dayEvents = monthEvents.filter(
                  (ev) => ev.date.getDate() === d.day && ev.category !== 'planet'
                );

                return (
                  <button
                    key={d.day}
                    type="button"
                    onClick={() => setSelectedDay(d.day)}
                    className={`h-14 p-1.5 border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0F1929] border-cyan-400'
                        : isSimDay
                          ? 'bg-[#121A26] border-amber-500/50'
                          : 'bg-[#030605] border-slate-800/80 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`text-xs font-mono ${
                          isSimDay ? 'text-amber-400 font-semibold' : 'text-slate-200'
                        }`}
                      >
                        {d.day}
                      </span>
                      <MoonPhaseSvg ageDays={d.ageDays} size={14} />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                      <span>{d.illuminationPct}%</span>
                      {dayEvents.length > 0 && (
                        <span className="text-amber-400 font-sans font-semibold">★</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedDayInfo && (
              <div className="mt-3 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs">
                  <MoonPhaseSvg ageDays={selectedDayInfo.ageDays} size={22} />
                  <div>
                    <div className="font-medium text-slate-100">
                      {selectedDayInfo.day} de {MONTH_NAMES[calMonth]} de {calYear}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      Lua {selectedDayInfo.illuminationPct}% iluminada · Idade {selectedDayInfo.ageDays.toFixed(1)}d
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSimulateDate(new Date(calYear, calMonth, selectedDayInfo.day, 21, 0, 0))
                    }
                    className="px-3 py-1.5 text-xs font-medium bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 transition-colors cursor-pointer"
                  >
                    Simular Noite (21:00)
                  </button>
                  <button
                    type="button"
                    onClick={onResetTimeToNow}
                    className="p-1.5 border border-slate-800 text-slate-300 hover:bg-slate-800 cursor-pointer"
                    title="Voltar para data e hora atuais"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="bg-[#070B0A] border border-slate-800 p-4 flex-1">
            <h3 className="text-sm font-semibold text-slate-100 pb-3 border-b border-slate-800">
              Efemérides e Eventos de {MONTH_NAMES[calMonth]}
            </h3>

            <div className="divide-y divide-slate-800/80 mt-1">
              {monthEvents.map((ev) => {
                const catColor =
                  ev.category === 'meteor'
                    ? 'text-cyan-400'
                    : ev.category === 'season'
                      ? 'text-amber-400'
                      : ev.category === 'planet'
                        ? 'text-emerald-400'
                        : 'text-slate-300';

                return (
                  <div key={ev.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono text-slate-400 shrink-0">
                          Dia {String(ev.date.getDate()).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className={`font-medium ${catColor} truncate`}>
                          {ev.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                        {ev.description}
                      </p>
                    </div>

                    {typeof ev.raHours === 'number' && typeof ev.decDeg === 'number' && (
                      <button
                        type="button"
                        onClick={() => onSlewToCoords(ev.raHours!, ev.decDeg!)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-slate-800 hover:bg-cyan-500 hover:text-slate-950 text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Crosshair className="w-3 h-3" />
                        <span>Apontar</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
