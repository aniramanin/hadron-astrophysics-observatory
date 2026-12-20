import React, { useMemo, useState } from 'react';
import { Crosshair, Search } from 'lucide-react';
import { eqToHor, formatDec, formatRA } from '../astronomy/coordinates.ts';
import { CelestialObject, ObjectCategory, ObservatorySite } from '../astronomy/types.ts';

interface CatalogViewProps {
  objects: CelestialObject[];
  site: ObservatorySite;
  lstHours: number;
  onSlewToObject: (obj: CelestialObject) => void;
}

const CATEGORY_LABELS: Record<'all' | ObjectCategory, string> = {
  all: 'Todos',
  planet: 'Planetas',
  moon: 'Lua',
  nebula: 'Nebulosas',
  galaxy: 'Galáxias',
  cluster: 'Aglomerados',
  star: 'Estrelas',
};

export const CatalogView: React.FC<CatalogViewProps> = ({
  objects,
  site,
  lstHours,
  onSlewToObject,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | ObjectCategory>('all');
  const [onlyVisible, setOnlyVisible] = useState(false);

  const enriched = useMemo(() => {
    return objects
      .map((obj) => {
        const hor = eqToHor(obj.raHours, obj.decDeg, site.lat, lstHours);
        return { obj, altDeg: hor.altDeg, azDeg: hor.azDeg };
      })
      .filter((item) => {
        if (category !== 'all' && item.obj.category !== category) return false;
        if (onlyVisible && item.altDeg <= 0) return false;
        if (query.trim()) {
          const q = query.toLowerCase();
          return (
            item.obj.name.toLowerCase().includes(q) ||
            item.obj.designation.toLowerCase().includes(q) ||
            item.obj.spectralOrType.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.altDeg - a.altDeg);
  }, [objects, site.lat, lstHours, category, onlyVisible, query]);

  return (
    <div className="flex-1 overflow-y-auto obs-scroll p-6 bg-[#030605]">
      <div className="max-w-[1280px] mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-800 pb-4 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Catálogo Celeste e Efemérides em Tempo Real
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Posições horizontais calculadas para {site.name} ({site.lat.toFixed(2)}°, {site.lon.toFixed(2)}°)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar Messier, NGC, planeta..."
                className="bg-[#070B0A] border border-slate-800 pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500 w-60"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyVisible}
                onChange={(e) => setOnlyVisible(e.target.checked)}
                className="accent-cyan-500"
              />
              <span>Apenas acima do horizonte</span>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#070B0A] border border-slate-800 w-fit mb-5">
          {(Object.keys(CATEGORY_LABELS) as Array<'all' | ObjectCategory>).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                category === cat
                  ? 'bg-slate-800 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="border border-slate-800 bg-[#070B0A] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-medium bg-[#0E131D]">
                <th className="py-2.5 px-4">Objeto</th>
                <th className="py-2.5 px-3">Tipo</th>
                <th className="py-2.5 px-3 font-mono">Asc. Reta / Declinação</th>
                <th className="py-2.5 px-3 font-mono text-right">Mag</th>
                <th className="py-2.5 px-3 font-mono text-right">Altitude</th>
                <th className="py-2.5 px-3">Visibilidade</th>
                <th className="py-2.5 px-4 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {enriched.map(({ obj, altDeg, azDeg }) => {
                const status =
                  altDeg > 20
                    ? { label: '● Ideal', cls: 'text-emerald-400' }
                    : altDeg > 0
                      ? { label: '▲ Baixo', cls: 'text-amber-400' }
                      : { label: '■ Oculto', cls: 'text-rose-400' };

                return (
                  <tr key={obj.id} className="hover:bg-slate-800/35 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-100">{obj.name}</div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                        {obj.designation} · {obj.distanceLabel}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-300">{obj.spectralOrType}</td>
                    <td className="py-3 px-3 font-mono text-slate-300 whitespace-nowrap">
                      <div>{formatRA(obj.raHours)}</div>
                      <div className="text-slate-500">{formatDec(obj.decDeg)}</div>
                    </td>
                    <td className="py-3 px-3 font-mono text-right text-slate-200">
                      {obj.magnitude.toFixed(1)}
                    </td>
                    <td className="py-3 px-3 font-mono text-right whitespace-nowrap">
                      <span className={altDeg >= 0 ? 'text-cyan-400' : 'text-slate-500'}>
                        {altDeg.toFixed(1)}°
                      </span>
                      <span className="block text-[10px] text-slate-500">
                        AZ {azDeg.toFixed(0)}°
                      </span>
                    </td>
                    <td className={`py-3 px-3 font-medium whitespace-nowrap ${status.cls}`}>
                      {status.label}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onSlewToObject(obj)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-cyan-600 hover:text-slate-950 text-cyan-300 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Crosshair className="w-3.5 h-3.5" />
                        <span>Apontar</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
