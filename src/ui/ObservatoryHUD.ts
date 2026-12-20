import {
  ArxivPaper,
  ExoplanetRecord,
  FitsImageResult,
  IntegrationMethod,
  SavedExperiment,
  SimbadRecord,
  SimulationModuleId,
  SimulationOutput,
  UnitSystem,
  WorkspaceDocument,
} from '../types.ts';
import { CONSTANTS, formatScientific } from '../engine/constants.ts';
import { SIMULATION_MODULES, getDefaultParams } from '../engine/physicsRegistry.ts';
import {
  benchmarkKeplerIntegrators,
  fftRadix2,
  kerrMetricTensor,
  monteCarloUncertainty,
  solveDiffusionPDE1D,
} from '../engine/mathEngine.ts';
import {
  analyzeDocumentWithGemini,
  queryArxivPapers,
  queryExoplanetArchive,
  queryGeminiSearchGrounding,
  querySimbadArchive,
  semanticSearchWorkspace,
} from '../data/observatoryApi.ts';
import { generateSyntheticTestFitsBuffer, parseFitsBuffer } from '../data/fitsParser.ts';
import {
  ParsedTable,
  exportSimulationCsv,
  exportSimulationJson,
  exportSimulationMarkdownReport,
  parseTabularText,
  triggerFileDownload,
} from '../data/tabularParser.ts';
import { HadronLabScene } from '../scene/HadronLabScene.ts';
import { renderScientificChart } from './scientificChart.ts';
import { LOCALES, getLocale, onLocaleChange, setLocale } from '../i18n/i18n.ts';
import { createElement } from 'react';
import { createRoot, Root } from 'react-dom/client';
import BlackHoleLabApp from '../blackhole/BlackHoleLabApp.tsx';
import StellarLabApp from '../stellar/StellarLabApp.tsx';
import TelescopeObservatoryApp from '../telescope/TelescopeObservatoryApp.tsx';
import PlanetaryLabApp from '../planetary/PlanetaryLabApp.tsx';
import {
  FitsColormap,
  FitsStretchMode,
  renderFitsHistogram,
  renderFitsImage,
} from './fitsCanvas.ts';

const ICONS = {
  globe: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.3" stroke="currentColor" stroke-width="1.2"/><path d="M1.8 8h12.4M8 1.7c1.8 1.8 2.6 3.9 2.6 6.3S9.8 12.5 8 14.3M8 1.7C6.2 3.5 5.4 5.6 5.4 8s.8 4.5 2.6 6.3" stroke="currentColor" stroke-width="1.2"/></svg>`,
  logo: `<svg class="hud-brand-mark" viewBox="0 0 32 32" fill="none" aria-hidden="true"><circle cx="16" cy="16" r="4.2" fill="currentColor"/><ellipse cx="16" cy="16" rx="14" ry="5.6" stroke="currentColor" stroke-width="1.4" transform="rotate(-28 16 16)"/><ellipse cx="16" cy="16" rx="14" ry="5.6" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.1" transform="rotate(32 16 16)"/><circle cx="27.4" cy="10.2" r="1.6" fill="#ffffff"/></svg>`,
  arrow: `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  target: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-width="1.3"/><circle cx="8" cy="8" r="1.6" fill="currentColor"/><path d="M8 0.5v3M8 12.5v3M0.5 8h3M12.5 8h3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  ruler: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 11.5 11.5 2 14 4.5 4.5 14z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M5 9.5l1.2 1.2M7 7.5l1.6 1.6M9 5.5l1.2 1.2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>`,
};

const TAB_LABELS: Record<string, string> = {
  [SimulationModuleId.LAB_DASHBOARD]: 'Observatório',
  [SimulationModuleId.TELESCOPE]: 'Telescópio',
  [SimulationModuleId.STELLAR]: 'Estelar',
  [SimulationModuleId.BLACK_HOLE]: 'Buracos Negros',
  [SimulationModuleId.PLANETARY]: 'Sistema Solar',
  [SimulationModuleId.COSMOLOGY]: 'Cosmologia',
  [SimulationModuleId.GALACTIC]: 'Galáctico',
  [SimulationModuleId.ISM]: 'Nebulosas / ISM',
  [SimulationModuleId.NEO]: 'Asteroides & NEOs',
  [SimulationModuleId.NUMERICAL]: 'Lab Numérico',
  [SimulationModuleId.DATA_REPO]: 'Arquivos & FITS',
  [SimulationModuleId.WORKSPACE]: 'Workspace & IA',
};

const NAV_GROUPS: SimulationModuleId[][] = [
  [SimulationModuleId.LAB_DASHBOARD],
  [SimulationModuleId.TELESCOPE, SimulationModuleId.STELLAR, SimulationModuleId.BLACK_HOLE, SimulationModuleId.PLANETARY],
  [SimulationModuleId.COSMOLOGY, SimulationModuleId.GALACTIC, SimulationModuleId.ISM, SimulationModuleId.NEO],
  [SimulationModuleId.NUMERICAL, SimulationModuleId.DATA_REPO, SimulationModuleId.WORKSPACE],
];

const TELESCOPE_COPY =
  'Aponte um telescópio virtual para qualquer alvo do céu com imagens reais do survey DSS2, montagem equatorial, óptica configurável e calendário astronômico.';

const MODULE_COPY: Record<string, { title: string; desc: string; tag: string }> = {
  [SimulationModuleId.STELLAR]: {
    tag: 'Estelar',
    title: 'Evolução Estelar & Diagrama H-R',
    desc: 'Acompanhe uma estrela da nebulosa ao remanescente final: fusão, equilíbrio hidrostático e pressão de degenerescência em 3D.',
  },
  [SimulationModuleId.BLACK_HOLE]: {
    tag: 'Relatividade',
    title: 'Horizonte Relativístico',
    desc: 'Dilatação temporal nas métricas de Schwarzschild e Kerr, sondas em órbita e curvas de tempo próprio perto do horizonte.',
  },
  [SimulationModuleId.COSMOLOGY]: {
    tag: 'Cosmologia',
    title: 'Cosmologia FLRW & Expansão',
    desc: 'Equações de Friedmann, fator de escala, redshift e distâncias cosmológicas para diferentes conteúdos de matéria e energia escura.',
  },
  [SimulationModuleId.GALACTIC]: {
    tag: 'Galáctico',
    title: 'Curvas de Rotação & Matéria Escura',
    desc: 'Modele discos, bojos e halos NFW e compare a curva de rotação prevista com a observada.',
  },
  [SimulationModuleId.PLANETARY]: {
    tag: 'Planetário',
    title: 'Sistema Solar Kepleriano 3D',
    desc: 'Órbitas reais a partir de elementos J2000, propagação temporal e telemetria de cada planeta em uma cena 3D interativa.',
  },
  [SimulationModuleId.ISM]: {
    tag: 'Meio Interestelar',
    title: 'Nebulosas & Ionização de Strömgren',
    desc: 'Esferas de Strömgren, regiões HII e estabilidade de nuvens moleculares pelo critério de Jeans.',
  },
  [SimulationModuleId.NEO]: {
    tag: 'Defesa Planetária',
    title: 'Asteroides, NEOs & Impactos',
    desc: 'Perturbações orbitais de objetos próximos da Terra, energia de impacto e dimensionamento de crateras.',
  },
};

