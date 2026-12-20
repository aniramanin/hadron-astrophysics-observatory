import { useEffect, useRef, useState } from 'react';
import { Copy, Download, ExternalLink, FileText, Loader2, Printer, Search, Send, Trash2, X } from 'lucide-react';
import { formatDec, formatRA } from '../astronomy/coordinates.ts';
import { DEPARTMENTS } from '../../ui/site.ts';
import { getAuthState } from '../../auth/auth.ts';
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
  astrometryWindowOpen,
  deleteResult,
  loadResults,
  loadTeam,
  openInAstrometry,
  saveResult,
  saveTeam,
  submitToIcbs,
  teamComplete,
  type AstrometryResult,
  type LinkState,
  type ReportTeam,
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

const DEPT_NAMES = DEPARTMENTS.map((d) => d.name);

/** Department of the signed-in person, when the account is tied to exactly one. */
function myDepartment(): string {
  const deps = getAuthState().departments;
  if (deps && deps.length === 1) return DEPARTMENTS.find((d) => d.id === deps[0])?.name ?? '';
  return '';
}

const LINK_TEXT: Record<LinkState, string> = {
  idle: '',
  waiting: 'Astrometry aberto em outra aba. Entre com sua conta LIASTRA; as imagens chegam assim que o app abrir.',
  sending: 'Enviando as imagens para o Astrometry…',
  sent: 'Imagens abertas no Astrometry. Meça os objetos e clique em “Enviar relatório para a Hadron”. Deixe a aba do Astrometry aberta até enviar ao ICBS.',
  result: 'Relatório recebido do Astrometry.',
  closed: '',
};

