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
import { LOCALES, getLocale, onLocaleChange, setLocale, t } from '../i18n/i18n.ts';
import { publicAsset } from '../data/runtime.ts';
import { DEPARTMENTS, DeptId, SiteNav, renderDepartment, renderSiteHome } from './site.ts';
import {
  FACEBOOK_ENABLED,
  addMember,
  approveRequest,
  dismissRequest,
  gateEnabled,
  getAuthState,
  hasAccess,
  initAuth,
  listMembers,
  listRequests,
  hasDeptAccess,
  onAuthChange,
  removeMember,
  setMemberDepartments,
  signIn,
  signOut,
} from '../auth/auth.ts';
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
  chevron: `<svg class="hud-chev" width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  layers: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2 14.5 5.5 8 9 1.5 5.5z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M1.5 8.5 8 12l6.5-3.5" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>`,
  globe: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.3" stroke="currentColor" stroke-width="1.2"/><path d="M1.8 8h12.4M8 1.7c1.8 1.8 2.6 3.9 2.6 6.3S9.8 12.5 8 14.3M8 1.7C6.2 3.5 5.4 5.6 5.4 8s.8 4.5 2.6 6.3" stroke="currentColor" stroke-width="1.2"/></svg>`,
  arrow: `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  target: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-width="1.3"/><circle cx="8" cy="8" r="1.6" fill="currentColor"/><path d="M8 0.5v3M8 12.5v3M0.5 8h3M12.5 8h3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  lock: `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="3" y="7" width="10" height="7.5" rx="2" stroke="currentColor" stroke-width="1.4"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  google: `<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`,
  facebook: `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#1877F2" d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v2.9h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12z"/></svg>`,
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

