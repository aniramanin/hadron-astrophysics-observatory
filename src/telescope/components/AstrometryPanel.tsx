import { useEffect, useRef, useState } from 'react';
import { Copy, Download, ExternalLink, Loader2, Search, Trash2, X } from 'lucide-react';
import { formatDec, formatRA } from '../astronomy/coordinates.ts';
import {
  buildPack,
  findNights,
  makeZip,
  mjdToIso,
  readmeFor,
  type Ps1Night,
  type Ps1Pack,
} from '../astrometry/ps1Pack.ts';
import {
  ASTROMETRY_HOME,
  deleteResult,
  loadResults,
  openInAstrometry,
  type AstrometryResult,
  type LinkState,
} from '../astrometry/astrometryLink.ts';

interface AstrometryPanelProps {
  raHours: number;
  decDeg: number;
  target: string;
  onClose: () => void;
}

function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const LINK_TEXT: Record<LinkState, string> = {
  idle: '',
  waiting: 'Astrometry aberto em outra aba. Entre com sua conta LIASTRA; as imagens chegam assim que o app abrir.',
  sending: 'Enviando as imagens para o Astrometry…',
  sent: 'Imagens abertas no Astrometry. Meça os objetos e clique em “Enviar relatório para a Hadron”.',
  result: 'Relatório recebido do Astrometry.',
  closed: '',
};