function TeamFields({ team, onChange, compact = false }: { team: ReportTeam; onChange: (t: ReportTeam) => void; compact?: boolean }) {
  const set = (k: keyof ReportTeam) => (e: { target: { value: string } }) => onChange({ ...team, [k]: e.target.value });
  return (
    <div className="astro-team">
      <label>
        <span className="astro-label">Quem pesquisou</span>
        <input className="astro-input" value={team.researchers} onChange={set('researchers')} placeholder="Nomes, separados por vírgula" />
      </label>
      <label>
        <span className="astro-label">Quem fez a análise</span>
        <input className="astro-input" value={team.analysts} onChange={set('analysts')} placeholder="Nomes, separados por vírgula" />
      </label>
      <label>
        <span className="astro-label">Departamento</span>
        <select className="astro-input" value={team.department} onChange={set('department')}>
          <option value="">Escolha…</option>
          {DEPT_NAMES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
          {team.department && !DEPT_NAMES.includes(team.department) && <option value={team.department}>{team.department}</option>}
        </select>
      </label>
      <label>
        <span className="astro-label">Projeto</span>
        <input className="astro-input" value={team.project} onChange={set('project')} placeholder="Ex.: Caça Asteroides 2026" />
      </label>
      {!compact && (
        <label className="astro-team-wide">
          <span className="astro-label">Observações</span>
          <textarea className="astro-input" rows={2} value={team.notes} onChange={set('notes')} />
        </label>
      )}
    </div>
  );
}

// the report's own print button needs JS, which the sandbox blocks; the viewer bar has one instead
const HIDE_INNER_PRINT = '<style>[onclick*="print"]{display:none!important}</style>';

function ReportViewer({ html, title, onClose }: { html: string; title: string; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  return (
    <div className="astro-viewer" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
      <div className="astro-viewer-bar">
        <strong data-no-i18n>{title}</strong>
        <div className="astro-actions">
          <button type="button" className="astro-btn" onClick={() => frame.current?.contentWindow?.print()}>
            <Printer className="w-3.5 h-3.5" /> Imprimir / salvar PDF
          </button>
          <button type="button" className="astro-close" onClick={onClose} aria-label="Fechar">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      {/* no scripts: the report is static HTML from the Astrometry */}
      <iframe ref={frame} className="astro-viewer-frame" title={title} sandbox="allow-same-origin allow-modals" srcDoc={html + HIDE_INNER_PRINT} />
    </div>
  );
}

function ResultCard({ r, onChange, onDelete }: { r: AstrometryResult; onChange: (r: AstrometryResult) => void; onDelete: () => void }) {
  const [tab, setTab] = useState<'full' | 'iasc'>(r.fullHtml ? 'full' : 'iasc');
  const [team, setTeam] = useState<ReportTeam>(() => ({ ...loadTeam(), ...Object.fromEntries(Object.entries(r.team ?? {}).filter(([, v]) => v)) }));
  const [viewing, setViewing] = useState(false);
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<{ text: string; warn?: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const iasc = r.iascText || r.mpc80;
  const base = `hadron_${r.reportId || r.id}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(iasc);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: download still works */
    }
  };

  const sendIcbs = async () => {
    setMsg(null);
    if (!teamComplete(team)) {
      setMsg({ text: 'Preencha quem pesquisou, quem fez a análise e o departamento.', warn: true });
      return;
    }
    saveTeam(team);
    setSending(true);
    try {
      const { id } = await submitToIcbs(r.reportId, team);
      const next: AstrometryResult = { ...r, team, icbs: { state: 'sent', at: new Date().toISOString(), id } };
      await saveResult(next);
      onChange(next);
      setMsg({ text: `Relatório enviado ao ICBS${id ? ` (nº ${id})` : ''}. A coordenação recebeu o aviso.` });
    } catch (e) {
      const next: AstrometryResult = { ...r, team };
      await saveResult(next);
      onChange(next);
      setMsg({ text: (e as Error).message, warn: true });
    } finally {
      setSending(false);
    }
  };

  const canSend = !!r.reportId && !r.synthetic;

  return (
    <div className="astro-result">
      <div className="astro-result-head">
        <strong data-no-i18n>{r.target}</strong>
        <span className="mono" data-no-i18n>
          {r.reportId || r.night} · {r.filter} · {r.obsCode}
        </span>
        <span>
          {r.measurements.length} {r.measurements.length === 1 ? 'medida' : 'medidas'}
        </span>
        {r.icbs?.state === 'sent' && <span className="astro-pill">Enviado ao ICBS</span>}
      </div>
      {r.synthetic && <p className="astro-status is-warn">Imagens de treino: este relatório não vale para a IASC nem para o ICBS.</p>}

      <div className="astro-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'full'} className={tab === 'full' ? 'is-on' : ''} onClick={() => setTab('full')}>
          Relatório completo (Hadron)
        </button>
        <button type="button" role="tab" aria-selected={tab === 'iasc'} className={tab === 'iasc' ? 'is-on' : ''} onClick={() => setTab('iasc')}>
          Relatório padrão (IASC)
        </button>
      </div>

      {tab === 'full' ? (
        r.fullHtml ? (
          <div className="astro-actions">
            <button type="button" className="astro-btn astro-btn-primary" onClick={() => setViewing(true)}>
              <FileText className="w-3.5 h-3.5" /> Ver relatório completo
            </button>
            <button type="button" className="astro-btn" onClick={() => download(`${base}.html`, new Blob([r.fullHtml ?? ''], { type: 'text/html' }))}>
              <Download className="w-3.5 h-3.5" /> HTML
            </button>
            {r.full && (
              <button
                type="button"
                className="astro-btn"
                onClick={() => download(`${base}.json`, new Blob([JSON.stringify(r.full, null, 2)], { type: 'application/json' }))}
              >
                <Download className="w-3.5 h-3.5" /> JSON
              </button>
            )}
          </div>
        ) : (
          <p className="astro-muted">Este relatório veio de uma versão anterior do Astrometry e tem só o padrão IASC.</p>
        )
      ) : (
        <>
          <pre className="astro-mpc" data-no-i18n>{iasc || '—'}</pre>
          <div className="astro-actions">
            <button type="button" className="astro-btn" onClick={copy} disabled={!iasc}>
              <Copy className="w-3.5 h-3.5" /> {copied ? 'Copiado' : 'Copiar relatório'}
            </button>
            <button type="button" className="astro-btn" onClick={() => download('MPCReport.txt', new Blob([iasc], { type: 'text/plain' }))} disabled={!iasc}>
              <Download className="w-3.5 h-3.5" /> MPCReport.txt
            </button>
          </div>
          <p className="astro-muted">Nas campanhas IASC / Caça Asteroides, este relatório vai somente pelo site da IASC, nunca direto ao MPC.</p>
        </>
      )}

      <div className="astro-finalize">
        <p className="astro-label">Finalizar relatório</p>
        <TeamFields team={team} onChange={setTeam} />
        <div className="astro-actions">
          <button type="button" className="astro-btn astro-btn-primary" onClick={sendIcbs} disabled={sending || !canSend}>
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}{' '}
            {r.icbs?.state === 'sent' ? 'Enviar ao ICBS de novo' : 'Enviar ao ICBS'}
          </button>
          <button type="button" className="astro-btn astro-btn-ghost" onClick={onDelete} aria-label="Apagar relatório">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
        {!r.reportId && <p className="astro-muted">Este relatório veio de uma versão anterior do Astrometry e não pode ser enviado ao ICBS por aqui.</p>}
        {canSend && !astrometryWindowOpen() && r.icbs?.state !== 'sent' && (
          <p className="astro-muted">O envio é feito pela aba do Astrometry, que precisa continuar aberta desde a medição.</p>
        )}
        {r.icbs?.state === 'sent' && !msg && (
          <p className="astro-muted">
            Enviado em {new Date(r.icbs.at).toLocaleString()}
            {r.icbs.id ? ` · nº ${r.icbs.id}` : ''}.
          </p>
        )}
        {msg && <p className={`astro-status${msg.warn ? ' is-warn' : ''}`}>{msg.text}</p>}
      </div>

      {viewing && r.fullHtml && <ReportViewer html={r.fullHtml} title={`Relatório ${r.reportId || r.target}`} onClose={() => setViewing(false)} />}
    </div>
  );
}

export function AstrometryPanel({ raHours, decDeg, target, onClose }: AstrometryPanelProps) {
  const raDeg = raHours * 15;
  const [fov, setFov] = useState<number>(6);
  const [nights, setNights] = useState<Ps1Night[] | null>(null);
  const [pick, setPick] = useState<number>(0);
  const [pack, setPack] = useState<Ps1Pack | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<{ state: LinkState; detail?: string }>({ state: 'idle' });
  const [results, setResults] = useState<AstrometryResult[]>([]);
  const [team, setTeam] = useState<ReportTeam>(() => {
    const t = loadTeam();
    return t.department ? t : { ...t, department: myDepartment() };
  });
  const searchedFor = useRef<string>('');

  useEffect(() => {
    void loadResults().then(setResults);
  }, []);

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
      if (e.key === 'Escape' && !document.querySelector('.astro-viewer')) onClose();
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
    saveTeam(team);
    openInAstrometry(
      pack,
      {
        onState: (state, detail) => setLink({ state, detail }),
        onResult: () => void loadResults().then(setResults),
      },
      team
    );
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
            medir e gerar o relatório.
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
              <p className="astro-label">Equipe (vai junto para o relatório do Astrometry)</p>
              <TeamFields team={team} onChange={setTeam} compact />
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
            <p className={`astro-status${link.state === 'closed' ? ' is-warn' : ''}`}>{link.detail || LINK_TEXT[link.state]}</p>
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
                <ResultCard
                  key={r.id}
                  r={r}
                  onChange={(next) => setResults((all) => all.map((x) => (x.id === next.id ? next : x)))}
                  onDelete={async () => {
                    if (!confirm('Apagar este relatório da Hadron? (o que já foi enviado ao ICBS continua lá)')) return;
                    await deleteResult(r.id);
                    setResults(await loadResults());
                  }}
                />
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
