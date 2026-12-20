/**
 * Hadron → LIASTRA Astrometry (liastra.com/astrometry/app/) over postMessage.
 *
 *   Astrometry → Hadron  {type:'astrometry:ready', version:1}         app loaded, user approved
 *   Hadron → Astrometry  {type:'hadron:pack', version:1, files, meta}  FITS buffers (transferred); meta.team optional
 *   Astrometry → Hadron  {type:'astrometry:received', version:1, n}
 *   Astrometry → Hadron  {type:'astrometry:result', version:1, mpc80, measurements, obsCode, synthetic,
 *                         reportVersion?:2, iasc?:{format,text}, full?:{id,...}, fullHtml?:string}
 *   Hadron → Astrometry  {type:'hadron:submit-icbs', version:1, reportId (= full.id), team?}
 *   Astrometry → Hadron  {type:'astrometry:icbs-sent', version:1, reportId, ok, id?, error?}
 *
 * The person may need to sign in or wait for approval first, so 'ready' can take minutes.
 * The ICBS submission runs inside the Astrometry window, with its liastra.com session, so that
 * window has to stay open (it forgets the report if it reloads).
 * Reports are kept in IndexedDB (the full HTML report can be large).
 */
import type { Ps1Pack } from './ps1Pack.ts';

export const ASTROMETRY_ORIGIN = 'https://liastra.com';
export const ASTROMETRY_URL = `${ASTROMETRY_ORIGIN}/astrometry/app/?from=hadron`;
export const ASTROMETRY_HOME = `${ASTROMETRY_ORIGIN}/astrometry/`;
const LEGACY_KEY = 'hadron_astrometry_results';
const TEAM_KEY = 'hadron_astrometry_team';

export interface AstrometryMeasurement {
  designation: string;
  jd: number;
  ra: number;
  dec: number;
  mag: number | null;
  snr?: number;
  discovery?: boolean;
}

export interface ReportTeam {
  researchers: string;
  analysts: string;
  department: string;
  project: string;
  notes: string;
}

export interface IcbsStatus {
  state: 'sent' | 'error';
  at: string;
  id?: string;
  error?: string;
}

export interface AstrometryResult {
  id: string;
  /** full.id from the Astrometry ("LIA-AAAAMMDD-XXXXX"); needed to submit to the ICBS */
  reportId: string;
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
  reportVersion?: number;
  /** IASC standard report (MPC1992 80-column) */
  iascText?: string;
  /** LIASTRA full report (format 'liastra-astrometry-full') */
  full?: Record<string, unknown> | null;
  fullHtml?: string;
  team?: ReportTeam;
  icbs?: IcbsStatus;
}

export type LinkState = 'idle' | 'waiting' | 'sending' | 'sent' | 'result' | 'closed';

export interface LinkEvents {
  onState: (state: LinkState, detail?: string) => void;
  onResult: (result: AstrometryResult) => void;
}

// ---- team (remembered between sessions) ------------------------------------------------

export const EMPTY_TEAM: ReportTeam = { researchers: '', analysts: '', department: '', project: '', notes: '' };

export function loadTeam(): ReportTeam {
  try {
    return { ...EMPTY_TEAM, ...(JSON.parse(localStorage.getItem(TEAM_KEY) ?? '{}') as Partial<ReportTeam>) };
  } catch {
    return { ...EMPTY_TEAM };
  }
}

export function saveTeam(t: ReportTeam): void {
  try {
    localStorage.setItem(TEAM_KEY, JSON.stringify(t));
  } catch {
    /* ignore */
  }
}

export const teamComplete = (t: ReportTeam) => !!(t.researchers.trim() && t.analysts.trim() && t.department.trim());