export function AstrometryPanel({ raHours, decDeg, target, onClose }: AstrometryPanelProps) {
  const raDeg = raHours * 15;
  const [fov, setFov] = useState<number>(6);
  const [nights, setNights] = useState<Ps1Night[] | null>(null);
  const [pick, setPick] = useState<number>(0);
  const [pack, setPack] = useState<Ps1Pack | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<{ state: LinkState; detail?: string }>({ state: 'idle' });
  const [results, setResults] = useState<AstrometryResult[]>(() => loadResults());
  const [copied, setCopied] = useState<string | null>(null);
  const searchedFor = useRef<string>('');

  // A new pointing or field size invalidates what was found/built
  useEffect(() => {
    const key = `${raDeg.toFixed(4)}|${decDeg.toFixed(4)}`;
    if (searchedFor.current && searchedFor.current !== key) {
      setNights(null);
      setPack(null);
    }
  }, [raDeg, decDeg]);
  useEffect(() => setPack(null), [fov, pick]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const search = async () => {
    setError(null);
    setBusy('Procurando imagens do Pan-STARRS deste campo…');
    try {
      const ns = await findNights(raDeg, decDeg);
      searchedFor.current = `${raDeg.toFixed(4)}|${decDeg.toFixed(4)}`;
      setNights(ns);
      setPick(0);
      setPack(null);
      if (!ns.length) setError('O Pan-STARRS não tem uma sequência de 3 ou mais imagens na mesma noite deste campo. O levantamento cobre o céu ao norte de −30° de declinação; aponte para outro campo.');
    } catch (e) {
      setError(`Não foi possível consultar o Pan-STARRS (${(e as Error).message}). Tente de novo em instantes.`);
    } finally {
      setBusy(null);
    }
  };

  const prepare = async () => {
    if (!nights || !nights[pick]) return;
    setError(null);
    try {
      const p = await buildPack(raDeg, decDeg, fov, target, nights[pick], (m) => setBusy(m));
      setPack(p);
    } catch (e) {
      setError(`Falha ao baixar as imagens (${(e as Error).message}).`);
    } finally {
      setBusy(null);
    }
  };

  const zip = () => {
    if (!pack) return;
    const enc = new TextEncoder();
    const blob = makeZip([...pack.files, { name: 'LEIA-ME.txt', data: enc.encode(readmeFor(pack)) as Uint8Array<ArrayBuffer> }]);
    const date = mjdToIso(pack.night.exposures[0].mjd).slice(0, 10);
    download(`hadron_${target.replace(/[^\w.-]+/g, '_').slice(0, 24)}_${date}_${pack.night.filter}.zip`, blob);
  };

  const open = () => {
    if (!pack) return;
    openInAstrometry(pack, {
      onState: (state, detail) => setLink({ state, detail }),
      onResult: () => setResults(loadResults()),
    });
  };

  const copy = async (r: AstrometryResult) => {
    try {
      await navigator.clipboard.writeText(r.mpc80);
      setCopied(r.id);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      /* clipboard blocked: the download button still works */
    }
  };

  const sizeMb = ((((fov * 60) / 0.25) ** 2 * 4 * 4) / 1e6).toFixed(0);

  return (
    <div className="astro-backdrop" role="dialog" aria-modal="true" aria-label="Enviar para o Astrometry" onClick={onClose}>
      <div className="astro-modal" onClick={(e) => e.stopPropagation()}>
        <div className="astro-head">
          <div>
            <p className="astro-kicker">Caça a asteroides</p>
            <h2 className="astro-title">Telescópio → Astrometry</h2>
          </div>
          <button type="button" className="astro-close" onClick={onClose} aria-label="Fechar">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="astro-body">
          <p className="astro-text">
            Monta um pacote com 4 imagens reais do <strong data-no-i18n>Pan-STARRS</strong> tiradas na mesma noite, do campo para onde o
            telescópio está apontando. O pacote abre no <strong data-no-i18n>Astrometry</strong> da LIASTRA ou no Astrometrica, para piscar,
            medir e gerar o relatório MPC.
          </p>

          <div className="astro-field">
            <div>
              <span className="astro-label">Campo</span>
              <span className="astro-value" data-no-i18n>{target}</span>
            </div>
            <div>
              <span className="astro-label">RA / Dec</span>
              <span className="astro-value mono" data-no-i18n>
                {formatRA(raHours)} {formatDec(decDeg)}
              </span>
            </div>
            <label>
              <span className="astro-label">Tamanho</span>
              <select value={fov} onChange={(e) => setFov(Number(e.target.value))} className="astro-select">
                {[4, 6, 8, 10].map((v) => (
                  <option key={v} value={v}>
                    {v}′ × {v}′
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="astro-actions">
            <button type="button" className="astro-btn" onClick={search} disabled={!!busy}>
              <Search className="w-3.5 h-3.5" /> Procurar imagens deste campo
            </button>
          </div>

          {nights && nights.length > 0 && (
            <div className="astro-nights">
              <p className="astro-label">Escolha a noite (UT)</p>
              <div className="astro-night-list">
                {nights.slice(0, 8).map((n, i) => (
                  <label key={`${n.night}${n.filter}`} className={`astro-night${i === pick ? ' is-on' : ''}`}>
                    <input type="radio" name="astro-night" checked={i === pick} onChange={() => setPick(i)} />
                    <span className="mono" data-no-i18n>{mjdToIso(n.exposures[0].mjd).slice(0, 10)}</span>
                    <span>filtro {n.filter}</span>
                    <span>{Math.min(4, n.exposures.length)} imagens</span>
                    <span>{Math.round(n.spanMin)} min</span>
                  </label>
                ))}
              </div>
              <div className="astro-actions">
                <button type="button" className="astro-btn astro-btn-primary" onClick={prepare} disabled={!!busy || !!pack}>
                  {pack ? 'Pacote pronto' : `Preparar pacote (~${sizeMb} MB)`}
                </button>
              </div>
            </div>
          )}

          {pack && (
            <div className="astro-ready">
              <p className="astro-text">
                {pack.files.length} imagens FITS com coordenadas (WCS), data e hora de cada exposição e código do observatório
                F51 (Pan-STARRS1).
              </p>
              <div className="astro-actions">
                <button type="button" className="astro-btn astro-btn-primary" onClick={open}>
                  <ExternalLink className="w-3.5 h-3.5" /> Abrir no Astrometry
                </button>
                <button type="button" className="astro-btn" onClick={zip}>
                  <Download className="w-3.5 h-3.5" /> Baixar ZIP (Astrometrica)
                </button>
              </div>
            </div>
          )}

          {busy && (
            <p className="astro-status">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> {busy}
            </p>
          )}
          {link.state !== 'idle' && (link.detail || LINK_TEXT[link.state]) && (
            <p className={`astro-status${link.state === 'closed' ? ' is-warn' : ''}`}>
              {link.detail || LINK_TEXT[link.state]}
            </p>
          )}
          {error && <p className="astro-status is-warn">{error}</p>}

          <div className="astro-results">
            <p className="astro-label">Relatórios recebidos do Astrometry</p>
            {results.length === 0 ? (
              <p className="astro-muted">
                Nenhum ainda. Depois de medir no Astrometry, clique em “Enviar relatório para a Hadron”. Sem conta LIASTRA?{' '}
                <a href={ASTROMETRY_HOME} target="_blank" rel="noreferrer">
                  Peça acesso
                </a>
                .
              </p>
            ) : (
              results.map((r) => (
                <div key={r.id} className="astro-result">
                  <div className="astro-result-head">
                    <strong data-no-i18n>{r.target}</strong>
                    <span className="mono" data-no-i18n>
                      {r.night} · {r.filter} · {r.obsCode}
                    </span>
                    <span>{r.measurements.length} {r.measurements.length === 1 ? "medida" : "medidas"}</span>
                  </div>
                  {r.synthetic && <p className="astro-status is-warn">Imagens de treino: não envie este relatório à IASC.</p>}
                  <pre className="astro-mpc" data-no-i18n>{r.mpc80 || '—'}</pre>
                  <div className="astro-actions">
                    <button type="button" className="astro-btn" onClick={() => copy(r)} disabled={!r.mpc80}>
                      <Copy className="w-3.5 h-3.5" /> {copied === r.id ? 'Copiado' : 'Copiar relatório MPC'}
                    </button>
                    <button
                      type="button"
                      className="astro-btn"
                      onClick={() => download('MPCReport.txt', new Blob([r.mpc80], { type: 'text/plain' }))}
                      disabled={!r.mpc80}
                    >
                      <Download className="w-3.5 h-3.5" /> MPCReport.txt
                    </button>
                    <button type="button" className="astro-btn astro-btn-ghost" onClick={() => setResults(deleteResult(r.id))} aria-label="Apagar relatório">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
            <p className="astro-muted">Nas campanhas IASC / Caça Asteroides, o relatório vai somente pelo site da IASC, nunca direto ao MPC.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
