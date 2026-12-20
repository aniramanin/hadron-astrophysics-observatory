/**
 * Hadron → LIASTRA Astrometry (liastra.com/astrometry/app/) over postMessage.
 *
 *   Astrometry → Hadron  {type:'astrometry:ready', version:1}         app loaded, user approved
 *   Hadron → Astrometry  {type:'hadron:pack', version:1, files, meta}  FITS buffers (transferred)
 *   Astrometry → Hadron  {type:'astrometry:received', version:1, n}
 *   Astrometry → Hadron  {type:'astrometry:result', version:1, mpc80, measurements, obsCode, synthetic}
 *
 * The person may need to sign in or wait for approval first, so 'ready' can take minutes.
 */
import type { Ps1Pack } from './ps1Pack.ts';

export const ASTROMETRY_ORIGIN = 'https://liastra.com';
export const ASTROMETRY_URL = `${ASTROMETRY_ORIGIN}/astrometry/app/?from=hadron`;
export const ASTROMETRY_HOME = `${ASTROMETRY_ORIGIN}/astrometry/`;
const RESULTS_KEY = 'hadron_astrometry_results';

export interface AstrometryMeasurement {
  designation: string;
  jd: number;
  ra: number;
  dec: number;
  mag: number | null;
  snr?: number;
  discovery?: boolean;
}

export interface AstrometryResult {
  id: string;
  receivedAt: string;
  target: string;
  night: string;
  filter: string;
  raDeg: number;
  decDeg: number;
  mpc80: string;
  measurements: AstrometryMeasurement[];
  obsCode: string;
  synthetic: boolean;
}

export type LinkState = 'idle' | 'waiting' | 'sending' | 'sent' | 'result' | 'closed';

export interface LinkEvents {
  onState: (state: LinkState, detail?: string) => void;
  onResult: (result: AstrometryResult) => void;
}

export function loadResults(): AstrometryResult[] {
  try {
    const raw = localStorage.getItem(RESULTS_KEY);
    return raw ? (JSON.parse(raw) as AstrometryResult[]) : [];
  } catch {
    return [];
  }
}

function saveResult(r: AstrometryResult): void {
  const all = [r, ...loadResults()].slice(0, 30);
  try {
    localStorage.setItem(RESULTS_KEY, JSON.stringify(all));
  } catch {
    /* storage full: keep in memory only */
  }
}

export function deleteResult(id: string): AstrometryResult[] {
  const all = loadResults().filter((r) => r.id !== id);
  localStorage.setItem(RESULTS_KEY, JSON.stringify(all));
  return all;
}

let active: { stop: () => void } | null = null;

/** Opens the Astrometry and hands it the pack as soon as it says it is ready. */
export function openInAstrometry(pack: Ps1Pack, ev: LinkEvents): () => void {
  active?.stop();
  const win = window.open(ASTROMETRY_URL, 'liastra-astrometry');
  if (!win) {
    ev.onState('closed', 'O navegador bloqueou a nova janela. Permita pop-ups para hadronobservatory.com e tente de novo.');
    return () => undefined;
  }
  let sent = false;
  ev.onState('waiting');

  const onMessage = (e: MessageEvent) => {
    if (e.origin !== ASTROMETRY_ORIGIN || e.source !== win) return;
    const d = e.data as { type?: string; version?: number; [k: string]: unknown } | null;
    if (!d || typeof d.type !== 'string') return;

    if (d.type === 'astrometry:ready' && !sent) {
      sent = true;
      ev.onState('sending');
      // copies, so the pack stays available for the ZIP download
      const files = pack.files.map((f) => ({ name: f.name, buffer: f.data.slice().buffer }));
      win.postMessage(
        {
          type: 'hadron:pack',
          version: 1,
          files,
          meta: {
            target: pack.target,
            ra: pack.raDeg,
            dec: pack.decDeg,
            source: 'Pan-STARRS1 DR2 warp',
            obsCode: 'F51',
            filter: pack.night.filter,
            fovArcmin: pack.fovArcmin,
            createdAt: pack.createdAt,
          },
        },
        ASTROMETRY_ORIGIN,
        files.map((f) => f.buffer)
      );
    } else if (d.type === 'astrometry:received') {
      ev.onState('sent', `${Number(d.n) || pack.files.length} imagens abertas no Astrometry.`);
    } else if (d.type === 'astrometry:result') {
      const r: AstrometryResult = {
        id: `res_${Date.now()}`,
        receivedAt: new Date().toISOString(),
        target: pack.target,
        night: new Date((pack.night.exposures[0].mjd - 40587) * 86400000).toISOString().slice(0, 10),
        filter: pack.night.filter,
        raDeg: pack.raDeg,
        decDeg: pack.decDeg,
        mpc80: typeof d.mpc80 === 'string' ? d.mpc80 : '',
        measurements: Array.isArray(d.measurements) ? (d.measurements as AstrometryMeasurement[]) : [],
        obsCode: typeof d.obsCode === 'string' ? d.obsCode : 'F51',
        synthetic: d.synthetic === true,
      };
      saveResult(r);
      ev.onResult(r);
      ev.onState('result');
    }
  };
  window.addEventListener('message', onMessage);
  const poll = window.setInterval(() => {
    if (win.closed) {
      stop();
      ev.onState('closed', 'A janela do Astrometry foi fechada.');
    }
  }, 1500);
  function stop() {
    window.removeEventListener('message', onMessage);
    window.clearInterval(poll);
    if (active?.stop === stop) active = null;
  }
  active = { stop };
  return stop;
}