// ---- storage (IndexedDB) ---------------------------------------------------------------

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open('hadron', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('astrometry_results')) {
          req.result.createObjectStore('astrometry_results', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction('astrometry_results', mode);
    const r = fn(t.objectStore('astrometry_results'));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function loadResults(): Promise<AstrometryResult[]> {
  // move reports saved by the first version (localStorage) into IndexedDB
  const legacy = localStorage.getItem(LEGACY_KEY);
  if (legacy) {
    try {
      for (const r of JSON.parse(legacy) as AstrometryResult[]) {
        await tx('readwrite', (s) => s.put({ ...r, reportId: r.reportId ?? '' }));
      }
      localStorage.removeItem(LEGACY_KEY);
    } catch {
      /* keep legacy data where it is */
    }
  }
  try {
    const all = await tx('readonly', (s) => s.getAll() as IDBRequest<AstrometryResult[]>);
    return all.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  } catch {
    return [];
  }
}

export async function saveResult(r: AstrometryResult): Promise<void> {
  await tx('readwrite', (s) => s.put(r));
}

export async function deleteResult(id: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(id));
}

// ---- link --------------------------------------------------------------------------------

interface ActiveLink {
  win: Window;
  stop: () => void;
}
let active: ActiveLink | null = null;
const icbsWaiters = new Map<string, (ok: boolean, id?: string, error?: string) => void>();

const str = (v: unknown) => (typeof v === 'string' ? v : '');

function onIcbsReply(d: Record<string, unknown>) {
  const reportId = str(d.reportId);
  const done = icbsWaiters.get(reportId);
  if (!done) return;
  icbsWaiters.delete(reportId);
  done(d.ok === true, str(d.id) || undefined, str(d.error) || undefined);
}

/** Opens the Astrometry and hands it the pack as soon as it says it is ready. */
export function openInAstrometry(pack: Ps1Pack, ev: LinkEvents, team?: ReportTeam): () => void {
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
      const hasTeam = team && (team.researchers || team.analysts || team.department || team.project);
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
            ...(hasTeam
              ? { team: { researchers: team.researchers, analysts: team.analysts, department: team.department, project: team.project } }
              : {}),
          },
        },
        ASTROMETRY_ORIGIN,
        files.map((f) => f.buffer)
      );
    } else if (d.type === 'astrometry:received') {
      ev.onState('sent', `${Number(d.n) || pack.files.length} imagens abertas no Astrometry.`);
    } else if (d.type === 'astrometry:result') {
      const full = d.full && typeof d.full === 'object' ? (d.full as Record<string, unknown>) : null;
      const iasc = d.iasc && typeof d.iasc === 'object' ? (d.iasc as Record<string, unknown>) : null;
      const ft = full?.team && typeof full.team === 'object' ? (full.team as Record<string, unknown>) : null;
      const reportId = str(full?.id);
      const r: AstrometryResult = {
        id: reportId || `res_${Date.now()}`,
        reportId,
        receivedAt: new Date().toISOString(),
        target: pack.target,
        night: new Date((pack.night.exposures[0].mjd - 40587) * 86400000).toISOString().slice(0, 10),
        filter: pack.night.filter,
        raDeg: pack.raDeg,
        decDeg: pack.decDeg,
        mpc80: str(d.mpc80),
        measurements: Array.isArray(d.measurements) ? (d.measurements as AstrometryMeasurement[]) : [],
        obsCode: str(d.obsCode) || 'F51',
        synthetic: d.synthetic === true,
        reportVersion: Number(d.reportVersion) || 1,
        iascText: str(iasc?.text) || str(d.mpc80),
        full,
        fullHtml: str(d.fullHtml),
        team: {
          researchers: str(ft?.researchers) || team?.researchers || '',
          analysts: str(ft?.analysts) || team?.analysts || '',
          department: str(ft?.department) || team?.department || '',
          project: str(ft?.project) || team?.project || '',
          notes: str(ft?.notes) || '',
        },
      };
      void saveResult(r).then(() => {
        ev.onResult(r);
        ev.onState('result');
      });
    } else if (d.type === 'astrometry:icbs-sent') {
      onIcbsReply(d);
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
    for (const [id, done] of icbsWaiters) {
      icbsWaiters.delete(id);
      done(false, undefined, 'closed');
    }
  }
  active = { win, stop };
  return stop;
}

export function astrometryWindowOpen(): boolean {
  return !!active && !active.win.closed;
}

const ICBS_ERRORS: Record<string, string> = {
  'unknown-report':
    'A janela do Astrometry não tem mais este relatório (ela foi recarregada ou é outra janela). Abra as imagens no Astrometry de novo, meça e envie de lá.',
  'team-incomplete': 'Preencha quem pesquisou, quem fez a análise e o departamento.',
  forbidden: 'A sua conta no liastra.com ainda não está aprovada para enviar ao ICBS.',
  'too-big': 'O relatório ficou grande demais para enviar.',
  closed: 'A janela do Astrometry foi fechada. Abra as imagens no Astrometry de novo para enviar ao ICBS.',
  timeout: 'O Astrometry não respondeu. Confira se a janela dele ainda está aberta e conectada no liastra.com.',
};

export function icbsErrorText(code: string): string {
  if (ICBS_ERRORS[code]) return ICBS_ERRORS[code];
  if (/^http-\d+$/.test(code)) return `O servidor do liastra.com respondeu com erro (${code.slice(5)}). Tente de novo em instantes.`;
  return code || 'O Astrometry não conseguiu enviar ao ICBS.';
}

/**
 * Asks the open Astrometry window to submit a report to the ICBS with its own liastra.com session
 * (stored on liastra.com, admins notified). Resolves with the ICBS report number.
 */
export function submitToIcbs(reportId: string, team: ReportTeam): Promise<{ id?: string }> {
  return new Promise((resolve, reject) => {
    if (!active || active.win.closed) {
      reject(new Error(icbsErrorText('closed')));
      return;
    }
    const timer = window.setTimeout(() => {
      icbsWaiters.delete(reportId);
      reject(new Error(icbsErrorText('timeout')));
    }, 90000);
    icbsWaiters.set(reportId, (ok, id, error) => {
      window.clearTimeout(timer);
      if (ok) resolve({ id });
      else reject(new Error(icbsErrorText(error ?? '')));
    });
    active.win.postMessage({ type: 'hadron:submit-icbs', version: 1, reportId, team }, ASTROMETRY_ORIGIN);
  });
}