type NavEntry = { id: SimulationModuleId } | { label: string; items: SimulationModuleId[] };
const NAV_MENU: NavEntry[] = [
  { id: SimulationModuleId.LAB_DASHBOARD },
  { id: SimulationModuleId.TELESCOPE },
  { id: SimulationModuleId.STELLAR },
  { id: SimulationModuleId.BLACK_HOLE },
  { id: SimulationModuleId.PLANETARY },
  { label: 'Mais Ciência', items: [SimulationModuleId.COSMOLOGY, SimulationModuleId.GALACTIC, SimulationModuleId.ISM, SimulationModuleId.NEO] },
  { label: 'Ferramentas', items: [SimulationModuleId.NUMERICAL, SimulationModuleId.DATA_REPO, SimulationModuleId.WORKSPACE] },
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
  private closeNavMenus: (() => void) | null = null;

  private activeTab: SimulationModuleId = SimulationModuleId.LAB_DASHBOARD;
  /** Public site page shown while activeTab is LAB_DASHBOARD: 'home', 'observatorio' (tools hub) or 'dep:<id>'. */
  private sitePage = 'home';
  private pendingScroll: string | null = null;
  private siteMenuOpen = false;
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
    initAuth();
    onAuthChange(() => {
      // Access may have just been granted on a 3D physics module: start its scene.
      if (hasAccess() && this.isPhysicsModule(this.activeTab)) this.scene.setActiveModule(this.activeTab);
      else this.render();
    });
    this.render();
    let wasCompact = window.innerWidth < 1100;
    window.addEventListener('resize', () => {
      const compact = window.innerWidth < 1100;
      if (compact !== wasCompact) {
        wasCompact = compact;
        this.renderTopbar();
      }
    });
    onLocaleChange(() => {
      if (this.isReactModule(this.activeTab)) this.renderTopbar();
      else this.render();
      this.updateDocumentTitle(this.activeTab);
    });

    const applyHash = () => {
      const raw = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
      const ids = Object.values(SimulationModuleId) as string[];
      if (ids.includes(raw) && raw !== SimulationModuleId.LAB_DASHBOARD) {
        if (raw !== this.activeTab) this.goTo(raw as SimulationModuleId, true);
        return;
      }
      const dept = raw.startsWith('departamento-') ? raw.slice(13) : '';
      const page =
        raw === 'observatorio' ? 'observatorio' : DEPARTMENTS.some((d) => d.id === dept) ? `dep:${dept}` : 'home';
      const section = ['sobre', 'departamentos', 'fundadora', 'direcao', 'conheca-observatorio', 'software', 'contato'].includes(raw) ? raw : null;
      if (page === this.sitePage && this.activeTab === SimulationModuleId.LAB_DASHBOARD && !section) return;
      this.goSite(page, section, true);
    };
    window.addEventListener('popstate', applyHash);
    window.addEventListener('hashchange', applyHash);
    if (location.hash) applyHash();
    else this.updateDocumentTitle(SimulationModuleId.LAB_DASHBOARD);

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

  private isLocked(id: SimulationModuleId = this.activeTab): boolean {
    // Department pages are public (what each one studies); their tools are gated on the page itself.
    const protectedPage = id !== SimulationModuleId.LAB_DASHBOARD || this.sitePage === 'observatorio';
    return protectedPage && gateEnabled() && !hasAccess();
  }

  /** Public institutional pages (home, departments) use the site header instead of the tools nav. */
  private isSiteMode(): boolean {
    return this.activeTab === SimulationModuleId.LAB_DASHBOARD && this.sitePage !== 'observatorio';
  }

  private siteNav(): SiteNav {
    return {
      goHome: (section) => this.goSite('home', section ?? null),
      goDept: (id: DeptId) => this.goSite(`dep:${id}`),
      goObservatory: () => this.goSite('observatorio'),
      goModule: (id) => this.goTo(id),
      deptAccess: (id: DeptId) => {
        if (!gateEnabled()) return 'ok';
        const st = getAuthState();
        if (st.status === 'loading') return 'loading';
        if (st.status === 'signed-out') return 'signed-out';
        if (st.status === 'pending') return 'pending';
        return hasDeptAccess(id) ? 'ok' : 'other';
      },
      signIn: () => void signIn('google'),
    };
  }

  private goSite(page: string, section: string | null = null, fromHistory = false): void {
    if (!fromHistory) {
      const hash =
        page === 'observatorio'
          ? '#observatorio'
          : page.startsWith('dep:')
            ? `#departamento-${page.slice(4)}`
            : section
              ? `#${section}`
              : '';
      if (location.hash !== hash) history.pushState({ page }, '', hash || location.pathname + location.search);
    }
    const samePage = this.activeTab === SimulationModuleId.LAB_DASHBOARD && this.sitePage === page;
    this.activeTab = SimulationModuleId.LAB_DASHBOARD;
    this.sitePage = page;
    this.siteMenuOpen = false;
    this.pendingScroll = section;
    this.updateDocumentTitle(SimulationModuleId.LAB_DASHBOARD);
    if (samePage && section) {
      this.renderTopbar();
      this.scrollToSection();
      return;
    }
    this.render();
  }

  private scrollToSection(): void {
    const section = this.pendingScroll;
    this.pendingScroll = null;
    requestAnimationFrame(() => {
      if (!section) {
        this.bodyEl.scrollTo({ top: 0 });
        return;
      }
      const target = this.bodyEl.querySelector<HTMLElement>(`#site-${section}`);
      if (target) this.bodyEl.scrollTo({ top: target.offsetTop - 8, behavior: 'smooth' });
    });
  }

  private renderSitePage(): void {
    const nav = this.siteNav();
    if (this.sitePage.startsWith('dep:')) renderDepartment(this.bodyEl, this.sitePage.slice(4) as DeptId, nav);
    else renderSiteHome(this.bodyEl, nav, (c, w, h) => this.drawSkyChart(c, w, h));
    this.scrollToSection();
  }

  /** Curved star-chart (equatorial grid + constellations) for the site hero, as in the brand deck. */
  private drawSkyChart(canvas: HTMLCanvasElement, width: number, height: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);
    const cx = width * 0.42;
    const cy = -height * 0.55;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    for (let r = height * 0.75; r < height * 2.4; r += height * 0.2) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI);
      ctx.stroke();
    }
    for (let a = -0.15; a <= Math.PI + 0.15; a += Math.PI / 14) {
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * height * 0.7, cy + Math.sin(a) * height * 0.7);
      ctx.lineTo(cx + Math.cos(a) * height * 2.6, cy + Math.sin(a) * height * 2.6);
      ctx.stroke();
    }
    let seed = 9001;
    const rand = () => {
      seed = (seed * 48271) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const stars: Array<[number, number, number]> = [];
    const count = Math.round((width * height) / 900);
    for (let i = 0; i < count; i++) {
      const r = rand() < 0.08 ? 1.8 + rand() * 1.6 : 0.5 + rand() * 1.2;
      stars.push([rand() * width, rand() * height, r]);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 0.9;
    const bright = stars.filter((s) => s[2] > 1.7);
    for (let i = 0; i + 3 < bright.length; i += 4) {
      const chain = bright.slice(i, i + 4).sort((a, b) => a[0] - b[0]);
      if (Math.abs(chain[0][0] - chain[3][0]) > width * 0.45) continue;
      ctx.beginPath();
      chain.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    for (const [x, y, r] of stars) {
      ctx.fillStyle = `rgba(235,235,235,${r > 1.7 ? 0.95 : 0.6})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private render(): void {
    this.renderTopbar();

    if (this.isLocked()) {
      this.scene.setViewportSuppressed(true);
      this.unmountReactLab();
      this.bodyEl.classList.remove('hud-body-bh', 'hud-hidden', 'hud-body-site');
      this.bodyEl.replaceChildren();
      this.renderGate();
      return;
    }

    if (this.isReactModule(this.activeTab)) {
      this.scene.setViewportSuppressed(true);
      this.hudVisible = true;
      this.bodyEl.classList.remove('hud-hidden', 'hud-body-site');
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

    // The home page is a calm, static screen: pause the 3D viewport behind it.
    this.scene.setViewportSuppressed(!this.isPhysicsModule(this.activeTab));
    this.unmountReactLab();
    this.bodyEl.classList.remove('hud-body-bh');
    this.bodyEl.classList.toggle('hud-body-site', this.isSiteMode());
    this.bodyEl.replaceChildren();
    if (!this.hudVisible && !this.isSiteMode()) {
      this.bodyEl.classList.add('hud-hidden');
      return;
    }
    this.bodyEl.classList.remove('hud-hidden');

    if (this.activeTab === SimulationModuleId.LAB_DASHBOARD) {
      if (this.sitePage === 'observatorio') this.renderDashboard();
      else this.renderSitePage();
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
    this.closeNavMenus?.();
    this.topbarEl.classList.toggle('is-site', this.isSiteMode());
    if (this.isSiteMode()) {
      this.renderSiteTopbar();
      return;
    }

    const row = el('div', 'hud-topbar-row');

    const brand = el('button', 'hud-brand');
    brand.type = 'button';
    brand.setAttribute('aria-label', 'Hadron — voltar ao Observatório');
    brand.innerHTML = `<img class="hud-brand-logo" src="${publicAsset('brand/hadron-logo.png')}" alt="hadron" width="92" height="21" />`;
    brand.addEventListener('click', () => this.goSite('home'));

    const nav = el('nav', 'hud-nav');
    nav.setAttribute('aria-label', 'Módulos do observatório');
    const compact = window.innerWidth < 1100;

    const navButton = (id: SimulationModuleId) => {
      const active = this.activeTab === id;
      const btn = el('button', `hud-nav-btn${active ? ' active' : ''}`, TAB_LABELS[id]);
      btn.type = 'button';
      if (active) btn.setAttribute('aria-current', 'page');
      btn.addEventListener('click', () =>
        id === SimulationModuleId.LAB_DASHBOARD ? this.goSite('observatorio') : this.goTo(id)
      );
      return btn;
    };

    if (compact) {
      // Small screens: one horizontally scrollable strip with every module.
      for (const group of NAV_MENU) {
        if ('items' in group) group.items.forEach((id) => nav.appendChild(navButton(id)));
        else nav.appendChild(navButton(group.id));
      }
    } else {
      const menus: HTMLElement[] = [];
      for (const group of NAV_MENU) {
        if (!('items' in group)) {
          nav.appendChild(navButton(group.id));
          continue;
        }
        const wrap = el('div', 'hud-nav-menu');
        const activeChild = group.items.find((id) => id === this.activeTab);
        const trigger = el('button', `hud-nav-btn hud-nav-trigger${activeChild ? ' active' : ''}`);
        trigger.type = 'button';
        trigger.setAttribute('aria-haspopup', 'true');
        trigger.setAttribute('aria-expanded', 'false');
        trigger.append(document.createTextNode(activeChild ? TAB_LABELS[activeChild] : group.label));
        trigger.insertAdjacentHTML('beforeend', ICONS.chevron);
        const panel = el('div', 'hud-nav-panel');
        for (const id of group.items) {
          const item = el('button', `hud-nav-item${this.activeTab === id ? ' active' : ''}`, TAB_LABELS[id]);
          item.type = 'button';
          item.addEventListener('click', () => {
            wrap.classList.remove('open');
            this.goTo(id);
          });
          panel.appendChild(item);
        }
        trigger.addEventListener('click', (e) => {
          e.stopPropagation();
          const open = !wrap.classList.contains('open');
          menus.forEach((m) => m.classList.remove('open'));
          wrap.classList.toggle('open', open);
          trigger.setAttribute('aria-expanded', String(open));
        });
        wrap.append(trigger, panel);
        menus.push(wrap);
        nav.appendChild(wrap);
      }
      const close = () => menus.forEach((m) => m.classList.remove('open'));
      document.addEventListener('click', close);
      const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
      document.addEventListener('keydown', onKey);
      this.closeNavMenus = () => {
        document.removeEventListener('click', close);
        document.removeEventListener('keydown', onKey);
        this.closeNavMenus = null;
      };
    }

    const actions = el('div', 'hud-top-actions');
    actions.appendChild(this.buildLanguageSwitch());
    if (!this.isReactModule(this.activeTab)) {
      const unitBtn = el('button', 'hud-chip-btn');
      unitBtn.type = 'button';
      unitBtn.title = 'Alternar sistema de unidades';
      unitBtn.innerHTML = `<span class="hud-chip-label">${this.unitSystem === UnitSystem.SI ? 'SI' : 'Astro'}</span>`;
      unitBtn.addEventListener('click', () => {
        this.unitSystem = this.unitSystem === UnitSystem.SI ? UnitSystem.ASTRO : UnitSystem.SI;
        this.render();
      });

      const toggleBtn = el('button', `hud-chip-btn hud-icon-btn${this.hudVisible ? '' : ' active'}`);
      toggleBtn.type = 'button';
      toggleBtn.title = 'Mostrar/ocultar painéis (tecla H)';
      toggleBtn.setAttribute('aria-label', 'Mostrar/ocultar painéis (tecla H)');
      toggleBtn.innerHTML = ICONS.layers;
      toggleBtn.addEventListener('click', () => this.toggleHud());

      actions.append(unitBtn, toggleBtn);
    }

    if (gateEnabled()) actions.appendChild(this.buildAccountButton());

    row.append(brand, nav, actions);
    this.topbarEl.appendChild(row);
    const activeBtn = nav.querySelector<HTMLElement>('.hud-nav-btn.active');
    if (compact && activeBtn) {
      requestAnimationFrame(() => activeBtn.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    }
  }

  private renderSiteTopbar(): void {
    const row = el('div', 'site-topbar-row');
    const brand = el('button', 'hud-brand');
    brand.type = 'button';
    brand.setAttribute('aria-label', 'hadron — início');
    brand.innerHTML = `<img class="hud-brand-logo" src="${publicAsset('brand/hadron-logo.png')}" alt="hadron" width="110" height="25" />`;
    brand.addEventListener('click', () => this.goSite('home'));

    const links: Array<[string, () => void]> = [
      ['Sobre nós', () => this.goSite('home', 'sobre')],
      ['Departamentos', () => this.goSite('home', 'departamentos')],
      ['Direção', () => this.goSite('home', 'direcao')],
      ['Observatório', () => this.goSite('home', 'conheca-observatorio')],
      ['Contato', () => this.goSite('home', 'contato')],
    ];
    const nav = el('nav', 'site-nav');
    nav.setAttribute('aria-label', 'Hadron');
    for (const [label, fn] of links) {
      const b = el('button', 'site-nav-link', label);
      b.type = 'button';
      b.addEventListener('click', fn);
      nav.appendChild(b);
    }

    const actions = el('div', 'site-actions');
    actions.appendChild(this.buildLanguageSwitch());
    if (gateEnabled()) actions.appendChild(this.buildAccountButton());
    const menuBtn = el('button', `site-menu-btn${this.siteMenuOpen ? ' open' : ''}`);
    menuBtn.type = 'button';
    menuBtn.setAttribute('aria-expanded', String(this.siteMenuOpen));
    menuBtn.innerHTML = `<span class="site-burger" aria-hidden="true"><i></i><i></i><i></i></span><span class="site-menu-label">MENU</span>`;
    menuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.siteMenuOpen = !this.siteMenuOpen;
      this.renderTopbar();
    });
    actions.appendChild(menuBtn);
    row.append(brand, nav, actions);
    this.topbarEl.appendChild(row);

    if (this.siteMenuOpen) {
      const panel = el('div', 'site-menu-panel');
      panel.addEventListener('click', (e) => e.stopPropagation());
      const col = (title: string, items: Array<[string, () => void]>) => {
        const c = el('div', 'site-menu-col');
        c.appendChild(el('h4', '', title));
        for (const [label, fn] of items) {
          const b = el('button', 'site-menu-item', label);
          b.type = 'button';
          b.addEventListener('click', fn);
          c.appendChild(b);
        }
        return c;
      };
      panel.append(
        col('Hadron', [...links, ['Fundadora', () => this.goSite('home', 'fundadora')], ['Software', () => this.goSite('home', 'software')]]),
        col('Departamentos', DEPARTMENTS.map((d) => [d.name, () => this.goSite(`dep:${d.id}`)] as [string, () => void])),
        col('Observatório', [
          ['Acessar o observatório', () => this.goSite('observatorio')],
          [TAB_LABELS[SimulationModuleId.TELESCOPE], () => this.goTo(SimulationModuleId.TELESCOPE)],
          [TAB_LABELS[SimulationModuleId.STELLAR], () => this.goTo(SimulationModuleId.STELLAR)],
          [TAB_LABELS[SimulationModuleId.PLANETARY], () => this.goTo(SimulationModuleId.PLANETARY)],
          [TAB_LABELS[SimulationModuleId.DATA_REPO], () => this.goTo(SimulationModuleId.DATA_REPO)],
        ])
      );
      const langRow = el('div', 'site-menu-lang');
      langRow.appendChild(this.buildLanguageSwitch());
      panel.appendChild(langRow);
      this.topbarEl.appendChild(panel);
      const close = () => {
        if (!this.siteMenuOpen) return;
        this.siteMenuOpen = false;
        this.renderTopbar();
      };
      document.addEventListener('click', close, { once: true });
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

  private goTo(id: SimulationModuleId, fromHistory = false): void {
    if (id === SimulationModuleId.LAB_DASHBOARD) {
      this.goSite('observatorio', null, fromHistory);
      return;
    }
    this.siteMenuOpen = false;
    if (!fromHistory) {
      // Every module has its own link (…/#telescope) and works with the browser's back button.
      if (location.hash !== `#${id}`) history.pushState({ module: id }, '', `#${id}`);
    }
    this.updateDocumentTitle(id);
    this.activeTab = id;
    if (this.isPhysicsModule(id) && !this.isLocked(id)) {
      this.scene.setActiveModule(id);
    } else {
      this.render();
    }
  }

  private updateDocumentTitle(id: SimulationModuleId): void {
    document.title =
      id === SimulationModuleId.LAB_DASHBOARD
        ? this.sitePage === 'observatorio'
          ? `${t('Observatório')} · hadron`
          : 'Hadron Observatório'
        : `${t(TAB_LABELS[id])} · hadron`;
  }

  // ---------------------------------------------------------------- access

  private buildAccountButton(): HTMLElement {
    const st = getAuthState();
    if (!st.user) {
      const btn = el('button', 'hud-signin-btn', st.status === 'loading' ? '…' : 'Entrar');
      btn.type = 'button';
      btn.disabled = st.status === 'loading';
      btn.addEventListener('click', () => this.openSignIn());
      return btn;
    }
    const wrap = el('div', 'hud-account');
    const trigger = el('button', 'hud-avatar-btn');
    trigger.type = 'button';
    trigger.setAttribute('aria-label', 'Minha conta');
    trigger.setAttribute('aria-haspopup', 'true');
    trigger.appendChild(this.avatar(st.user.name, st.user.photo));
    const panel = el('div', 'hud-account-panel');
    const who = el('div', 'hud-account-who');
    who.setAttribute('data-no-i18n', '');
    who.append(el('strong', '', st.user.name), el('span', '', st.user.email ?? ''));
    panel.appendChild(who);
    const status = el(
      'div',
      `hud-account-status${st.status === 'member' ? ' is-member' : ''}`,
      st.status === 'member' ? (st.isAdmin ? 'Administrador' : 'Membro') : 'Acesso em análise'
    );
    panel.appendChild(status);
    if (st.isAdmin) {
      const admin = el('button', 'hud-account-item', 'Gerenciar acessos');
      admin.type = 'button';
      admin.addEventListener('click', () => {
        wrap.classList.remove('open');
        this.openAdminPanel();
      });
      panel.appendChild(admin);
    }
    const out = el('button', 'hud-account-item', 'Sair');
    out.type = 'button';
    out.addEventListener('click', () => {
      wrap.classList.remove('open');
      void signOut();
    });
    panel.appendChild(out);
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = wrap.classList.toggle('open');
      if (open) document.addEventListener('click', () => wrap.classList.remove('open'), { once: true });
    });
    panel.addEventListener('click', (e) => e.stopPropagation());
    wrap.append(trigger, panel);
    return wrap;
  }

  private avatar(name: string, photo: string | null, size = 30): HTMLElement {
    const a = el('span', 'hud-avatar');
    a.style.width = a.style.height = `${size}px`;
    if (photo) {
      const img = el('img');
      img.src = photo;
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      a.appendChild(img);
    } else {
      a.textContent = (name.trim()[0] ?? '?').toUpperCase();
    }
    return a;
  }

  private signInButtons(): HTMLElement {
    const box = el('div', 'hud-auth-buttons');
    const google = el('button', 'hud-auth-btn');
    google.type = 'button';
    google.innerHTML = `${ICONS.google}<span>Continuar com Google</span>`;
    google.addEventListener('click', () => void signIn('google'));
    box.appendChild(google);
    if (FACEBOOK_ENABLED) {
      const fb = el('button', 'hud-auth-btn');
      fb.type = 'button';
      fb.innerHTML = `${ICONS.facebook}<span>Continuar com Facebook</span>`;
      fb.addEventListener('click', () => void signIn('facebook'));
      box.appendChild(fb);
    }
    const err = getAuthState().error;
    if (err) box.appendChild(el('p', 'hud-auth-error', err));
    return box;
  }

  /** Opening any tool while signed out lands on the gate for that tool. */
  private openSignIn(): void {
    if (this.isSiteMode()) this.goSite('observatorio');
    else this.render();
  }

  private renderGate(): void {
    const st = getAuthState();
    const wrap = el('section', 'hud-gate');
    const card = el('div', 'hud-gate-card');
    const icon = el('div', 'hud-gate-icon');
    icon.innerHTML = ICONS.lock;
    card.appendChild(icon);

    if (st.status === 'loading') {
      card.append(el('h1', 'hud-gate-title', 'Verificando seu acesso…'));
    } else if (hasAccess() && this.sitePage.startsWith('dep:')) {
      const mine = DEPARTMENTS.filter((d) => hasDeptAccess(d.id));
      card.append(
        el('h1', 'hud-gate-title', 'Departamento de outra equipe'),
        el(
          'p',
          'hud-gate-text',
          mine.length
            ? 'Sua conta tem acesso somente ao seu departamento. Se você também faz parte deste, peça à coordenação da Hadron.'
            : 'Sua conta ainda não foi ligada a um departamento. Peça à coordenação da Hadron.'
        )
      );
      const row = el('div', 'hud-gate-actions');
      for (const d of mine) {
        const go = el('button', 'hud-cta hud-cta-primary', `Ir para ${d.code}`);
        go.type = 'button';
        go.addEventListener('click', () => this.goSite(`dep:${d.id}`));
        row.appendChild(go);
      }
      const back = el('button', 'hud-cta hud-cta-ghost', 'Voltar ao início');
      back.type = 'button';
      back.addEventListener('click', () => this.goSite('home'));
      row.appendChild(back);
      card.appendChild(row);
    } else if (st.status === 'pending' && st.user) {
      card.append(
        el('h1', 'hud-gate-title', 'Seu acesso está em análise'),
        el(
          'p',
          'hud-gate-text',
          'Recebemos seu pedido. Assim que a equipe Hadron liberar sua conta, as ferramentas abrem automaticamente.'
        )
      );
      const who = el('div', 'hud-gate-who');
      who.setAttribute('data-no-i18n', '');
      const txt = el('div');
      txt.append(el('strong', '', st.user.name), el('span', '', st.user.email ?? ''));
      who.append(this.avatar(st.user.name, st.user.photo, 36), txt);
      card.appendChild(who);
      if (st.error) card.appendChild(el('p', 'hud-auth-error', st.error));
      const row = el('div', 'hud-gate-actions');
      const back = el('button', 'hud-cta hud-cta-ghost', 'Voltar ao início');
      back.type = 'button';
      back.addEventListener('click', () => this.goSite('home'));
      const out = el('button', 'hud-cta hud-cta-ghost', 'Usar outra conta');
      out.type = 'button';
      out.addEventListener('click', () => void signOut());
      row.append(back, out);
      card.appendChild(row);
    } else {
      card.append(
        el('h1', 'hud-gate-title', 'Área exclusiva para membros'),
        el(
          'p',
          'hud-gate-text',
          this.activeTab === SimulationModuleId.LAB_DASHBOARD && this.sitePage.startsWith('dep:')
            ? 'Os departamentos, o observatório e as ferramentas da Hadron são exclusivos para alunos e membros. Entre com sua conta para continuar.'
            : this.sitePage === 'observatorio' && this.activeTab === SimulationModuleId.LAB_DASHBOARD
              ? 'O observatório e as ferramentas da Hadron são exclusivos para alunos e membros. Entre com sua conta para continuar.'
              : `${t(TAB_LABELS[this.activeTab] ?? '')} e as demais ferramentas da Hadron são exclusivas para alunos e membros. Entre com sua conta para continuar.`
        ),
        this.signInButtons()
      );
      const back = el('button', 'hud-gate-link', 'Voltar ao início');
      back.type = 'button';
      back.addEventListener('click', () => this.goSite('home'));
      card.appendChild(back);
    }
    wrap.appendChild(card);
    this.bodyEl.appendChild(wrap);
  }

  private openAdminPanel(): void {
    document.querySelector('.hud-modal-backdrop')?.remove();
    const backdrop = el('div', 'hud-modal-backdrop');
    const modal = el('div', 'hud-modal');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    const head = el('div', 'hud-modal-head');
    head.appendChild(el('h2', 'hud-modal-title', 'Gerenciar acessos'));
    const close = el('button', 'hud-modal-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', 'Fechar');
    head.appendChild(close);
    const body = el('div', 'hud-modal-body');
    modal.append(head, body);
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);
    const dismiss = () => {
      backdrop.remove();
      document.removeEventListener('keydown', onKey);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && dismiss();
    document.addEventListener('keydown', onKey);
    close.addEventListener('click', dismiss);
    backdrop.addEventListener('click', (e) => e.target === backdrop && dismiss());

    const deptPicker = (value: string[] | null, label: string) => {
      const sel = el('select', 'hud-admin-select');
      sel.setAttribute('aria-label', label);
      sel.appendChild(new Option('Todos os departamentos', 'all'));
      for (const d of DEPARTMENTS) sel.appendChild(new Option(`${d.code} · ${d.name.replace('Departamento de ', '')}`, d.id));
      sel.appendChild(new Option('Nenhum departamento', 'none'));
      sel.value = value === null ? 'all' : value.length ? value[0] : 'none';
      return sel;
    };
    const pickedDepts = (sel: HTMLSelectElement): string[] | null =>
      sel.value === 'all' ? null : sel.value === 'none' ? [] : [sel.value];

    const load = async () => {
      body.replaceChildren(el('p', 'hud-modal-muted', 'Carregando…'));
      try {
        const [requests, members] = await Promise.all([listRequests(), listMembers()]);
        body.replaceChildren();

        // Add by e-mail
        const form = el('form', 'hud-admin-add');
        const input = el('input', 'hud-admin-input');
        input.type = 'email';
        input.required = true;
        input.placeholder = 'email@exemplo.com';
        input.setAttribute('aria-label', 'E-mail do novo membro');
        const addDept = deptPicker([], 'Departamento do novo membro');
        addDept.value = 'oad';
        const add = el('button', 'hud-cta hud-cta-primary', 'Liberar acesso');
        add.type = 'submit';
        form.append(input, addDept, add);
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          add.disabled = true;
          try {
            await addMember(input.value, '', pickedDepts(addDept));
            await load();
          } catch (err) {
            add.disabled = false;
            alert((err as Error).message);
          }
        });
        body.append(
          el(
            'p',
            'hud-modal-muted',
            'Libere pelo e-mail que a pessoa usa no Google e escolha o departamento dela: cada pessoa vê só o próprio departamento. Administradores veem todos.'
          ),
          form
        );

        const section = (title: string, count: number) => {
          const h = el('h3', 'hud-admin-sec');
          h.append(document.createTextNode(title), el('span', 'hud-admin-count', String(count)));
          return h;
        };
        const row = (name: string, email: string, photo: string | null, buttons: HTMLElement[]) => {
          const r = el('div', 'hud-admin-row');
          const who = el('div', 'hud-admin-who');
          who.setAttribute('data-no-i18n', '');
          const txt = el('div');
          txt.append(el('strong', '', name || email), el('span', '', email));
          who.append(this.avatar(name || email, photo, 32), txt);
          const acts = el('div', 'hud-admin-acts');
          acts.append(...buttons);
          r.append(who, acts);
          return r;
        };
        const action = (label: string, primary: boolean, fn: () => Promise<void>) => {
          const b = el('button', `hud-admin-btn${primary ? ' is-primary' : ''}`, label);
          b.type = 'button';
          b.addEventListener('click', async () => {
            b.disabled = true;
            try {
              await fn();
              await load();
            } catch (err) {
              b.disabled = false;
              alert((err as Error).message);
            }
          });
          return b;
        };

        body.appendChild(section('Pedidos de acesso', requests.length));
        if (!requests.length) body.appendChild(el('p', 'hud-modal-muted', 'Nenhum pedido no momento.'));
        for (const r of requests) {
          const reqDept = deptPicker([], `Departamento de ${r.email ?? r.name}`);
          reqDept.value = 'oad';
          body.appendChild(
            row(r.name, r.email ?? '—', r.photo, [
              reqDept,
              action('Aprovar', true, () => approveRequest(r, pickedDepts(reqDept))),
              action('Recusar', false, () => dismissRequest(r)),
            ])
          );
        }

        body.appendChild(section('Membros', members.length));
        if (!members.length) body.appendChild(el('p', 'hud-modal-muted', 'Nenhum membro ainda.'));
        for (const m of members) {
          const memDept = deptPicker(m.departments, `Departamento de ${m.email}`);
          memDept.addEventListener('change', async () => {
            memDept.disabled = true;
            try {
              await setMemberDepartments(m.email, pickedDepts(memDept));
            } catch (err) {
              alert((err as Error).message);
            } finally {
              memDept.disabled = false;
            }
          });
          body.appendChild(
            row(m.name, m.email, null, [
              memDept,
              action('Remover', false, async () => {
                if (confirm(`Remover o acesso de ${m.email}?`)) await removeMember(m.email);
              }),
            ])
          );
        }
      } catch (err) {
        body.replaceChildren(el('p', 'hud-auth-error', (err as Error).message || 'Erro ao carregar.'));
      }
    };
    void load();
  }

  private renderDashboard(): void {
    const panel = el('section', 'hud-full-card hud-dash');

    // ---------- Hero ----------
    const hero = el('div', 'hud-dash-hero');
    const copy = el('div', 'hud-dash-copy');
    const title = el('h1', 'hud-dash-title');
    title.innerHTML = 'Explore o Universo<br/>pela <em>física real</em>.';
    copy.append(
      title,
      el(
        'p',
        'hud-dash-desc',
        'Simulações 3D com física real, dados astronômicos ao vivo e ferramentas de pesquisa em um só observatório.'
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
    copy.appendChild(ctaRow);

    const viewer = el('div', 'hud-viewer');
    const starCanvas = el('canvas', 'hud-star-canvas');
    this.drawConstellationChart(starCanvas, 600, 340);
    const observateBtn = el('button', 'hud-observate-btn');
    observateBtn.type = 'button';
    observateBtn.innerHTML = `${ICONS.target} Iniciar Observação`;
    observateBtn.addEventListener('click', () => this.goTo(SimulationModuleId.TELESCOPE));
    viewer.append(starCanvas, observateBtn);

    hero.append(copy, viewer);
    panel.appendChild(hero);

    // ---------- Cards ----------
    const makeCard = (idx: number, titleText: string, desc: string, onClick: () => void) => {
      const card = el('button', 'hud-module-card');
      card.type = 'button';
      card.style.animationDelay = `${0.03 * idx}s`;
      const head = el('div', 'hud-module-top');
      const locked = gateEnabled() && !hasAccess();
      const go = el('span', `hud-module-go${locked ? ' is-locked' : ''}`);
      go.innerHTML = locked ? ICONS.lock : ICONS.arrow;
      if (locked) go.title = 'Exclusivo para membros';
      head.append(el('div', 'hud-module-title', titleText), go);
      card.append(head, el('div', 'hud-module-desc', desc));
      card.addEventListener('click', onClick);
      return card;
    };

    const modules = Object.values(SIMULATION_MODULES);
    const modSection = el('div', 'hud-dash-section');
    modSection.appendChild(el('h2', 'hud-sec-title', 'Laboratórios de Simulação'));
    const grid = el('div', 'hud-overview-grid');
    let i = 0;
    grid.appendChild(makeCard(++i, 'Telescópio & Céu Real', TELESCOPE_COPY, () => this.goTo(SimulationModuleId.TELESCOPE)));
    for (const mod of modules) {
      const meta = MODULE_COPY[mod.id] ?? { title: mod.fullTitle, desc: '', tag: '' };
      grid.appendChild(makeCard(++i, meta.title, meta.desc, () => this.goTo(mod.id)));
    }
    modSection.appendChild(grid);

    const infraSection = el('div', 'hud-dash-section');
    infraSection.appendChild(el('h2', 'hud-sec-title', 'Infraestrutura de Pesquisa'));
    const utilGrid = el('div', 'hud-overview-grid');
    utilGrid.append(
      makeCard(
        ++i,
        'Laboratório de Solvers Numéricos',
        'Compare Euler, RK4, RKF45 adaptativo e Velocity Verlet simplético na conservação de energia; inspecione tensores da métrica de Kerr, PDEs de difusão, espectros FFT e Monte Carlo.',
        () => this.goTo(SimulationModuleId.NUMERICAL)
      ),
      makeCard(
        ++i,
        'Arquivos Astronômicos & FITS',
        'Consulte ao vivo o NASA Exoplanet Archive, CDS SIMBAD e arXiv astro-ph, ou inspecione imagens FITS binárias e catálogos CSV/JSON.',
        () => this.goTo(SimulationModuleId.DATA_REPO)
      ),
      makeCard(
        ++i,
        'Workspace de Pesquisa & Gemini',
        'Salve execuções, compare varreduras de parâmetros, analise artigos enviados e consulte literatura astrofísica com busca fundamentada no Google.',
        () => this.goTo(SimulationModuleId.WORKSPACE)
      )
    );
    infraSection.appendChild(utilGrid);

    panel.append(modSection, infraSection);
    this.bodyEl.appendChild(panel);
  }

  private drawConstellationChart(canvas: HTMLCanvasElement, width: number, height: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#030303';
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
      ctx.fillStyle = rand() > 0.85 ? 'rgba(229, 229, 229, 0.8)' : 'rgba(255, 255, 255, 0.65)';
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
    ctx.fillStyle = '#E5E5E5';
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
      // Label and symbol as separate text nodes so the label can be translated.
      const pName = el('span', 'hud-param-name');
      pName.append(document.createTextNode(spec.label));
      if (!spec.label.includes("(")) {
        const sym = el('span', 'hud-param-sym', ` ${spec.symbol}`);
        sym.setAttribute('data-no-i18n', '');
        pName.append(sym);
      }
      top.append(
        pName,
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
      pItem.title = spec.description;
      pItem.append(top, ctrlRow);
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
        series: [{ id: 'traj', label: this.numMethod, color: '#E5E5E5', points: bench.trajectory }],
        marker: { x: 0, y: 0, label: 'Focus (M)', color: '#fafafa' },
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
            color: '#4C4C4C',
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
        series: [{ id: 'fft', label: 'Power', color: '#E5E5E5', points: fftPts }],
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