const STORAGE_EXPERIMENTS_KEY = 'hadron_lab_experiments_v1';
const STORAGE_DOCS_KEY = 'hadron_lab_workspace_docs_v1';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export class ObservatoryHUD {
  private scene: HadronLabScene;
  private root: HTMLElement;
  private topbarEl!: HTMLElement;
  private bodyEl!: HTMLElement;
  private hudVisible = true;

  private activeTab: SimulationModuleId = SimulationModuleId.LAB_DASHBOARD;
  private rightSimTab: 'telemetry' | 'verification' = 'telemetry';
  private dataSubTab: 'exoplanets' | 'simbad' | 'arxiv' | 'fits' = 'exoplanets';
  private unitSystem: UnitSystem = UnitSystem.ASTRO;

  // Data state
  private exoplanets: ExoplanetRecord[] = [];
  private simbadRecords: SimbadRecord[] = [];
  private arxivPapers: ArxivPaper[] = [];
  private currentFits: FitsImageResult | null = null;
  private fitsStretch: FitsStretchMode = 'asinh';
  private fitsColormap: FitsColormap = 'cyan';
  private parsedTable: { fileName: string; table: ParsedTable } | null = null;
  private archiveStatus = '';
  private archiveError = '';

  // Numerical lab state
  private numMethod: IntegrationMethod = IntegrationMethod.RK4;
  private numEccentricity = 0.45;
  private numOrbits = 3;
  private numSteps = 120;
  private pdeDiffusivity = 0.08;
  private kerrR = 3.5;
  private kerrA = 0.9;

  // Workspace & AI state
  private experiments: SavedExperiment[] = [];
  private workspaceDocs: WorkspaceDocument[] = [];
  private compareIds: string[] = [];
  private aiGroundingResult: {
    text: string;
    groundingChunks: Array<{ title: string; uri: string }>;
    model: string;
  } | null = null;
  private aiDocResult = '';
  private aiSemanticResults: Array<{ id: string; title: string; score: number }> = [];
  private aiStatus = '';
  private aiError = '';

  // React root for embedded 3D React simulators (Horizonte Relativístico / Stellar)
  private reactRoot: Root | null = null;
  private reactHostEl: HTMLElement | null = null;
  private reactModuleId: SimulationModuleId | null = null;

  constructor(scene: HadronLabScene) {
    this.scene = scene;
    this.loadWorkspaceStorage();

    const mount = document.getElementById('root') ?? document.body;
    this.root = el('div', 'hadron-hud-root');
    this.root.id = 'hadron-hud';
    mount.appendChild(this.root);

    this.buildShell();
    this.render();
    this.startClock();
    onLocaleChange(() => {
      if (this.isReactModule(this.activeTab)) this.renderTopbar();
      else this.render();
    });

    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        if (this.isReactModule(this.activeTab)) return;
        this.toggleHud();
      }
    });
  }

  public syncFromScene(moduleId: SimulationModuleId, _output: SimulationOutput): void {
    if (SIMULATION_MODULES[moduleId] && this.isPhysicsModule(this.activeTab)) {
      this.activeTab = moduleId;
    }
    this.render();
  }

  private isPhysicsModule(id: SimulationModuleId): boolean {
    return Boolean(SIMULATION_MODULES[id]);
  }

  private isReactModule(id: SimulationModuleId): boolean {
    return (
      id === SimulationModuleId.BLACK_HOLE ||
      id === SimulationModuleId.STELLAR ||
      id === SimulationModuleId.TELESCOPE ||
      id === SimulationModuleId.PLANETARY
    );
  }

  private loadWorkspaceStorage(): void {
    try {
      const rawExp = localStorage.getItem(STORAGE_EXPERIMENTS_KEY);
      if (rawExp) this.experiments = JSON.parse(rawExp) as SavedExperiment[];
      const rawDocs = localStorage.getItem(STORAGE_DOCS_KEY);
      if (rawDocs) this.workspaceDocs = JSON.parse(rawDocs) as WorkspaceDocument[];
    } catch {
      this.experiments = [];
      this.workspaceDocs = [];
    }
  }

  private saveWorkspaceStorage(): void {
    try {
      localStorage.setItem(STORAGE_EXPERIMENTS_KEY, JSON.stringify(this.experiments));
      localStorage.setItem(STORAGE_DOCS_KEY, JSON.stringify(this.workspaceDocs));
    } catch {
      // Ignore storage quota errors silently
    }
  }

  private toggleHud(): void {
    this.hudVisible = !this.hudVisible;
    this.render();
  }

  private buildShell(): void {
    this.topbarEl = el('header', 'hud-topbar');
    this.bodyEl = el('main', 'hud-body');
    this.root.append(this.topbarEl, this.bodyEl);
  }

  private unmountReactLab(): void {
    if (this.reactRoot) {
      this.reactRoot.unmount();
      this.reactRoot = null;
    }
    this.reactHostEl = null;
    this.reactModuleId = null;
  }

  private render(): void {
    this.renderTopbar();

    if (this.isReactModule(this.activeTab)) {
      this.scene.setViewportSuppressed(true);
      this.hudVisible = true;
      this.bodyEl.classList.remove('hud-hidden');
      this.bodyEl.classList.add('hud-body-bh');

      if (
        !this.reactHostEl ||
        !this.bodyEl.contains(this.reactHostEl) ||
        this.reactModuleId !== this.activeTab
      ) {
        this.unmountReactLab();
        this.bodyEl.replaceChildren();
        const host = el('div', 'hud-bh-host');
        this.bodyEl.appendChild(host);
        this.reactHostEl = host;
        this.reactModuleId = this.activeTab;
        this.reactRoot = createRoot(host);
        const AppComponent =
          this.activeTab === SimulationModuleId.STELLAR
            ? StellarLabApp
            : this.activeTab === SimulationModuleId.TELESCOPE
              ? TelescopeObservatoryApp
              : this.activeTab === SimulationModuleId.PLANETARY
                ? PlanetaryLabApp
                : BlackHoleLabApp;
        this.reactRoot.render(createElement(AppComponent));
      }
      return;
    }

    this.scene.setViewportSuppressed(false);
    this.unmountReactLab();
    this.bodyEl.classList.remove('hud-body-bh');
    this.bodyEl.replaceChildren();
    if (!this.hudVisible) {
      this.bodyEl.classList.add('hud-hidden');
      return;
    }
    this.bodyEl.classList.remove('hud-hidden');

    if (this.activeTab === SimulationModuleId.LAB_DASHBOARD) {
      this.renderDashboard();
    } else if (this.activeTab === SimulationModuleId.NUMERICAL) {
      this.renderNumericalWorkbench();
    } else if (this.activeTab === SimulationModuleId.DATA_REPO) {
      this.renderDataRepository();
    } else if (this.activeTab === SimulationModuleId.WORKSPACE) {
      this.renderWorkspace();
    } else {
      this.renderSimulationModule(this.activeTab);
    }
  }

  private renderTopbar(): void {
    this.topbarEl.replaceChildren();

    const row = el('div', 'hud-topbar-row');

    const brand = el('button', 'hud-brand');
    brand.type = 'button';
    brand.setAttribute('aria-label', 'Hadron — voltar ao Observatório');
    brand.innerHTML = `${ICONS.logo}<span class="hud-brand-text"><span class="hud-brand-title">Hadron</span><span class="hud-brand-sub">Astrophysics Observatory</span></span>`;
    brand.addEventListener('click', () => this.goTo(SimulationModuleId.LAB_DASHBOARD));

    const telemetry = el('div', 'hud-telemetry');
    const telItem = (k: string, v: string, valueClass = '') => {
      const item = el('div', 'hud-tel-item');
      item.append(el('span', 'hud-tel-k', k), el('span', `hud-tel-v ${valueClass}`.trim(), v));
      return item;
    };
    const status = el('div', 'hud-tel-item');
    const statusVal = el('span', 'hud-tel-v hud-status');
    statusVal.append(el('span', 'hud-status-dot'), document.createTextNode('Nominal'));
    status.append(el('span', 'hud-tel-k', 'Sistemas'), statusVal);
    const now = new Date();
    telemetry.append(
      status,
      telItem('UTC', this.formatUtc(now), 'hud-clock-utc'),
      telItem('Data Juliana', this.formatJulian(now), 'hud-clock-jd'),
      telItem('Módulo', this.tabLabel(this.activeTab))
    );

    const actions = el('div', 'hud-top-actions');
    actions.appendChild(this.buildLanguageSwitch());
    if (!this.isReactModule(this.activeTab)) {
      const unitBtn = el('button', 'hud-chip-btn');
      unitBtn.type = 'button';
      unitBtn.title = 'Alternar sistema de unidades';
      unitBtn.innerHTML = `${ICONS.ruler}<span class="hud-chip-label">${this.unitSystem === UnitSystem.SI ? 'SI' : 'Astro / SI'}</span>`;
      unitBtn.addEventListener('click', () => {
        this.unitSystem = this.unitSystem === UnitSystem.SI ? UnitSystem.ASTRO : UnitSystem.SI;
        this.render();
      });

      const toggleBtn = el('button', 'hud-chip-contrast');
      toggleBtn.type = 'button';
      toggleBtn.title = 'Mostrar/ocultar painéis (tecla H)';
      toggleBtn.innerHTML = `<span class="hud-chip-label">${this.hudVisible ? 'Viewport 3D' : 'Mostrar Painéis'}</span><span class="hud-kbd">H</span>`;
      toggleBtn.addEventListener('click', () => this.toggleHud());

      actions.append(unitBtn, toggleBtn);
    }
    row.append(brand, telemetry, actions);

    const nav = el('nav', 'hud-nav');
    nav.setAttribute('aria-label', 'Módulos do observatório');
    let index = 0;
    NAV_GROUPS.forEach((group, gi) => {
      if (gi > 0) nav.appendChild(el('span', 'hud-nav-sep'));
      const groupEl = el('div', 'hud-nav-group');
      for (const id of group) {
        index += 1;
        const active = this.activeTab === id;
        const btn = el('button', `hud-nav-btn${active ? ' active' : ''}`);
        btn.type = 'button';
        if (active) btn.setAttribute('aria-current', 'page');
        btn.append(el('span', 'hud-nav-idx', String(index).padStart(2, '0')), document.createTextNode(TAB_LABELS[id]));
        btn.addEventListener('click', () => this.goTo(id));
        groupEl.appendChild(btn);
      }
      nav.appendChild(groupEl);
    });

    this.topbarEl.append(row, nav);
    const activeBtn = nav.querySelector<HTMLElement>('.hud-nav-btn.active');
    if (activeBtn) {
      requestAnimationFrame(() => activeBtn.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    }
  }

  private buildLanguageSwitch(): HTMLElement {
    const wrap = el('div', 'hud-lang');
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('data-no-i18n', '');
    wrap.setAttribute('aria-label', 'Language · Idioma');
    const icon = el('span', 'hud-lang-icon');
    icon.innerHTML = ICONS.globe;
    wrap.appendChild(icon);
    const current = getLocale();
    for (const loc of LOCALES) {
      const b = el('button', `hud-lang-btn${loc.id === current ? ' active' : ''}`, loc.label);
      b.type = 'button';
      b.title = loc.name;
      b.setAttribute('aria-pressed', String(loc.id === current));
      b.addEventListener('click', () => setLocale(loc.id));
      wrap.appendChild(b);
    }
    return wrap;
  }

  private goTo(id: SimulationModuleId): void {
    this.activeTab = id;
    if (this.isPhysicsModule(id)) {
      this.scene.setActiveModule(id);
    } else {
      this.render();
    }
  }

  private tabLabel(id: SimulationModuleId): string {
    return TAB_LABELS[id] ?? 'Observatório';
  }

  private formatUtc(d: Date): string {
    return d.toISOString().slice(11, 19);
  }

  private formatJulian(d: Date): string {
    return (d.getTime() / 86400000 + 2440587.5).toFixed(4);
  }

  private startClock(): void {
    window.setInterval(() => {
      const now = new Date();
      this.root.querySelectorAll('.hud-clock-utc').forEach((n) => (n.textContent = this.formatUtc(now)));
      this.root.querySelectorAll('.hud-clock-jd').forEach((n) => (n.textContent = this.formatJulian(now)));
    }, 1000);
  }

  private renderDashboard(): void {
    const panel = el('section', 'hud-full-card hud-dash');

    // ---------- Hero ----------
    const hero = el('div', 'hud-dash-hero');
    const copy = el('div', 'hud-dash-copy');
    const title = el('h1', 'hud-dash-title');
    title.innerHTML = 'Explore o Universo<br/>pela <em>física real</em>.';
    copy.append(
      el('span', 'hud-eyebrow', 'Mission Control · Astrofísica Computacional'),
      title,
      el(
        'p',
        'hud-dash-desc',
        'Laboratório de astrofísica e ciências espaciais com equações físicas consolidadas, métricas relativísticas, solvers numéricos N-body/ODE e integração ao vivo com os arquivos da NASA, CDS SIMBAD e arXiv.'
      )
    );

    const ctaRow = el('div', 'hud-cta-row');
    const primary = el('button', 'hud-cta hud-cta-primary');
    primary.type = 'button';
    primary.innerHTML = `Abrir Telescópio ${ICONS.arrow}`;
    primary.addEventListener('click', () => this.goTo(SimulationModuleId.TELESCOPE));
    const ghost = el('button', 'hud-cta hud-cta-ghost');
    ghost.type = 'button';
    ghost.innerHTML = `Simular uma Estrela ${ICONS.arrow}`;
    ghost.addEventListener('click', () => this.goTo(SimulationModuleId.STELLAR));
    ctaRow.append(primary, ghost);

    const quick = el('div', 'hud-quick-links');
    const quickLink = (label: string, target: SimulationModuleId) => {
      const b = el('button', 'hud-quick-link', label);
      b.type = 'button';
      b.addEventListener('click', () => this.goTo(target));
      return b;
    };
    quick.append(
      quickLink('Buracos Negros', SimulationModuleId.BLACK_HOLE),
      quickLink('Sistema Solar', SimulationModuleId.PLANETARY),
      quickLink('Lab Numérico', SimulationModuleId.NUMERICAL),
      quickLink('Arquivos & FITS', SimulationModuleId.DATA_REPO)
    );
    copy.append(ctaRow, quick);

    const viewer = el('div', 'hud-viewer');
    const starCanvas = el('canvas', 'hud-star-canvas');
    this.drawConstellationChart(starCanvas, 600, 340);
    const corners = ['tl', 'tr', 'bl', 'br'].map((c) => el('span', `hud-corner ${c}`));
    const lblTL = el('div', 'hud-viewer-label tl');
    lblTL.innerHTML = '<span class="hud-live">Live Sky Feed</span>';
    const lblTR = el('div', 'hud-viewer-label tr');
    lblTR.innerHTML = 'Survey <b>DSS2 Color</b>';
    const lblBL = el('div', 'hud-viewer-label bl');
    lblBL.innerHTML = 'RA <b>05h 35m 17s</b> · DEC <b>−05° 23′ 28″</b>';
    const lblBR = el('div', 'hud-viewer-label br');
    lblBR.innerHTML = 'FOV <b>1.15°</b>';
    const observateBtn = el('button', 'hud-observate-btn');
    observateBtn.type = 'button';
    observateBtn.innerHTML = `${ICONS.target} Iniciar Observação`;
    observateBtn.addEventListener('click', () => this.goTo(SimulationModuleId.TELESCOPE));
    viewer.append(starCanvas, el('div', 'hud-viewer-sweep'), ...corners, lblTL, lblTR, lblBL, lblBR, observateBtn);

    hero.append(copy, viewer);
    panel.appendChild(hero);

    // ---------- Mission stats ----------
    const modules = Object.values(SIMULATION_MODULES);
    const stats = el('div', 'hud-dash-stats');
    const stat = (value: string, unit: string, label: string) => {
      const box = el('div', 'hud-stat');
      const v = el('div', 'hud-stat-v', value);
      if (unit) v.appendChild(el('small', undefined, unit));
      box.append(v, el('div', 'hud-stat-k', label));
      return box;
    };
    stats.append(
      stat(String(modules.length + 1), '', 'Laboratórios de simulação'),
      stat(String(modules.reduce((n, m) => n + m.params.length, 0)), '', 'Parâmetros físicos'),
      stat('4', '', 'Integradores numéricos'),
      stat('3', 'APIs', 'Arquivos científicos ao vivo')
    );
    panel.appendChild(stats);

    // ---------- Modules ----------
    const arrow = ICONS.arrow;
    const modSection = el('div', 'hud-dash-section');
    modSection.appendChild(this.dashSectionHead('01', 'Laboratórios de Simulação', `${modules.length + 1} módulos`));
    const grid = el('div', 'hud-overview-grid');
    const makeCard = (
      idx: number,
      tag: string,
      titleText: string,
      desc: string,
      foot: string,
      onClick: () => void
    ) => {
      const card = el('button', 'hud-module-card');
      card.type = 'button';
      card.style.animationDelay = `${0.04 * idx}s`;
      const top = el('div', 'hud-module-top');
      top.append(el('span', 'hud-module-idx', String(idx).padStart(2, '0')), el('span', 'hud-module-tag', tag));
      const footEl = el('div', 'hud-module-foot');
      const go = el('span', 'hud-module-go');
      go.innerHTML = `Abrir ${arrow}`;
      footEl.append(el('span', undefined, foot), go);
      card.append(top, el('div', 'hud-module-title', titleText), el('div', 'hud-module-desc', desc), footEl);
      card.addEventListener('click', onClick);
      return card;
    };

    let i = 0;
    grid.appendChild(
      makeCard(++i, 'Observação', 'Telescópio & Céu Real', TELESCOPE_COPY, 'Survey DSS2 · Efemérides', () =>
        this.goTo(SimulationModuleId.TELESCOPE)
      )
    );
    for (const mod of modules) {
      const meta = MODULE_COPY[mod.id] ?? { title: mod.fullTitle, desc: '', tag: 'Simulação' };
      grid.appendChild(
        makeCard(
          ++i,
          meta.tag,
          meta.title,
          meta.desc,
          `${mod.params.length} parâmetros · ${mod.presets.length} presets`,
          () => this.goTo(mod.id)
        )
      );
    }
    modSection.appendChild(grid);

    // ---------- Infrastructure ----------
    const infraSection = el('div', 'hud-dash-section');
    infraSection.appendChild(this.dashSectionHead('02', 'Infraestrutura de Pesquisa', 'Dados · Numérico · IA'));
    const utilGrid = el('div', 'hud-overview-utilities');
    utilGrid.append(
      makeCard(
        ++i,
        'Numérico',
        'Laboratório de Solvers Numéricos',
        'Compare Euler, RK4, RKF45 adaptativo e Velocity Verlet simplético na conservação de energia; inspecione tensores da métrica de Kerr, PDEs de difusão, espectros FFT e Monte Carlo.',
        'ODE · PDE · FFT',
        () => this.goTo(SimulationModuleId.NUMERICAL)
      ),
      makeCard(
        ++i,
        'Arquivos',
        'Arquivos Astronômicos & FITS',
        'Consulte ao vivo o NASA Exoplanet Archive, CDS SIMBAD e arXiv astro-ph, ou inspecione imagens FITS binárias e catálogos CSV/JSON.',
        'NASA · SIMBAD · arXiv',
        () => this.goTo(SimulationModuleId.DATA_REPO)
      ),
      makeCard(
        ++i,
        'IA',
        'Workspace de Pesquisa & Gemini',
        'Salve execuções, compare varreduras de parâmetros, analise artigos enviados e consulte literatura astrofísica com busca fundamentada no Google.',
        'Experimentos · Docs',
        () => this.goTo(SimulationModuleId.WORKSPACE)
      )
    );
    infraSection.appendChild(utilGrid);

    panel.append(modSection, infraSection);
    this.bodyEl.appendChild(panel);
  }

  private dashSectionHead(idx: string, titleText: string, meta: string): HTMLElement {
    const head = el('div', 'hud-sec-head');
    head.append(
      el('span', 'hud-sec-idx', idx),
      el('h2', 'hud-sec-title', titleText),
      el('span', 'hud-sec-line'),
      el('span', 'hud-sec-meta', meta)
    );
    return head;
  }

  private drawConstellationChart(canvas: HTMLCanvasElement, width: number, height: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#020403';
    ctx.fillRect(0, 0, width, height);

    // Subtle equatorial & azimuthal grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 40; x < width; x += 56) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 30; y < height; y += 52) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.5, 118, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.5, 210, 0, Math.PI * 2);
    ctx.stroke();

    // Deterministic star field
    let seed = 1337;
    const rand = () => {
      seed = (seed * 48271) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 120; i++) {
      const sx = rand() * width;
      const sy = rand() * height;
      const r = 0.6 + rand() * 1.4;
      ctx.fillStyle = rand() > 0.85 ? 'rgba(17, 196, 160, 0.8)' : 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Constellation vector chains
    const constellations: Array<Array<[number, number]>> = [
      [
        [68, 42],
        [135, 76],
        [195, 52],
        [248, 98],
        [182, 138],
        [135, 76],
      ],
      [
        [335, 48],
        [412, 84],
        [492, 54],
        [528, 134],
        [446, 174],
        [412, 84],
      ],
      [
        [92, 195],
        [172, 228],
        [258, 192],
        [324, 244],
      ],
      [
        [374, 212],
        [458, 240],
        [538, 196],
      ],
    ];

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 1.15;
    for (const poly of constellations) {
      ctx.beginPath();
      poly.forEach(([x, y], idx) => {
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      for (const [x, y] of poly) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, 2.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Highlighted primary catalog node
    ctx.fillStyle = '#11C4A0';
    ctx.beginPath();
    ctx.arc(412, 84, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(135, 76, 4.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private renderSimulationModule(moduleId: SimulationModuleId): void {
    const cfg = SIMULATION_MODULES[moduleId];
    if (!cfg) return;
    const params = this.scene.getModuleParams(moduleId);
    const output = this.scene.getLastOutput() ?? cfg.compute(params);

    // LEFT DOCK: Presets & Parameter Sliders
    const leftDock = el('aside', 'hud-dock hud-dock-left');
    leftDock.append(
      el('div', 'hud-dock-title', cfg.shortLabel),
      el('div', 'hud-dock-sub', cfg.fullTitle)
    );

    // Presets
    const presetBlock = el('div', 'hud-block');
    presetBlock.appendChild(el('div', 'hud-label-sm', 'Canonical Presets'));
    const presetRow = el('div', 'hud-preset-list');
    for (const p of cfg.presets) {
      const btn = el('button', 'hud-preset-btn', p.label);
      btn.type = 'button';
      btn.title = p.description;
      btn.addEventListener('click', () => {
        this.scene.applyPreset(moduleId, p.params);
      });
      presetRow.appendChild(btn);
    }
    presetBlock.appendChild(presetRow);
    leftDock.appendChild(presetBlock);

    // Parameters
    const paramBlock = el('div', 'hud-block');
    const paramHeader = el('div', 'hud-row-between');
    paramHeader.appendChild(el('span', 'hud-label-sm', 'Physical Parameters'));
    const resetBtn = el('button', 'hud-link-btn', 'Reset');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => {
      this.scene.applyPreset(moduleId, getDefaultParams(moduleId));
    });
    paramHeader.appendChild(resetBtn);
    paramBlock.appendChild(paramHeader);

    for (const spec of cfg.params) {
      const val = params[spec.id] ?? spec.defaultValue;
      const pItem = el('div', 'hud-param-item');
      const top = el('div', 'hud-row-between');
      top.append(
        el('span', 'hud-param-name', `${spec.label} (${spec.symbol})`),
        el('span', 'hud-param-val', `${formatScientific(val, 4)} ${spec.unit}`)
      );

      const ctrlRow = el('div', 'hud-param-ctrl');
      const slider = el('input', 'hud-slider');
      slider.type = 'range';

      const isLog = spec.scale === 'log';
      if (isLog) {
        slider.min = String(Math.log10(Math.max(1e-12, spec.min)));
        slider.max = String(Math.log10(Math.max(1e-12, spec.max)));
        slider.step = '0.02';
        slider.value = String(Math.log10(Math.max(1e-12, val)));
      } else {
        slider.min = String(spec.min);
        slider.max = String(spec.max);
        slider.step = String(spec.step);
        slider.value = String(val);
      }

      const numInput = el('input', 'hud-num-input');
      numInput.type = 'number';
      numInput.min = String(spec.min);
      numInput.max = String(spec.max);
      numInput.step = 'any';
      numInput.value = String(Number(val.toPrecision(5)));

      slider.addEventListener('input', () => {
        const raw = Number(slider.value);
        const nextVal = isLog ? Math.pow(10, raw) : raw;
        this.scene.updateModuleParam(moduleId, spec.id, nextVal);
      });

      numInput.addEventListener('change', () => {
        const parsed = Number(numInput.value);
        if (Number.isFinite(parsed)) {
          const clamped = Math.min(spec.max, Math.max(spec.min, parsed));
          this.scene.updateModuleParam(moduleId, spec.id, clamped);
        }
      });

      ctrlRow.append(slider, numInput);
      pItem.append(top, ctrlRow, el('div', 'hud-param-hint', spec.description));
      paramBlock.appendChild(pItem);
    }
    leftDock.appendChild(paramBlock);

    // Save & Export Actions
    const actionBlock = el('div', 'hud-block hud-action-stack');
    const saveRunBtn = el('button', 'hud-primary-btn', 'Save Run to Workspace');
    saveRunBtn.type = 'button';
    saveRunBtn.addEventListener('click', () => {
      this.saveCurrentExperiment(moduleId, params, output);
      saveRunBtn.textContent = 'Saved to Workspace';
      setTimeout(() => {
        saveRunBtn.textContent = 'Save Run to Workspace';
      }, 1500);
    });

    const exportRow = el('div', 'hud-row-gap');
    const expJson = el('button', 'hud-secondary-btn', 'JSON');
    expJson.type = 'button';
    expJson.addEventListener('click', () =>
      triggerFileDownload(
        `hadron-${moduleId}.json`,
        exportSimulationJson(output, params, this.unitSystem),
        'application/json'
      )
    );
    const expCsv = el('button', 'hud-secondary-btn', 'CSV');
    expCsv.type = 'button';
    expCsv.addEventListener('click', () =>
      triggerFileDownload(`hadron-${moduleId}.csv`, exportSimulationCsv(output), 'text/csv')
    );
    const expMd = el('button', 'hud-secondary-btn', 'Report (.md)');
    expMd.type = 'button';
    expMd.addEventListener('click', () =>
      triggerFileDownload(
        `hadron-${moduleId}-report.md`,
        exportSimulationMarkdownReport(output, params, this.experiments),
        'text/markdown'
      )
    );
    exportRow.append(expJson, expCsv, expMd);
    actionBlock.append(saveRunBtn, exportRow);
    leftDock.appendChild(actionBlock);

    // RIGHT DOCK: Telemetry, Plots & Verification
    const rightDock = el('aside', 'hud-dock hud-dock-right');
    const tabBar = el('div', 'hud-subtabs');
    const tBtn1 = el('button', `hud-subtab${this.rightSimTab === 'telemetry' ? ' active' : ''}`, 'Telemetry & Graphs');
    tBtn1.type = 'button';
    tBtn1.addEventListener('click', () => {
      this.rightSimTab = 'telemetry';
      this.render();
    });
    const tBtn2 = el('button', `hud-subtab${this.rightSimTab === 'verification' ? ' active' : ''}`, 'Equations & Error');
    tBtn2.type = 'button';
    tBtn2.addEventListener('click', () => {
      this.rightSimTab = 'verification';
      this.render();
    });
    tabBar.append(tBtn1, tBtn2);
    rightDock.appendChild(tabBar);

    if (this.rightSimTab === 'telemetry') {
      const qGrid = el('div', 'hud-quantity-list');
      for (const q of output.quantities) {
        const row = el('div', 'hud-quantity-row');
        const left = el('div', 'hud-q-meta');
        const nameSpan = el('div', 'hud-q-label');
        nameSpan.append(document.createTextNode(q.label), document.createTextNode(` (${q.symbol})`));
        const badge = el('span', `hud-badge badge-${q.classification}`, q.classification);
        left.append(nameSpan, badge);
        if (q.notes) left.append(el('div', 'hud-q-note', q.notes));

        const right = el('div', 'hud-q-val');
        const showAstro = this.unitSystem === UnitSystem.ASTRO && q.astroValue !== undefined;
        const primaryStr = showAstro
          ? `${formatScientific(q.astroValue!, q.sigFigs ?? 4)} ${q.astroUnit ?? ''}`
          : `${formatScientific(q.siValue, q.sigFigs ?? 4)} ${q.siUnit}`;
        right.appendChild(el('div', 'hud-q-num', primaryStr));

        if (showAstro) {
          right.appendChild(
            el('div', 'hud-q-alt', `${formatScientific(q.siValue, 3)} ${q.siUnit}`)
          );
        } else if (q.astroValue !== undefined) {
          right.appendChild(
            el('div', 'hud-q-alt', `${formatScientific(q.astroValue, 3)} ${q.astroUnit ?? ''}`)
          );
        }

        if (q.uncertainty !== undefined) {
          right.appendChild(
            el('div', 'hud-q-unc', `± ${formatScientific(q.uncertainty, 2)} ${q.siUnit}`)
          );
        }
        row.append(left, right);
        qGrid.appendChild(row);
      }
      rightDock.appendChild(qGrid);

      const plotsContainer = el('div', 'hud-plots-stack');
      for (const plot of output.plots) {
        const canvas = el('canvas', 'hud-chart-canvas');
        renderScientificChart(canvas, plot, 430, 215);
        plotsContainer.appendChild(canvas);
      }
      rightDock.appendChild(plotsContainer);
    } else {
      rightDock.appendChild(this.buildVerificationView(output));
    }

    this.bodyEl.append(leftDock, rightDock);
  }

  private buildVerificationView(output: SimulationOutput): HTMLElement {
    const wrap = el('div', 'hud-verify-wrap');

    const meta = el('div', 'hud-verify-card');
    meta.append(
      el('div', 'hud-label-sm', 'Numerical & Dimensional Audit'),
      el('div', 'hud-verify-line', `Method: ${output.numericalMethod}`),
      el('div', 'hud-verify-line', `Error Estimate: ${output.estimatedError}`),
      el('div', 'hud-verify-line', `Dimensional Check: ${output.dimensionalCheck}`)
    );
    wrap.appendChild(meta);

    const eqCard = el('div', 'hud-verify-card');
    eqCard.appendChild(el('div', 'hud-label-sm', 'Governing Physical Equations'));
    for (const eq of output.equations) {
      const box = el('div', 'hud-eq-item');
      box.append(
        el('div', 'hud-eq-title', eq.title),
        el('div', 'hud-eq-formula', eq.formula),
        el('div', 'hud-eq-vars', eq.variables),
        el('div', 'hud-eq-ref', `Ref: ${eq.reference}`)
      );
      eqCard.appendChild(box);
    }
    wrap.appendChild(eqCard);

    const makeListCard = (title: string, items: string[]) => {
      const c = el('div', 'hud-verify-card');
      c.appendChild(el('div', 'hud-label-sm', title));
      const ul = el('ul', 'hud-bullet-list');
      for (const item of items) ul.appendChild(el('li', '', item));
      c.appendChild(ul);
      return c;
    };

    wrap.append(
      makeListCard('Physical Assumptions', output.assumptions),
      makeListCard('Model Limitations & Regimes', output.limitations),
      makeListCard('Scientific Literature References', output.references)
    );

    return wrap;
  }

  private renderNumericalWorkbench(): void {
    const panel = el('section', 'hud-full-card');
    panel.append(
      el('h2', 'hud-title', 'Mathematical & Numerical Computing Workbench'),
      el(
        'p',
        'hud-subtitle',
        'Benchmark ODE integrators on the Keplerian two-body Hamiltonian, inspect Boyer–Lindquist Kerr metric tensors, solve 1D parabolic PDEs, propagate Monte Carlo uncertainties, and run Radix-2 Fast Fourier Transforms.'
      )
    );

    const twoCol = el('div', 'hud-two-col');

    // 1. ODE Integrator Benchmark
    const odeBox = el('div', 'hud-panel-box');
    odeBox.appendChild(el('h3', 'hud-panel-h3', '1. Keplerian ODE Integrator Conservation Benchmark'));

    const ctrl = el('div', 'hud-form-grid');
    const methodSel = el('select', 'hud-select');
    for (const m of [
      IntegrationMethod.RK4,
      IntegrationMethod.RK45,
      IntegrationMethod.VERLET,
      IntegrationMethod.EULER,
    ]) {
      const opt = el('option', '', m);
      opt.value = m;
      opt.selected = m === this.numMethod;
      methodSel.appendChild(opt);
    }
    methodSel.addEventListener('change', () => {
      this.numMethod = methodSel.value as IntegrationMethod;
      this.render();
    });

    const eccInput = el('input', 'hud-num-input');
    eccInput.type = 'number';
    eccInput.min = '0';
    eccInput.max = '0.85';
    eccInput.step = '0.05';
    eccInput.value = String(this.numEccentricity);
    eccInput.addEventListener('change', () => {
      this.numEccentricity = Math.min(0.85, Math.max(0, Number(eccInput.value) || 0));
      this.render();
    });

    const stepInput = el('input', 'hud-num-input');
    stepInput.type = 'number';
    stepInput.min = '30';
    stepInput.max = '600';
    stepInput.step = '30';
    stepInput.value = String(this.numSteps);
    stepInput.addEventListener('change', () => {
      this.numSteps = Math.min(600, Math.max(30, Number(stepInput.value) || 120));
      this.render();
    });

    ctrl.append(
      this.wrapField('Method', methodSel),
      this.wrapField('Eccentricity e', eccInput),
      this.wrapField('Steps / Orbit', stepInput)
    );
    odeBox.appendChild(ctrl);

    const bench = benchmarkKeplerIntegrators(
      this.numMethod,
      this.numEccentricity,
      this.numOrbits,
      this.numSteps
    );
    odeBox.appendChild(
      el(
        'div',
        'hud-stat-banner',
        `Max Relative Energy Drift |ΔE/E₀|: ${formatScientific(bench.maxRelEnergyError, 4)} · Executed Steps: ${bench.finalStepCount}`
      )
    );

    const cOrbit = el('canvas', 'hud-chart-canvas');
    renderScientificChart(
      cOrbit,
      {
        title: `Keplerian Orbit (${this.numMethod}, e=${this.numEccentricity})`,
        xLabel: 'x / a',
        yLabel: 'y / a',
        series: [{ id: 'traj', label: this.numMethod, color: '#11C4A0', points: bench.trajectory }],
        marker: { x: 0, y: 0, label: 'Focus (M)', color: '#f8fafc' },
      },
      420,
      200
    );
    const cErr = el('canvas', 'hud-chart-canvas');
    renderScientificChart(
      cErr,
      {
        title: 'Hamiltonian Energy Conservation Drift',
        xLabel: 'Orbital Periods',
        yLabel: 'log10 |ΔE / E₀|',
        series: [
          {
            id: 'err',
            label: 'Energy Error',
            color: this.numMethod === IntegrationMethod.EULER ? '#f43f5e' : '#34d399',
            points: bench.energyErrorSeries,
          },
        ],
      },
      420,
      190
    );
    odeBox.append(cOrbit, cErr);

    // 2. Right Column: Kerr Tensor + Diffusion PDE + Monte Carlo + FFT
    const rightCol = el('div', 'hud-stack-gap');

    // Kerr Metric Tensor
    const tensorBox = el('div', 'hud-panel-box');
    tensorBox.appendChild(el('h3', 'hud-panel-h3', '2. Kerr Metric Tensor g_μν (Boyer–Lindquist, G=c=M=1)'));
    const kerrCtrl = el('div', 'hud-form-grid');
    const rInp = el('input', 'hud-num-input');
    rInp.type = 'number';
    rInp.min = '1.2';
    rInp.max = '20';
    rInp.step = '0.25';
    rInp.value = String(this.kerrR);
    rInp.addEventListener('change', () => {
      this.kerrR = Math.max(1.1, Number(rInp.value) || 3.5);
      this.render();
    });
    const aInp = el('input', 'hud-num-input');
    aInp.type = 'number';
    aInp.min = '0';
    aInp.max = '0.998';
    aInp.step = '0.05';
    aInp.value = String(this.kerrA);
    aInp.addEventListener('change', () => {
      this.kerrA = Math.min(0.998, Math.max(0, Number(aInp.value) || 0));
      this.render();
    });
    kerrCtrl.append(this.wrapField('Radius r / r_g', rInp), this.wrapField('Spin a*', aInp));
    tensorBox.appendChild(kerrCtrl);

    const geomMass = (CONSTANTS.c * CONSTANTS.c) / CONSTANTS.G; // r_g = 1.0 m in geometric units
    const g = kerrMetricTensor(geomMass, this.kerrA, this.kerrR, Math.PI / 2);
    const coords = ['t', 'r', 'θ', 'φ'];
    const tbl = el('table', 'sci-table');
    const thead = el('thead');
    const hrow = el('tr');
    hrow.appendChild(el('th', '', 'g_μν'));
    for (const c of coords) hrow.appendChild(el('th', '', c));
    thead.appendChild(hrow);
    tbl.appendChild(thead);
    const tbody = el('tbody');
    g.forEach((rowVals, i) => {
      const tr = el('tr');
      tr.appendChild(el('th', '', coords[i]));
      rowVals.forEach((v) => tr.appendChild(el('td', '', v === 0 ? '0' : formatScientific(v, 4))));
      tbody.appendChild(tr);
    });
    tbl.appendChild(tbody);
    tensorBox.appendChild(tbl);

    // Diffusion PDE + FFT + Monte Carlo
    const pdeBox = el('div', 'hud-panel-box');
    pdeBox.appendChild(el('h3', 'hud-panel-h3', '3. 1D Finite-Difference Diffusion PDE & Radix-2 FFT'));
    const pdeDiffInp = el('input', 'hud-num-input');
    pdeDiffInp.type = 'number';
    pdeDiffInp.min = '0.01';
    pdeDiffInp.max = '0.4';
    pdeDiffInp.step = '0.02';
    pdeDiffInp.value = String(this.pdeDiffusivity);
    pdeDiffInp.addEventListener('change', () => {
      this.pdeDiffusivity = Math.min(0.4, Math.max(0.01, Number(pdeDiffInp.value) || 0.08));
      this.render();
    });
    pdeBox.appendChild(this.wrapField('Diffusivity D', pdeDiffInp));

    const pdeGridN = 41;
    const pdeDx = 1 / (pdeGridN - 1);
    const pdeDt = 0.01;
    const pdeInit = new Float64Array(pdeGridN);
    const pdeX: number[] = [];
    for (let i = 0; i < pdeGridN; i++) {
      const xv = i * pdeDx;
      pdeX.push(xv);
      pdeInit[i] = Math.exp(-80 * (xv - 0.5) * (xv - 0.5));
    }
    const pdeFinal = solveDiffusionPDE1D(pdeInit, this.pdeDiffusivity, pdeDx, pdeDt, 35);
    const cflNumber = (this.pdeDiffusivity * pdeDt) / (pdeDx * pdeDx);
    const pdeCanvas = el('canvas', 'hud-chart-canvas');
    renderScientificChart(
      pdeCanvas,
      {
        title: `1D Thermal/Cosmic-Ray Diffusion PDE (r_raw=${cflNumber.toFixed(3)})`,
        xLabel: 'Spatial Domain x',
        yLabel: 'u(x, t)',
        series: [
          {
            id: 'u0',
            label: 'Initial t=0',
            color: '#43514D',
            dashed: true,
            points: pdeX.map((xv, i) => ({ x: xv, y: pdeInit[i] })),
          },
          {
            id: 'u',
            label: 'Final Profile',
            color: '#a78bfa',
            points: pdeX.map((xv, i) => ({ x: xv, y: pdeFinal[i] })),
          },
        ],
      },
      420,
      175
    );

    // FFT spectrum of multi-harmonic RV signal
    const N = 64;
    const signal = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const t = i / N;
      signal[i] = Math.sin(2 * Math.PI * 5 * t) + 0.55 * Math.sin(2 * Math.PI * 13 * t);
    }
    const spectrum = fftRadix2(signal);
    const fftPts = Array.from(spectrum.power).map((pwr, k) => ({ x: k, y: pwr }));
    const fftCanvas = el('canvas', 'hud-chart-canvas');
    renderScientificChart(
      fftCanvas,
      {
        title: 'Radix-2 FFT Power Spectrum (f₁=5, f₂=13 cycles)',
        xLabel: 'Frequency Bin k',
        yLabel: 'Power P(k)',
        series: [{ id: 'fft', label: 'Power', color: '#11C4A0', points: fftPts }],
      },
      420,
      175
    );

    const mc = monteCarloUncertainty(
      (s: number[]) => Math.pow(s[0] / 5772, 4) * Math.pow(s[1], 2),
      [5772, 1.0],
      [25, 0.005],
      1500
    );
    pdeBox.append(
      pdeCanvas,
      fftCanvas,
      el(
        'div',
        'hud-stat-banner',
        `Monte Carlo Stefan–Boltzmann L/L☉ (N=1500, σ_T=25K): mean=${mc.mean.toFixed(4)} ± ${mc.stdDev.toFixed(4)} (95% CI: [${mc.ci95Low.toFixed(4)}, ${mc.ci95High.toFixed(4)}])`
      )
    );

    rightCol.append(tensorBox, pdeBox);
    twoCol.append(odeBox, rightCol);
    panel.appendChild(twoCol);
    this.bodyEl.appendChild(panel);
  }

  private renderDataRepository(): void {
    const panel = el('section', 'hud-full-card');
    panel.append(
      el('h2', 'hud-title', 'Astronomical Archives, FITS Reduction & Catalog Analysis'),
      el(
        'p',
        'hud-subtitle',
        'Query real public astronomical observatories (NASA Exoplanet Archive, CDS SIMBAD, arXiv astro-ph) or inspect local binary FITS images and CSV/JSON catalogs. Observational values are kept strictly distinct from theoretical model outputs.'
      )
    );

    const tabs = el('div', 'hud-subtabs');
    const defs: Array<{ id: 'exoplanets' | 'simbad' | 'arxiv' | 'fits'; label: string }> = [
      { id: 'exoplanets', label: 'NASA Exoplanet Archive' },
      { id: 'simbad', label: 'CDS SIMBAD Catalog' },
      { id: 'arxiv', label: 'arXiv astro-ph Papers' },
      { id: 'fits', label: 'FITS Image & CSV/JSON Upload' },
    ];
    for (const d of defs) {
      const b = el('button', `hud-subtab${this.dataSubTab === d.id ? ' active' : ''}`, d.label);
      b.type = 'button';
      b.addEventListener('click', () => {
        this.dataSubTab = d.id;
        this.archiveError = '';
        this.render();
      });
      tabs.appendChild(b);
    }
    panel.appendChild(tabs);

    if (this.archiveStatus) {
      panel.appendChild(el('div', 'hud-stat-banner', this.archiveStatus));
    }
    if (this.archiveError) {
      panel.appendChild(el('div', 'hud-error-banner', this.archiveError));
    }

    if (this.dataSubTab === 'exoplanets') {
      panel.appendChild(this.buildExoplanetTab());
    } else if (this.dataSubTab === 'simbad') {
      panel.appendChild(this.buildSimbadTab());
    } else if (this.dataSubTab === 'arxiv') {
      panel.appendChild(this.buildArxivTab());
    } else {
      panel.appendChild(this.buildFitsAndTabularTab());
    }

    this.bodyEl.appendChild(panel);
  }

  private buildExoplanetTab(): HTMLElement {
    const wrap = el('div', 'hud-stack-gap');
    const bar = el('div', 'hud-search-bar');
    const input = el('input', 'hud-text-input');
    input.placeholder = 'Search confirmed exoplanet or host (e.g. TRAPPIST-1, Kepler-186, 51 Peg, or leave blank for nearest)';
    const btn = el('button', 'hud-primary-btn', 'Query NASA TAP');
    btn.type = 'button';
    btn.addEventListener('click', async () => {
      this.archiveError = '';
      this.archiveStatus = 'Querying NASA Exoplanet Archive TAP...';
      this.render();
      try {
        const res = await queryExoplanetArchive(input.value.trim());
        this.exoplanets = res.records;
        this.archiveStatus = `Retrieved ${res.count} confirmed exoplanets from ${res.source}.`;
      } catch (err) {
        this.archiveError = err instanceof Error ? err.message : String(err);
        this.archiveStatus = '';
      }
      this.render();
    });
    bar.append(input, btn);
    wrap.appendChild(bar);

    if (this.exoplanets.length > 0) {
      const tableWrap = el('div', 'hud-table-scroll');
      const tbl = el('table', 'sci-table');
      const thead = el('thead');
      const hr = el('tr');
      for (const h of [
        'Planet',
        'Host',
        'Period (d)',
        'a (AU)',
        'R (R⊕)',
        'M (M⊕)',
        'e',
        'T_eff (K)',
        'Dist (pc)',
        'Action',
      ]) {
        hr.appendChild(el('th', '', h));
      }
      thead.appendChild(hr);
      tbl.appendChild(thead);

      const tbody = el('tbody');
      for (const p of this.exoplanets) {
        const tr = el('tr');
        const fmt = (v: number | null) => (v !== null ? formatScientific(v, 4) : '—');
        tr.append(
          el('td', '', p.pl_name),
          el('td', '', p.hostname),
          el('td', '', fmt(p.pl_orbper)),
          el('td', '', fmt(p.pl_orbsmax)),
          el('td', '', fmt(p.pl_rade)),
          el('td', '', fmt(p.pl_bmasse)),
          el('td', '', fmt(p.pl_orbeccen)),
          el('td', '', fmt(p.st_teff)),
          el('td', '', fmt(p.sy_dist))
        );
        const actTd = el('td');
        const injectBtn = el('button', 'hud-link-btn', 'Simulate');
        injectBtn.type = 'button';
        injectBtn.addEventListener('click', () => {
          this.activeTab = SimulationModuleId.PLANETARY;
          this.scene.applyPreset(SimulationModuleId.PLANETARY, {
            starMassSolar: Math.min(5, Math.max(0.08, p.st_mass ?? 1.0)),
            semiMajorAU: Math.min(40, Math.max(0.01, p.pl_orbsmax ?? 0.2)),
            eccentricity: Math.min(0.85, Math.max(0, p.pl_orbeccen ?? 0.02)),
            planetRadiusEarth: Math.min(25, Math.max(0.3, p.pl_rade ?? 1.0)),
            planetMassEarth: Math.min(4000, Math.max(0.05, p.pl_bmasse ?? 1.0)),
            albedo: 0.3,
          });
        });
        actTd.appendChild(injectBtn);
        tr.appendChild(actTd);
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);
      tableWrap.appendChild(tbl);
      wrap.appendChild(tableWrap);
    }
    return wrap;
  }

  private buildSimbadTab(): HTMLElement {
    const wrap = el('div', 'hud-stack-gap');
    const bar = el('div', 'hud-search-bar');
    const input = el('input', 'hud-text-input');
    input.placeholder = 'Query SIMBAD identifier (e.g. M31, Cygnus X-1, Betelgeuse, NGC 1976, Vega)';
    const btn = el('button', 'hud-primary-btn', 'Query CDS SIMBAD');
    btn.type = 'button';
    btn.addEventListener('click', async () => {
      this.archiveError = '';
      this.archiveStatus = 'Querying CDS SIMBAD TAP...';
      this.render();
      try {
        const res = await querySimbadArchive(input.value.trim() || 'M31');
        this.simbadRecords = res.records;
        this.archiveStatus = `Retrieved ${res.count} objects from ${res.source}.`;
      } catch (err) {
        this.archiveError = err instanceof Error ? err.message : String(err);
        this.archiveStatus = '';
      }
      this.render();
    });
    bar.append(input, btn);
    wrap.appendChild(bar);

    if (this.simbadRecords.length > 0) {
      const tableWrap = el('div', 'hud-table-scroll');
      const tbl = el('table', 'sci-table');
      const thead = el('thead');
      const hr = el('tr');
      for (const h of ['Main ID', 'Object Type', 'RA (deg)', 'Dec (deg)', 'Spectral Type', 'RV (km/s)', 'Parallax (mas)']) {
        hr.appendChild(el('th', '', h));
      }
      thead.appendChild(hr);
      tbl.appendChild(thead);
      const tbody = el('tbody');
      for (const r of this.simbadRecords) {
        const tr = el('tr');
        const fmt = (v: number | null) => (v !== null ? formatScientific(v, 5) : '—');
        tr.append(
          el('td', '', r.main_id),
          el('td', '', r.otype),
          el('td', '', fmt(r.ra)),
          el('td', '', fmt(r.dec)),
          el('td', '', r.sp_type ?? '—'),
          el('td', '', fmt(r.rvz_radvel)),
          el('td', '', fmt(r.plx_value))
        );
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);
      tableWrap.appendChild(tbl);
      wrap.appendChild(tableWrap);
    }
    return wrap;
  }

  private buildArxivTab(): HTMLElement {
    const wrap = el('div', 'hud-stack-gap');
    const bar = el('div', 'hud-search-bar');
    const input = el('input', 'hud-text-input');
    input.placeholder = 'Search arXiv astro-ph (e.g. Kerr accretion, JWST redshift, NFW dark matter)';
    const btn = el('button', 'hud-primary-btn', 'Search arXiv');
    btn.type = 'button';
    btn.addEventListener('click', async () => {
      this.archiveError = '';
      this.archiveStatus = 'Fetching live arXiv astro-ph preprints...';
      this.render();
      try {
        const res = await queryArxivPapers(input.value.trim() || 'black hole accretion');
        this.arxivPapers = res.papers;
        this.archiveStatus = `Retrieved ${res.count} papers from ${res.source}.`;
      } catch (err) {
        this.archiveError = err instanceof Error ? err.message : String(err);
        this.archiveStatus = '';
      }
      this.render();
    });
    bar.append(input, btn);
    wrap.appendChild(bar);

    for (const p of this.arxivPapers) {
      const card = el('div', 'hud-paper-card');
      const link = el('a', 'hud-paper-title', p.title);
      link.href = p.link;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';

      card.append(
        link,
        el('div', 'hud-paper-meta', `${p.published} · ${p.authors.slice(0, 4).join(', ')} (${p.id})`),
        el('div', 'hud-paper-abs', p.summary.slice(0, 380) + (p.summary.length > 380 ? '…' : ''))
      );
      wrap.appendChild(card);
    }
    return wrap;
  }

  private buildFitsAndTabularTab(): HTMLElement {
    const wrap = el('div', 'hud-stack-gap');
    const bar = el('div', 'hud-search-bar');

    const fileInput = el('input', 'hud-file-input');
    fileInput.type = 'file';
    fileInput.accept = '.fits,.fit,.fts,.csv,.json';
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      this.archiveError = '';
      try {
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.fits') || lower.endsWith('.fit') || lower.endsWith('.fts')) {
          const buf = await file.arrayBuffer();
          this.currentFits = parseFitsBuffer(buf, file.name);
          this.archiveStatus = `Parsed binary FITS: ${file.name} (${this.currentFits.width}×${this.currentFits.height}, BITPIX=${this.currentFits.bitpix})`;
        } else {
          const text = await file.text();
          this.parsedTable = { fileName: file.name, table: parseTabularText(text, file.name) };
          this.archiveStatus = `Parsed tabular catalog: ${file.name} (${this.parsedTable.table.rows.length} rows)`;
        }
      } catch (err) {
        this.archiveError = err instanceof Error ? err.message : String(err);
      }
      this.render();
    });

    const testFitsBtn = el('button', 'hud-secondary-btn', 'Load Synthetic Test Calibration FITS');
    testFitsBtn.type = 'button';
    testFitsBtn.addEventListener('click', () => {
      try {
        const buf = generateSyntheticTestFitsBuffer();
        this.currentFits = parseFitsBuffer(buf, 'synthetic_test_m13_cal.fits');
        this.archiveStatus = 'Loaded synthetic test calibration FITS buffer (for FITS parser & stretch testing).';
        this.archiveError = '';
      } catch (err) {
        this.archiveError = err instanceof Error ? err.message : String(err);
      }
      this.render();
    });

    bar.append(fileInput, testFitsBtn);
    wrap.appendChild(bar);

    if (this.currentFits) {
      const fits = this.currentFits;
      const twoCol = el('div', 'hud-two-col');

      const imgBox = el('div', 'hud-panel-box');
      imgBox.appendChild(el('h3', 'hud-panel-h3', `${fits.objectName} — ${fits.telescope}`));

      const stretchSel = el('select', 'hud-select');
      for (const s of ['asinh', 'log', 'linear'] as FitsStretchMode[]) {
        const opt = el('option', '', `Stretch: ${s}`);
        opt.value = s;
        opt.selected = s === this.fitsStretch;
        stretchSel.appendChild(opt);
      }
      stretchSel.addEventListener('change', () => {
        this.fitsStretch = stretchSel.value as FitsStretchMode;
        this.render();
      });

      const cmapSel = el('select', 'hud-select');
      for (const c of ['cyan', 'grayscale', 'inferno'] as FitsColormap[]) {
        const opt = el('option', '', `Palette: ${c}`);
        opt.value = c;
        opt.selected = c === this.fitsColormap;
        cmapSel.appendChild(opt);
      }
      cmapSel.addEventListener('change', () => {
        this.fitsColormap = cmapSel.value as FitsColormap;
        this.render();
      });

      const ctrlRow = el('div', 'hud-row-gap');
      ctrlRow.append(stretchSel, cmapSel);

      const canvas = el('canvas', 'hud-fits-canvas');
      renderFitsImage(canvas, fits, this.fitsStretch, this.fitsColormap);
      const histCanvas = el('canvas', 'hud-chart-canvas');
      renderFitsHistogram(histCanvas, fits.histogram);

      imgBox.append(
        ctrlRow,
        canvas,
        histCanvas,
        el(
          'div',
          'hud-stat-banner',
          `Min=${formatScientific(fits.stats.min, 4)} · Max=${formatScientific(fits.stats.max, 4)} · Median=${formatScientific(fits.stats.median, 4)} · σ=${formatScientific(fits.stats.stdDev, 3)} · Peak SNR≈${fits.stats.snrEstimate.toFixed(1)}`
        )
      );

      const hdrBox = el('div', 'hud-panel-box');
      hdrBox.appendChild(el('h3', 'hud-panel-h3', `FITS Primary Header Cards (${fits.headers.length})`));
      const tblWrap = el('div', 'hud-table-scroll');
      const tbl = el('table', 'sci-table');
      const tbody = el('tbody');
      for (const card of fits.headers.slice(0, 40)) {
        const tr = el('tr');
        tr.append(
          el('td', '', card.keyword),
          el('td', '', card.value),
          el('td', '', card.comment)
        );
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);
      tblWrap.appendChild(tbl);
      hdrBox.appendChild(tblWrap);

      twoCol.append(imgBox, hdrBox);
      wrap.appendChild(twoCol);
    }

    if (this.parsedTable) {
      const { fileName, table } = this.parsedTable;
      const box = el('div', 'hud-panel-box');
      box.appendChild(el('h3', 'hud-panel-h3', `Catalog Analysis: ${fileName} (${table.rows.length} rows)`));

      const statKeys = Object.keys(table.numericStats);
      if (statKeys.length > 0) {
        const stbl = el('table', 'sci-table');
        const stHead = el('thead');
        const shr = el('tr');
        for (const h of ['Column', 'N', 'Min', 'Max', 'Mean', 'StdDev']) shr.appendChild(el('th', '', h));
        stHead.appendChild(shr);
        stbl.appendChild(stHead);
        const stBody = el('tbody');
        for (const k of statKeys.slice(0, 12)) {
          const st = table.numericStats[k];
          const tr = el('tr');
          tr.append(
            el('td', '', k),
            el('td', '', String(st.count)),
            el('td', '', formatScientific(st.min, 4)),
            el('td', '', formatScientific(st.max, 4)),
            el('td', '', formatScientific(st.mean, 4)),
            el('td', '', formatScientific(st.stdDev, 4))
          );
          stBody.appendChild(tr);
        }
        stbl.appendChild(stBody);
        box.appendChild(stbl);
      }
      wrap.appendChild(box);
    }

    return wrap;
  }

  private saveCurrentExperiment(
    moduleId: SimulationModuleId,
    params: Record<string, number>,
    output: SimulationOutput
  ): void {
    const exp: SavedExperiment = {
      id: `exp-${Date.now()}`,
      name: `${output.title} #${this.experiments.length + 1}`,
      moduleId,
      timestamp: new Date().toISOString(),
      parameters: { ...params },
      unitSystem: this.unitSystem,
      integrationMethod: IntegrationMethod.RK4,
      methodology: output.numericalMethod,
      notes: output.telemetrySummary,
      outputSnapshot: output,
    };
    this.experiments.unshift(exp);
    this.workspaceDocs.unshift({
      id: exp.id,
      title: exp.name,
      kind: 'experiment',
      content: `${output.telemetrySummary}\nParameters: ${JSON.stringify(params)}`,
      createdAt: exp.timestamp,
    });
    this.saveWorkspaceStorage();
  }

  private renderWorkspace(): void {
    const panel = el('section', 'hud-full-card');
    panel.append(
      el('h2', 'hud-title', 'Research Workspace, Experiment Comparison & Gemini AI Synthesis'),
      el(
        'p',
        'hud-subtitle',
        'Persist simulation experiments locally, compare multi-run outputs side by side, analyze uploaded research papers or tables, run semantic embedding search, and synthesize peer-reviewed astrophysics via Google Search grounding.'
      )
    );

    if (this.aiStatus) panel.appendChild(el('div', 'hud-stat-banner', this.aiStatus));
    if (this.aiError) panel.appendChild(el('div', 'hud-error-banner', this.aiError));

    const twoCol = el('div', 'hud-two-col');

    // LEFT: Saved Experiments & Side-by-Side Comparison
    const expBox = el('div', 'hud-panel-box');
    expBox.appendChild(el('h3', 'hud-panel-h3', `Saved Experiments (${this.experiments.length})`));
    if (this.experiments.length === 0) {
      expBox.appendChild(
        el('div', 'hud-muted-note', 'No saved runs yet. Open any simulator module and click "Save Run to Workspace".')
      );
    } else {
      for (const exp of this.experiments) {
        const row = el('div', 'hud-exp-card');
        const head = el('div', 'hud-row-between');
        head.append(
          el('strong', '', exp.name),
          el('span', 'hud-q-alt', exp.timestamp.slice(0, 19).replace('T', ' '))
        );
        const notes = el('div', 'hud-q-note', exp.notes);
        const actions = el('div', 'hud-row-gap');

        const loadBtn = el('button', 'hud-link-btn', 'Load');
        loadBtn.type = 'button';
        loadBtn.addEventListener('click', () => {
          this.activeTab = exp.moduleId;
          this.scene.applyPreset(exp.moduleId, exp.parameters);
        });

        const isCompared = this.compareIds.includes(exp.id);
        const cmpBtn = el('button', 'hud-link-btn', isCompared ? 'Selected' : 'Compare');
        cmpBtn.type = 'button';
        cmpBtn.addEventListener('click', () => {
          if (isCompared) {
            this.compareIds = this.compareIds.filter((id) => id !== exp.id);
          } else {
            this.compareIds = [...this.compareIds.slice(-1), exp.id];
          }
          this.render();
        });

        const delBtn = el('button', 'hud-link-btn', 'Delete');
        delBtn.type = 'button';
        delBtn.addEventListener('click', () => {
          this.experiments = this.experiments.filter((e) => e.id !== exp.id);
          this.compareIds = this.compareIds.filter((id) => id !== exp.id);
          this.saveWorkspaceStorage();
          this.render();
        });

        actions.append(loadBtn, cmpBtn, delBtn);
        row.append(head, notes, actions);
        expBox.appendChild(row);
      }

      if (this.compareIds.length === 2) {
        const e1 = this.experiments.find((e) => e.id === this.compareIds[0]);
        const e2 = this.experiments.find((e) => e.id === this.compareIds[1]);
        if (e1 && e2) {
          expBox.appendChild(el('h4', 'hud-label-sm', `Side-by-Side Comparison: ${e1.name} vs ${e2.name}`));
          const ctbl = el('table', 'sci-table');
          const cthead = el('thead');
          const chr = el('tr');
          chr.append(el('th', '', 'Quantity'), el('th', '', e1.name), el('th', '', e2.name));
          cthead.appendChild(chr);
          ctbl.appendChild(cthead);
          const ctbody = el('tbody');
          const maxRows = Math.max(e1.outputSnapshot.quantities.length, e2.outputSnapshot.quantities.length);
          for (let i = 0; i < maxRows; i++) {
            const q1 = e1.outputSnapshot.quantities[i];
            const q2 = e2.outputSnapshot.quantities[i];
            const tr = el('tr');
            tr.append(
              el('td', '', q1?.label ?? q2?.label ?? '—'),
              el('td', '', q1 ? `${formatScientific(q1.siValue, 4)} ${q1.siUnit}` : '—'),
              el('td', '', q2 ? `${formatScientific(q2.siValue, 4)} ${q2.siUnit}` : '—')
            );
            ctbody.appendChild(tr);
          }
          ctbl.appendChild(ctbody);
          expBox.appendChild(ctbl);
        }
      }
    }

    // RIGHT: Gemini Search Grounding + Document Analyzer + Semantic Search
    const aiCol = el('div', 'hud-stack-gap');

    // 1. Literature Search Grounding
    const groundBox = el('div', 'hud-panel-box');
    groundBox.appendChild(el('h3', 'hud-panel-h3', '1. Gemini Astrophysics Literature Grounding (gemini-4-hydrogen)'));
    const gBar = el('div', 'hud-search-bar');
    const gInput = el('input', 'hud-text-input');
    gInput.placeholder = 'Ask about equations, EHT M87* constraints, JWST z>10 observations, or active simulation...';
    const gBtn = el('button', 'hud-primary-btn', 'Search & Synthesize');
    gBtn.type = 'button';
    gBtn.addEventListener('click', async () => {
      if (!gInput.value.trim()) return;
      this.aiError = '';
      this.aiStatus = 'Querying Gemini with Google Search grounding...';
      this.render();
      try {
        const ctx = this.scene.getLastOutput()?.telemetrySummary;
        this.aiGroundingResult = await queryGeminiSearchGrounding(gInput.value.trim(), ctx);
        this.aiStatus = `Response generated via ${this.aiGroundingResult.model}.`;
      } catch (err) {
        this.aiError = err instanceof Error ? err.message : String(err);
        this.aiStatus = '';
      }
      this.render();
    });
    gBar.append(gInput, gBtn);
    groundBox.appendChild(gBar);

    if (this.aiGroundingResult) {
      groundBox.appendChild(el('div', 'hud-ai-output', this.aiGroundingResult.text));
      if (this.aiGroundingResult.groundingChunks.length > 0) {
        const citeList = el('div', 'hud-cite-list');
        for (const c of this.aiGroundingResult.groundingChunks) {
          const a = el('a', 'hud-cite-link', c.title);
          a.href = c.uri;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          citeList.appendChild(a);
        }
        groundBox.appendChild(citeList);
      }
    }

    // 2. Document Analysis
    const docBox = el('div', 'hud-panel-box');
    docBox.appendChild(el('h3', 'hud-panel-h3', '2. Research Document & Dataset Analyzer'));
    const docQ = el('input', 'hud-text-input');
    docQ.placeholder = 'Optional question (default: extract physical constants, units, and methodology)';
    const docFile = el('input', 'hud-file-input');
    docFile.type = 'file';
    docFile.accept = '.pdf,.txt,.csv,.json,.md';
    docFile.addEventListener('change', async () => {
      const f = docFile.files?.[0];
      if (!f) return;
      this.aiError = '';
      this.aiStatus = `Analyzing ${f.name} with Gemini...`;
      this.render();
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Failed to read uploaded file.'));
          reader.readAsDataURL(f);
        });
        const commaIdx = dataUrl.indexOf(',');
        const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
        const mimeType = f.type || 'text/plain';
        const res = await analyzeDocumentWithGemini({
          fileName: f.name,
          mimeType,
          base64Data,
          question: docQ.value.trim() || undefined,
        });
        this.aiDocResult = res.text;
        this.workspaceDocs.unshift({
          id: `doc-${Date.now()}`,
          title: `Summary: ${f.name}`,
          kind: 'paper',
          content: res.text,
          createdAt: new Date().toISOString(),
        });
        this.saveWorkspaceStorage();
        this.aiStatus = `Document analysis completed via ${res.model}.`;
      } catch (err) {
        this.aiError = err instanceof Error ? err.message : String(err);
        this.aiStatus = '';
      }
      this.render();
    });
    docBox.append(docQ, docFile);
    if (this.aiDocResult) {
      docBox.appendChild(el('div', 'hud-ai-output', this.aiDocResult));
    }

    // 3. Semantic Search
    const semBox = el('div', 'hud-panel-box');
    semBox.appendChild(el('h3', 'hud-panel-h3', '3. Semantic Workspace Search (gemini-embedding-2)'));
    const sBar = el('div', 'hud-search-bar');
    const sInput = el('input', 'hud-text-input');
    sInput.placeholder = 'Search saved runs & notes by physical concept (e.g. gravitational redshift)...';
    const sBtn = el('button', 'hud-secondary-btn', 'Rank by Embedding');
    sBtn.type = 'button';
    sBtn.addEventListener('click', async () => {
      if (!sInput.value.trim()) return;
      this.aiError = '';
      this.aiStatus = 'Computing vector embeddings via gemini-embedding-2...';
      this.render();
      try {
        const docs = this.workspaceDocs.map((d) => ({
          id: d.id,
          title: d.title,
          text: d.content,
        }));
        const res = await semanticSearchWorkspace(sInput.value.trim(), docs);
        this.aiSemanticResults = res.results;
        this.aiStatus = `Ranked ${res.results.length} workspace items via ${res.model}.`;
      } catch (err) {
        this.aiError = err instanceof Error ? err.message : String(err);
        this.aiStatus = '';
      }
      this.render();
    });
    sBar.append(sInput, sBtn);
    semBox.appendChild(sBar);

    for (const r of this.aiSemanticResults) {
      semBox.appendChild(
        el('div', 'hud-stat-banner', `${r.title} — Cosine Similarity: ${(r.score * 100).toFixed(1)}%`)
      );
    }

    aiCol.append(groundBox, docBox, semBox);
    twoCol.append(expBox, aiCol);
    panel.appendChild(twoCol);
    this.bodyEl.appendChild(panel);
  }

  private wrapField(label: string, control: HTMLElement): HTMLElement {
    const w = el('div', 'hud-field');
    w.append(el('span', 'hud-label-sm', label), control);
    return w;
  }
}
