import { localeTag } from '../../i18n/i18n.ts';
import React from 'react';
import { Download, Trash2, Telescope } from 'lucide-react';
import { formatDec, formatRA } from '../astronomy/coordinates.ts';
import { CapturedFrame } from '../astronomy/types.ts';

interface CaptureGalleryViewProps {
  frames: CapturedFrame[];
  onDeleteFrame: (id: string) => void;
  onPointToFrame: (raHours: number, decDeg: number) => void;
}

export const CaptureGalleryView: React.FC<CaptureGalleryViewProps> = ({
  frames,
  onDeleteFrame,
  onPointToFrame,
}) => {
  const handleDownload = (frame: CapturedFrame) => {
    const link = document.createElement('a');
    link.href = frame.imageDataUrl;
    const safeName = frame.objectName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    link.download = `observatorio_${safeName}_${frame.id.slice(-6)}.png`;
    link.click();
  };

  if (frames.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-[#030605]">
        <div className="w-12 h-12 border border-slate-800 bg-[#070B0A] flex items-center justify-center mb-4 text-slate-500">
          <Telescope className="w-5 h-5" />
        </div>
        <h2 className="text-base font-semibold text-slate-200 mb-1.5">
          Nenhuma captura registrada no diário
        </h2>
        <p className="text-sm text-slate-400 max-w-md leading-relaxed">
          Aponte o telescópio para um planeta, nebulosa ou galáxia, ajuste o foco e a exposição e clique em
          <span className="text-amber-400 font-medium"> Capturar Frame</span> na barra superior.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto obs-scroll p-6 bg-[#030605]">
      <div className="max-w-[1280px] mx-auto">
        <div className="flex items-baseline justify-between border-b border-slate-800 pb-4 mb-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Diário de Astrofotografia e Capturas
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {frames.length} {frames.length === 1 ? 'exposição registrada' : 'exposições registradas'} localmente neste observatório
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {frames.map((frame) => {
            const dt = new Date(frame.capturedAtIso);
            const dateStr = dt.toLocaleString(localeTag(), {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <article
                key={frame.id}
                className="bg-[#070B0A] border border-slate-800 flex flex-col"
              >
                <div className="aspect-[16/10] bg-[#04060A] border-b border-slate-800 overflow-hidden">
                  <img
                    src={frame.imageDataUrl}
                    alt={`Captura de ${frame.objectName}`}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-100 truncate">
                        {frame.objectName}
                      </h3>
                      <span className="text-xs font-mono text-slate-400 shrink-0">
                        {frame.designation}
                      </span>
                    </div>

                    <div className="mt-1.5 text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>{frame.siteName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{dateStr}</span>
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-300">
                      <div>
                        <span className="text-slate-500 block">Óptica</span>
                        <span className="truncate block">{frame.presetName}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Filtro</span>
                        <span className="truncate block">{frame.filterName}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Exposição / Emp.</span>
                        <span>{frame.exposureSec}s × {frame.stackFrames} frames</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">FWHM / Coord.</span>
                        <span>{frame.fwhmArcsec.toFixed(2)}&Prime; · RA {formatRA(frame.raHours).slice(0, 6)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => onPointToFrame(frame.raHours, frame.decDeg)}
                      className="px-3 py-1.5 text-xs font-medium text-cyan-400 hover:bg-slate-800/70 border border-slate-800 transition-colors whitespace-nowrap shrink-0"
                    >
                      Reapontar ({formatDec(frame.decDeg).slice(0, 7)})
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDownload(frame)}
                        className="p-2 text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-800 transition-colors"
                        title="Baixar PNG"
                        aria-label="Baixar PNG"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteFrame(frame.id)}
                        className="p-2 text-slate-400 hover:text-rose-400 hover:bg-slate-800 border border-slate-800 transition-colors"
                        title="Remover captura"
                        aria-label="Remover captura"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
