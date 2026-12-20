/**
 * Pan-STARRS1 image packages for asteroid hunting.
 *
 * Builds a set of same-night "warp" exposures of the field the telescope is pointing at
 * (FITS with WCS, MJD-OBS, DATE-OBS and EXPTIME), the same kind of package IASC campaigns use.
 * The files open in LIASTRA's Astrometry and in Astrometrica. Observatory code F51.
 */

const PS1_LIST = 'https://ps1images.stsci.edu/cgi-bin/ps1filenames.py';
const PS1_CUT = 'https://ps1images.stsci.edu/cgi-bin/fitscut.cgi';
const PIX_ARCSEC = 0.25;
const FILTER_PREF = ['r', 'i', 'w', 'g', 'z', 'y'];

export interface Ps1Exposure {
  mjd: number;
  filter: string;
  file: string;
}

export interface Ps1Night {
  night: number;
  filter: string;
  exposures: Ps1Exposure[];
  spanMin: number;
}

type Bytes = Uint8Array<ArrayBuffer>;

export interface PackFile {
  name: string;
  data: Bytes;
}

export interface Ps1Pack {
  files: PackFile[];
  night: Ps1Night;
  raDeg: number;
  decDeg: number;
  fovArcmin: number;
  target: string;
  createdAt: string;
}

export type ProgressFn = (msg: string) => void;

/** All PS1 warp exposures that cover a position, grouped by night and filter (best first). */
export async function findNights(raDeg: number, decDeg: number): Promise<Ps1Night[]> {
  const fd = new FormData();
  fd.append('file', new Blob([`${raDeg.toFixed(6)} ${decDeg.toFixed(6)}\n`], { type: 'text/plain' }), 'pos.txt');
  fd.append('type', 'warp');
  fd.append('filters', 'grizyw');
  const r = await fetch(PS1_LIST, { method: 'POST', body: fd });
  if (!r.ok) throw new Error(`Pan-STARRS respondeu ${r.status}`);
  const lines = (await r.text()).trim().split('\n');
  const head = (lines.shift() ?? '').trim().split(/\s+/);
  const ix = (k: string) => head.indexOf(k);
  const iM = ix('mjd'), iF = ix('filter'), iN = ix('filename'), iB = ix('badflag');
  if (iM < 0 || iF < 0 || iN < 0) return [];

  const byMjd = new Map<string, Ps1Exposure>();
  for (const l of lines) {
    const c = l.trim().split(/\s+/);
    if (c.length < head.length || (iB >= 0 && Number(c[iB]) !== 0)) continue;
    const mjd = Number(c[iM]);
    const key = `${mjd.toFixed(5)}${c[iF]}`;
    if (!byMjd.has(key)) byMjd.set(key, { mjd, filter: c[iF], file: c[iN] });
  }

  const groups = new Map<string, Ps1Exposure[]>();
  for (const e of byMjd.values()) {
    const k = `${Math.floor(e.mjd)}|${e.filter}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(e);
  }

  const nights: Ps1Night[] = [];
  for (const exps of groups.values()) {
    if (exps.length < 3) continue;
    exps.sort((a, b) => a.mjd - b.mjd);
    nights.push({
      night: Math.floor(exps[0].mjd),
      filter: exps[0].filter,
      exposures: exps,
      spanMin: (exps[exps.length - 1].mjd - exps[0].mjd) * 1440,
    });
  }
  const pref = (f: string) => {
    const i = FILTER_PREF.indexOf(f);
    return i < 0 ? FILTER_PREF.length : i;
  };
  // 4 exposures over 30+ minutes is the classic asteroid-hunting set
  const score = (n: Ps1Night) => Math.min(n.exposures.length, 4) * 10 + (n.spanMin >= 30 ? 5 : 0) - pref(n.filter);
  return nights.sort((a, b) => score(b) - score(a) || b.night - a.night);
}

/** UT calendar date/time (ISO, no zone) for an MJD. */
export function mjdToIso(mjd: number): string {
  return new Date((mjd - 40587) * 86400000).toISOString().replace('Z', '');
}

function card(key: string, value: string | number, comment = ''): string {
  const v = typeof value === 'number' ? String(value).padStart(20) : `'${value.replace(/'/g, "''").padEnd(8)}'`;
  let c = `${key.padEnd(8)}= ${v}`;
  if (comment) c += ` / ${comment}`;
  return c.slice(0, 80).padEnd(80);
}

/**
 * Adds DATE-OBS, OBJECT, TELESCOP, OBSERVAT and the MPC code to a FITS header
 * (Astrometrica reads DATE-OBS; Astrometry reads MJD-OBS). Keeps the data untouched.
 */
export function addHeaderCards(fits: Bytes, cards: string[]): Bytes {
  const dec = new TextDecoder('latin1');
  let end = -1;
  for (let off = 0; off + 80 <= fits.length; off += 80) {
    if (dec.decode(fits.subarray(off, off + 8)) === 'END     ') {
      end = off;
      break;
    }
  }
  if (end < 0) return fits;
  const headerEnd = Math.ceil((end + 80) / 2880) * 2880;
  const existing = new Set<string>();
  for (let off = 0; off < end; off += 80) existing.add(dec.decode(fits.subarray(off, off + 8)).trim());
  const add = cards.filter((c) => !existing.has(c.slice(0, 8).trim()));
  const body = dec.decode(fits.subarray(0, end)) + add.join('') + 'END'.padEnd(80);
  const newHeaderLen = Math.ceil(body.length / 2880) * 2880;
  const out = new Uint8Array(newHeaderLen + (fits.length - headerEnd));
  const head = body.padEnd(newHeaderLen);
  for (let i = 0; i < newHeaderLen; i++) out[i] = head.charCodeAt(i) & 0xff;
  out.set(fits.subarray(headerEnd), newHeaderLen);
  return out;
}

function readHeaderNumber(fits: Uint8Array, key: string): number | null {
  const dec = new TextDecoder('latin1');
  for (let off = 0; off + 80 <= Math.min(fits.length, 2880 * 12); off += 80) {
    const c = dec.decode(fits.subarray(off, off + 80));
    if (c.startsWith('END     ')) break;
    if (c.slice(0, 8).trim() === key) {
      const v = parseFloat(c.slice(10).split('/')[0]);
      return Number.isFinite(v) ? v : null;
    }
  }
  return null;
}

/** Downloads the exposures of one night as FITS cutouts centred on the field. */
export async function buildPack(
  raDeg: number,
  decDeg: number,
  fovArcmin: number,
  target: string,
  night: Ps1Night,
  onProgress: ProgressFn = () => undefined
): Promise<Ps1Pack> {
  const size = Math.round((fovArcmin * 60) / PIX_ARCSEC);
  const exps = night.exposures.slice(0, 4);
  const files: PackFile[] = [];
  const safeTarget = target.replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) || 'campo';
  for (let k = 0; k < exps.length; k++) {
    onProgress(`Baixando imagem ${k + 1} de ${exps.length} do Pan-STARRS…`);
    const url = `${PS1_CUT}?red=${encodeURIComponent(exps[k].file)}&format=fits&wcs=1&x=${raDeg.toFixed(6)}&y=${decDeg.toFixed(6)}&size=${size}`;
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Pan-STARRS respondeu ${r.status}`);
    let fits = new Uint8Array(await r.arrayBuffer());
    const mjd = readHeaderNumber(fits, 'MJD-OBS') ?? exps[k].mjd;
    fits = addHeaderCards(fits, [
      card('DATE-OBS', mjdToIso(mjd).slice(0, 23), 'UT start of exposure'),
      card('OBJECT', target.slice(0, 60), 'Hadron telescope target'),
      card('TELESCOP', 'PS1', 'Pan-STARRS1, Haleakala'),
      card('OBSERVAT', 'Pan-STARRS1 (F51)', 'MPC observatory code F51'),
      card('FILTER', night.filter, 'PS1 filter'),
      card('ORIGIN', 'Hadron Observatorio', 'hadronobservatory.com'),
    ]);
    const stamp = mjdToIso(mjd).slice(0, 19).replace(/[-:]/g, '').replace('T', '_');
    files.push({ name: `hadron_${safeTarget}_${stamp}_${night.filter}_${k + 1}.fits`, data: fits });
  }
  return { files, night, raDeg, decDeg, fovArcmin, target, createdAt: new Date().toISOString() };
}

export function readmeFor(pack: Ps1Pack): string {
  const n = pack.night;
  return [
    'Hadron Observatório — pacote de imagens para caça a asteroides',
    '',
    `Alvo: ${pack.target}`,
    `Centro (J2000): RA ${pack.raDeg.toFixed(5)}°, Dec ${pack.decDeg.toFixed(5)}°`,
    `Campo: ${pack.fovArcmin}' x ${pack.fovArcmin}', 0.25"/px`,
    `Noite (UT): ${mjdToIso(n.exposures[0].mjd).slice(0, 10)} · filtro ${n.filter} · ${Math.min(4, n.exposures.length)} exposições em ${Math.round(n.spanMin)} min`,
    '',
    'Abra no Astrometry (liastra.com/astrometry) ou no Astrometrica.',
    'Código do observatório (MPC): F51 — Pan-STARRS1, Haleakala.',
    'Regras das campanhas: o relatório vai somente pelo site da IASC, nunca direto ao MPC.',
    '',
    'Arquivos:',
    ...pack.files.map((f) => `  ${f.name}`),
    '',
    'Crédito: Pan-STARRS1 Surveys (PS1) e o arquivo público do PS1 no STScI/MAST.',
  ].join('\r\n');
}

// ---- ZIP (store, no compression) -------------------------------------------------------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(d: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = CRC_TABLE[(c ^ d[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function makeZip(files: PackFile[]): Blob {
  const enc = new TextEncoder();
  const parts: BlobPart[] = [];
  const central: Bytes[] = [];
  let offset = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const name = enc.encode(f.name) as Bytes;
    const crc = crc32(f.data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, f.data.length, true);
    local.setUint32(22, f.data.length, true);
    local.setUint16(26, name.length, true);
    parts.push(local.buffer, name, f.data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint16(12, dosTime, true);
    cen.setUint16(14, dosDate, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, f.data.length, true);
    cen.setUint32(24, f.data.length, true);
    cen.setUint16(28, name.length, true);
    cen.setUint32(42, offset, true);
    const entry = new Uint8Array(46 + name.length);
    entry.set(new Uint8Array(cen.buffer), 0);
    entry.set(name, 46);
    central.push(entry);
    offset += 30 + name.length + f.data.length;
  }
  const cenSize = central.reduce((a, c) => a + c.length, 0);
  const endRec = new DataView(new ArrayBuffer(22));
  endRec.setUint32(0, 0x06054b50, true);
  endRec.setUint16(8, files.length, true);
  endRec.setUint16(10, files.length, true);
  endRec.setUint32(12, cenSize, true);
  endRec.setUint32(16, offset, true);
  return new Blob([...parts, ...central, endRec.buffer], { type: 'application/zip' });
}
