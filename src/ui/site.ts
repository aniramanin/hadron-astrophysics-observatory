/**
 * Hadron public site — the institutional pages (home, departments, founder, software),
 * following the Hadron brand deck: black & white sections, geometric type,
 * grey/white emphasis and green only in small details.
 *
 * The observatory's tools live behind the "Observatório" area (members only).
 */
import { SimulationModuleId } from '../types.ts';
import { publicAsset } from '../data/runtime.ts';

export type DeptId = 'tad' | 'oad' | 'ppd' | 'cd';

export interface SiteNav {
  goHome(section?: string): void;
  goDept(id: DeptId): void;
  goObservatory(): void;
  goModule(id: SimulationModuleId): void;
  /** Whether the signed-in person may work inside a department. */
  deptAccess(id: DeptId): 'ok' | 'loading' | 'signed-out' | 'pending' | 'other';
  signIn(): void;
}

interface Department {
  id: DeptId;
  code: string;
  name: string;
  tagline: string;
  image: string | null;
  overview: string[];
  areas: Array<[string, string]>;
  tools: SimulationModuleId[];
}

export const DEPARTMENTS: Department[] = [
  {
    id: 'tad',
    code: 'TAD',
    name: 'Departamento de Astronomia Teórica',
    tagline: 'entender o cosmos por meio de modelos matemáticos, analíticos e computacionais baseados nas leis físicas e químicas',
    image: 'img/math.jpg',
    overview: [
      'O Departamento de Astronomia Teórica investiga fenômenos astronômicos por meio de modelagem matemática, teorias físicas, métodos analíticos e abordagens computacionais.',
      'Sua pesquisa busca compreender os mecanismos físicos que governam objetos celestes, sistemas astronômicos e fenômenos cósmicos, desenvolvendo modelos teóricos que descrevem suas propriedades, interações, dinâmica e evolução — integrando mecânica clássica, física gravitacional, termodinâmica, teoria eletromagnética e modelagem computacional.',
    ],
    areas: [
      ['Mecânica Celeste & Dinâmica Orbital', 'Investigação matemática de sistemas gravitacionais, movimento orbital, trajetórias planetárias, estabilidade orbital e interações gravitacionais entre corpos celestes.'],
      ['Astrofísica Estelar Teórica', 'Estudo da estrutura estelar, dos processos físicos internos, da geração de energia, da evolução estelar e de modelos teóricos do ciclo de vida das estrelas.'],
      ['Física Planetária & Planetologia Teórica', 'Investigação da formação planetária, estruturas internas, dinâmica atmosférica, processos térmicos e evolução física de sistemas planetários.'],
      ['Astrofísica Gravitacional', 'Investigação teórica de fenômenos gravitacionais, objetos compactos, buracos negros, estrelas de nêutrons, processos de acreção e efeitos relativísticos.'],
      ['Dinâmica de Sistemas Estelares & Binários', 'Modelagem matemática de sistemas estelares, interações binárias, perturbações gravitacionais, evolução orbital e estabilidade dinâmica.'],
      ['Astrofísica Teórica de Altas Energias', 'Estudo de processos astrofísicos energéticos, jatos relativísticos, dinâmica de plasmas, mecanismos de radiação e ambientes cósmicos extremos.'],
      ['Astronomia Computacional & Modelagem Numérica', 'Desenvolvimento e aplicação de métodos computacionais, simulações numéricas, algoritmos matemáticos e modelos teóricos para investigar sistemas astronômicos.'],
      ['Astronomia Relativística', 'Investigação de fenômenos astronômicos pela relatividade geral e especial, incluindo lentes gravitacionais, movimento orbital relativístico e efeitos do espaço-tempo.'],
    ],
    tools: [SimulationModuleId.STELLAR, SimulationModuleId.BLACK_HOLE, SimulationModuleId.NUMERICAL],
  },
  {
    id: 'oad',
    code: 'OAD',
    name: 'Departamento de Astronomia Observacional',
    tagline: 'coletar e registrar dados sobre o universo por meio de observações diretas',
    image: 'img/milkyway.jpg',
    overview: [
      'O Departamento de Astronomia Observacional se dedica ao estudo sistemático de objetos celestes e fenômenos astronômicos por meio de observações diretas, aquisição de dados e análise científica.',
      'Com técnicas observacionais, instrumentação astronômica e métodos computacionais, o departamento investiga as propriedades físicas, estruturas, dinâmica e evolução dos corpos celestes em todo o universo.',
    ],
    areas: [
      ['Astronomia Óptica', 'Observação e análise de objetos celestes na luz visível, incluindo estrelas, nebulosas, galáxias e outras fontes astronômicas.'],
      ['Astronomia Planetária', 'Observação de planetas, luas, atmosferas planetárias, relevos e outros fenômenos do Sistema Solar.'],
      ['Astronomia Estelar', 'Investigação de propriedades estelares, variabilidade, evolução, sistemas binários e populações estelares a partir de dados observacionais.'],
      ['Galáxias & Objetos de Céu Profundo', 'Observação e caracterização de galáxias, nebulosas, aglomerados globulares, aglomerados abertos e outros objetos de céu profundo.'],
      ['Astrometria & Análise Orbital', 'Medição de posições e movimentos celestes, determinação de coordenadas, estimativa de órbitas e análise do comportamento dinâmico dos astros.'],
      ['Pequenos Corpos do Sistema Solar', 'Observação e caracterização de asteroides, cometas, objetos próximos da Terra e outros corpos menores, incluindo suas propriedades orbitais e físicas.'],
      ['Espectroscopia & Fotometria Astronômica', 'Análise da radiação eletromagnética para investigar composição, temperatura, luminosidade, brilho e características físicas de fontes astronômicas.'],
      ['Astronomia no Domínio do Tempo', 'Monitoramento de variabilidade astronômica, eventos transientes, estrelas variáveis, supernovas e outros fenômenos dependentes do tempo.'],
      ['Instrumentação & Imageamento Astronômico', 'Estudo e uso de telescópios, sistemas de imagem, sensores CCD e CMOS, calibração observacional e processamento de imagens astronômicas.'],
    ],
    tools: [SimulationModuleId.TELESCOPE, SimulationModuleId.PLANETARY, SimulationModuleId.NEO, SimulationModuleId.DATA_REPO],
  },
  {
    id: 'ppd',
    code: 'PPD',
    name: 'Departamento de Física de Partículas',
    tagline: 'descobrir a composição do nosso universo',
    image: 'img/particles.jpg',
    overview: [
      'O Departamento de Física de Partículas investiga os constituintes fundamentais da matéria e da radiação, junto com as forças e interações que governam o universo físico.',
      'Por meio de abordagens teóricas, computacionais e experimentais, o departamento explora as leis fundamentais da natureza e o comportamento das partículas nas menores escalas.',
    ],
    areas: [
      ['Partículas Elementares', 'Investigação de quarks, léptons, bósons, antipartículas e da estrutura fundamental da matéria.'],
      ['Modelo Padrão & Além', 'Estudo das interações fundamentais, simetrias, leis de conservação e extensões teóricas além do Modelo Padrão.'],
      ['Física de Altas Energias', 'Pesquisa sobre colisões de partículas, escalas de energia, comportamento de partículas e fenômenos físicos de alta energia.'],
      ['Detecção de Partículas', 'Análise de métodos de detecção e de decaimentos de partículas.'],
      ['Física de Astropartículas', 'Exploração de neutrinos, matéria escura, raios cósmicos e da conexão entre partículas fundamentais e a evolução do universo.'],
    ],
    tools: [SimulationModuleId.ISM, SimulationModuleId.NUMERICAL],
  },
  {
    id: 'cd',
    code: 'CD',
    name: 'Departamento de Cosmologia',
    tagline: 'descobrir como o nosso universo começou',
    image: null,
    overview: [
      'O Departamento de Cosmologia investiga a origem, a estrutura, a evolução e o destino final do universo.',
      'Por meio de abordagens teóricas, observacionais e computacionais, busca compreender os processos físicos que moldaram o cosmos desde seus primeiros instantes até o estado atual.',
    ],
    areas: [
      ['Universo Primordial & Inflação Cósmica', 'Investigação dos primeiros estágios do universo, condições primordiais, modelos inflacionários e processos que estabeleceram as bases da evolução cósmica.'],
      ['Matéria Escura & Energia Escura', 'Estudo da natureza, propriedades, distribuição e influência cosmológica da matéria e da energia escuras, incluindo seu papel na expansão e na estrutura do universo.'],
      ['Estrutura em Grande Escala do Universo', 'Investigação da distribuição de galáxias, formação da teia cósmica, aglomerados de galáxias, vazios cósmicos e evolução da matéria em escalas cosmológicas.'],
      ['Radiação Cósmica de Fundo (CMB)', 'Análise da radiação remanescente do universo primordial, suas anisotropias, polarização e implicações para os modelos cosmológicos.'],
      ['Expansão Cósmica & Modelos Cosmológicos', 'Estudo da história de expansão do universo, parâmetros cosmológicos, constante de Hubble e modelos teóricos da evolução cósmica.'],
      ['Ondas Gravitacionais Cosmológicas', 'Investigação de ondas gravitacionais como sondas do universo primordial, de fenômenos primordiais e da física fundamental.'],
      ['Gravitação & Relatividade Cosmológica', 'Exploração da relatividade geral, geometria do espaço-tempo, fenômenos gravitacionais em grande escala e teorias alternativas da gravidade.'],
    ],
    tools: [SimulationModuleId.COSMOLOGY, SimulationModuleId.GALACTIC],
  },
];

interface Director {
  name: string;
  role: string;
  dept: DeptId;
  photo: string;
  bio: string;
}

export const DIRECTORS: Director[] = [
  {
    name: 'Raylla',
    role: 'Diretora',
    dept: 'tad',
    photo: 'img/raylla.jpg',
    bio: 'Bacharel em Física e Engenharia de Computação, possui interesses interdisciplinares nas áreas de Astronomia, Astrofísica, Cosmologia, Gravitação, Matemática e Tecnologia. Desenvolve atividades de pesquisa científica, com especial interesse em Astrofísica Teórica e Física dos Buracos Negros.',
  },
];

export const TOOL_LABELS: Partial<Record<SimulationModuleId, string>> = {
  [SimulationModuleId.TELESCOPE]: 'Telescópio',
  [SimulationModuleId.STELLAR]: 'Evolução Estelar',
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

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className: string, text: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', className, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function img(path: string, className: string, alt = ''): HTMLImageElement {
  const i = el('img', className);
  i.src = publicAsset(path);
  i.alt = alt;
  i.loading = 'lazy';
  i.decoding = 'async';
  return i;
}

/** Big two-tone word pair from the deck ("Visão / geral", "Áreas de / pesquisa"). */
function bigPair(top: string, bottom: string): HTMLElement {
  const h = el('h2', 'site-bigpair');
  h.append(el('span', 'site-bigpair-top', top), el('span', 'site-bigpair-bottom', bottom));
  return h;
}

function footer(nav: SiteNav): HTMLElement {
  const f = el('footer', 'site-footer');
  f.id = 'site-contato';
  const brand = el('div', 'site-footer-brand');
  brand.appendChild(img('brand/hadron-logo.png', 'site-footer-logo', 'hadron'));
  brand.appendChild(el('p', 'site-footer-tag', 'Hub de Astronomia, Pesquisa do Espaço Profundo & Observação da Natureza'));
  const contact = el('div', 'site-contact');
  contact.appendChild(el('h4', '', 'Contato'));
  const link = (href: string, label: string, icon: string) => {
    const a = el('a', 'site-contact-link');
    a.href = href;
    if (href.startsWith('http')) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    a.setAttribute('data-no-i18n', '');
    a.innerHTML = `${icon}<span></span>`;
    a.querySelector('span')!.textContent = label;
    return a;
  };
  contact.append(
    link(
      'https://instagram.com/hadron.br',
      '@hadron.br',
      '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.6"/><circle cx="17.3" cy="6.7" r="1.1" fill="currentColor"/></svg>'
    ),
    link(
      'mailto:hadronobservatory@gmail.com',
      'hadronobservatory@gmail.com',
      '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" stroke="currentColor" stroke-width="1.6"/><path d="m4 7 8 6 8-6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    )
  );
  brand.appendChild(contact);
  const cols = el('div', 'site-footer-cols');
  const col = (title: string, links: Array<[string, () => void]>) => {
    const c = el('div', 'site-footer-col');
    c.appendChild(el('h4', '', title));
    links.forEach(([label, fn]) => c.appendChild(button('site-footer-link', label, fn)));
    return c;
  };
  cols.append(
    col('Hadron', [
      ['Sobre nós', () => nav.goHome('sobre')],
      ['Fundadora', () => nav.goHome('fundadora')],
      ['Direção', () => nav.goHome('direcao')],
      ['Software', () => nav.goHome('software')],
    ]),
    col('Departamentos', DEPARTMENTS.map((d) => [d.code, () => nav.goDept(d.id)] as [string, () => void])),
    col('Observatório', [
      ['Acessar o observatório', () => nav.goObservatory()],
      ['Telescópio', () => nav.goModule(SimulationModuleId.TELESCOPE)],
    ])
  );
  const bottom = el('div', 'site-footer-bottom');
  bottom.setAttribute('data-no-i18n', '');
  bottom.textContent = `© ${new Date().getFullYear()} hadron · hadronobservatory.com`;
  f.append(brand, cols, bottom);
  return f;
}

// ---------------------------------------------------------------- home

export function renderSiteHome(host: HTMLElement, nav: SiteNav, drawSky: (c: HTMLCanvasElement, w: number, h: number) => void): void {
  const page = el('div', 'site-page');

  // Hero — presents the whole Hadron first; the observatory comes further down
  const hero = el('section', 'site-hero');
  const copy = el('div', 'site-hero-copy');
  const heroTitle = el('h1', 'site-hero-title', 'hadron');
  heroTitle.setAttribute('data-no-i18n', '');
  copy.append(el('p', 'site-hero-kicker', 'conheça a'), heroTitle);
  copy.appendChild(
    el(
      'p',
      'site-hero-text',
      'A Hadron é um instituto de ciências espaciais e observatório astronômico independente, dedicado a ampliar o conhecimento científico por meio da astronomia teórica e observacional, da astrofísica computacional, da inovação científica e da educação.'
    )
  );
  copy.appendChild(
    el(
      'p',
      'site-hero-text',
      'Nosso objetivo é criar um ambiente onde pesquisadores, estudantes e entusiastas da ciência possam investigar o universo, desenvolver projetos científicos, analisar dados astronômicos e explorar as questões fundamentais sobre o espaço e as leis físicas que o governam.'
    )
  );
  const pills = el('div', 'site-pills');
  pills.append(
    button('site-pill', 'Departamentos', () => nav.goHome('departamentos')),
    button('site-pill', 'Direção', () => nav.goHome('direcao')),
    button('site-pill', 'Observatório', () => nav.goHome('conheca-observatorio'))
  );
  copy.appendChild(pills);
  const sky = el('div', 'site-sky');
  const canvas = el('canvas', 'site-sky-canvas');
  drawSky(canvas, 640, 620);
  sky.appendChild(canvas);
  hero.append(copy, sky);
  page.appendChild(hero);

  // HADRON acrostic (white)
  const about = el('section', 'site-band site-band-light site-acrostic');
  about.id = 'site-sobre';
  const acro = el('div', 'site-acrostic-text');
  acro.setAttribute('data-no-i18n', '');
  const lines: Array<[string, string]> = [
    ['H', 'ub of'],
    ['A', 'stronomy,'],
    ['D', 'eep-space'],
    ['R', 'esearch &'],
    ['O', 'bservation of'],
    ['N', 'ature'],
  ];
  const h = el('h2', 'site-acrostic-title');
  lines.forEach(([first, rest]) => {
    const line = el('span', 'site-acrostic-line');
    line.append(el('b', '', first), document.createTextNode(rest));
    h.appendChild(line);
  });
  acro.appendChild(h);
  const aboutCopy = el('div', 'site-acrostic-copy');
  aboutCopy.append(
    el('p', 'site-eyebrow', 'Sobre nós'),
    el(
      'p',
      'site-lead',
      'Hub de Astronomia, Pesquisa do Espaço Profundo & Observação da Natureza. Um observatório virtual com departamentos de pesquisa, dados astronômicos reais e ferramentas científicas para quem quer fazer ciência de verdade.'
    )
  );
  const aboutLeft = el('div', 'site-acrostic-left');
  aboutLeft.append(acro, aboutCopy);
  const aboutImg = el('div', 'site-circle-img site-circle-right');
  aboutImg.appendChild(img('img/stars.jpg', '', ''));
  about.append(aboutLeft, aboutImg);
  page.appendChild(about);

  // Departments — what each one does, open to everyone; the work inside needs an approved account
  const deps = el('section', 'site-band site-departments');
  deps.id = 'site-departamentos';
  deps.appendChild(el('h2', 'site-section-title', 'departamentos'));
  deps.appendChild(
    el(
      'p',
      'site-lead site-lead-dark site-dept-intro',
      'A pesquisa da Hadron é organizada em quatro departamentos. Conheça o que cada um estuda; para trabalhar dentro de um departamento, entre com sua conta e aguarde a aprovação da coordenação.'
    )
  );
  const grid = el('div', 'site-dept-grid');
  for (const d of DEPARTMENTS) {
    const card = el('button', 'site-dept-card');
    card.type = 'button';
    const capsule = el('div', 'site-dept-capsule is-empty');
    capsule.appendChild(el('span', 'site-dept-name', d.name));
    card.append(capsule, el('span', 'site-dept-code', d.code));
    card.addEventListener('click', () => nav.goDept(d.id));
    grid.appendChild(card);
  }
  deps.appendChild(grid);
  const explain = el('div', 'site-dept-explain');
  for (const d of DEPARTMENTS) {
    const item = el('article', 'site-dept-explain-item');
    const head = el('div', 'site-dept-explain-head');
    head.append(el('span', 'site-dept-explain-code', d.code), el('h3', '', d.name));
    const tag = el('p', 'site-dept-explain-tag');
    tag.append(el('b', '', 'Objetivo'), document.createTextNode(' · '), el('span', '', d.tagline));
    item.append(head, tag, el('p', 'site-dept-explain-text', d.overview[0]));
    const chips = el('ul', 'site-dept-explain-areas');
    d.areas.forEach(([title]) => chips.appendChild(el('li', '', title)));
    item.append(chips, button('site-dept-explain-more', 'Conhecer o departamento →', () => nav.goDept(d.id)));
    explain.appendChild(item);
  }
  deps.appendChild(explain);
  page.appendChild(deps);

  // Founder (white)
  const founder = el('section', 'site-band site-band-light site-founder');
  founder.id = 'site-fundadora';
  const fCopy = el('div', 'site-founder-copy');
  const fTitle = el('h2', 'site-founder-title');
  fTitle.append(el('span', 'site-founder-kicker', 'conheça a'), el('span', '', 'Fundadora'));
  fCopy.append(fTitle, el('h3', 'site-founder-name', 'Luiza Arievilo'));
  [
    'Astronauta análoga brasileira, pesquisadora em astronomia e física, divulgadora científica e fundadora do Aerospace Innovation Center (AIC) da LIASTRA.',
    'Estudante de graduação em Física, seus interesses abrangem física teórica, astrofísica, cosmologia e ciências espaciais. Seu trabalho reflete o compromisso com a pesquisa científica, a colaboração interdisciplinar e a democratização do conhecimento científico.',
    'Também participa de iniciativas de ciência cidadã e de atividades científicas internacionais, contribuindo com projetos que conectam pesquisa astronômica, engajamento público e educação científica.',
  ].forEach((p) => fCopy.appendChild(el('p', 'site-founder-text', p)));
  const fImg = el('div', 'site-circle-img site-circle-right site-founder-img');
  fImg.appendChild(img('img/founder.jpg', '', 'Luiza Arievilo'));
  founder.append(fCopy, fImg);
  page.appendChild(founder);

  // Direction — department directors
  const direction = el('section', 'site-band site-direction');
  direction.id = 'site-direcao';
  direction.append(
    el('h2', 'site-section-title', 'direção'),
    el('p', 'site-lead site-lead-dark site-dept-intro', 'Quem coordena a pesquisa em cada departamento da Hadron.')
  );
  const dirGrid = el('div', 'site-direction-grid');
  for (const p of DIRECTORS) {
    const dept = DEPARTMENTS.find((d) => d.id === p.dept);
    const card = el('article', 'site-director');
    const photo = el('div', 'site-director-photo');
    photo.appendChild(img(p.photo, '', p.name));
    const body = el('div', 'site-director-body');
    const nm = el('h3', 'site-director-name', p.name);
    nm.setAttribute('data-no-i18n', '');
    body.append(
      nm,
      (() => {
        const role = el('p', 'site-director-role');
        const code = el('span', '', dept?.code ?? '');
        code.setAttribute('data-no-i18n', '');
        role.append(el('span', '', p.role), document.createTextNode(' · '), code);
        return role;
      })(),
      el('p', 'site-director-dept', dept?.name ?? ''),
      el('p', 'site-director-bio', p.bio)
    );
    card.append(photo, body);
    dirGrid.appendChild(card);
  }
  direction.appendChild(dirGrid);
  page.appendChild(direction);

  // Research like a scientist (black, moon)
  const sci = el('section', 'site-band site-scientist');
  sci.id = 'site-conheca-observatorio';
  const sciCopy = el('div', 'site-scientist-copy');
  const sciTitle = el('h2', 'site-display');
  sciTitle.append(document.createTextNode('Pesquise'), el('br'), document.createTextNode('como um'), el('br'), el('em', '', 'cientista'));
  sciCopy.append(
    sciTitle,
    el(
      'p',
      'site-lead site-lead-dark',
      'Telescópio virtual com imagens reais do céu, simulações com física de verdade e arquivos astronômicos ao vivo — reunidos em um só observatório.'
    ),
    button('site-cta', 'Acessar o observatório', () => nav.goObservatory())
  );
  sci.append(sciCopy, img('img/moon.jpg', 'site-moon', ''));
  page.appendChild(sci);

  // Software
  const soft = el('section', 'site-band site-software');
  soft.id = 'site-software';
  const sCopy = el('div', 'site-software-copy');
  const logoRow = el('div', 'site-software-logo');
  logoRow.setAttribute('data-no-i18n', '');
  logoRow.append(img('brand/hadron-logo.png', 'site-software-wordmark', 'hadron'), el('span', '', 'software'));
  sCopy.appendChild(logoRow);
  const list = el('ul', 'site-software-list');
  ['Observatório Virtual', 'Repositório de Dados', 'Aulas Virtuais & Suporte', 'Astrometria', 'Espectroscópio', 'Hub de Departamentos'].forEach((item) =>
    list.appendChild(el('li', '', item))
  );
  sCopy.append(
    list,
    el('p', 'site-lead site-lead-dark', 'Acesso exclusivo para alunos e membros da Hadron.'),
    button('site-cta', 'Entrar no observatório', () => nav.goObservatory())
  );
  const device = el('div', 'site-software-device');
  const screen = el('div', 'site-device-screen');
  const devCanvas = el('canvas', 'site-device-canvas');
  drawSky(devCanvas, 560, 340);
  screen.append(devCanvas, img('brand/hadron-logo.png', 'site-device-logo', 'hadron'));
  device.append(screen, el('div', 'site-device-base'));
  soft.append(sCopy, device);
  page.appendChild(soft);

  page.appendChild(footer(nav));
  host.appendChild(page);
}

// ---------------------------------------------------------------- department page

export function renderDepartment(host: HTMLElement, id: DeptId, nav: SiteNav): void {
  const d = DEPARTMENTS.find((x) => x.id === id) ?? DEPARTMENTS[0];
  const page = el('div', 'site-page');

  const hero = el('section', 'site-band site-dept-hero');
  const copy = el('div', 'site-dept-hero-copy');
  copy.append(
    button('site-back', '← Departamentos', () => nav.goHome('departamentos')),
    el('p', 'site-dept-hero-code', d.code),
    el('h1', 'site-dept-hero-name', d.name),
    el('p', 'site-dept-hero-tag', d.tagline)
  );
  for (const dir of DIRECTORS.filter((x) => x.dept === d.id)) {
    const line = el('p', 'site-dept-hero-dir');
    const nm = el('strong', '', dir.name);
    nm.setAttribute('data-no-i18n', '');
    line.append(el('span', '', dir.role), document.createTextNode(': '), nm);
    copy.appendChild(line);
  }
  hero.appendChild(copy);
  const visual = el('div', `site-circle-img site-circle-right${d.image ? '' : ' is-empty'}`);
  if (d.image) visual.appendChild(img(d.image, '', ''));
  hero.appendChild(visual);
  page.appendChild(hero);

  const overview = el('section', 'site-band site-band-light site-overview');
  const oLeft = el('div', 'site-overview-left');
  oLeft.append(bigPair('Visão', 'geral'), el('p', 'site-overview-dept', d.name));
  const oText = el('div', 'site-overview-text');
  d.overview.forEach((p) => oText.appendChild(el('p', '', p)));
  overview.append(oLeft, oText);
  page.appendChild(overview);

  const areas = el('section', 'site-band site-band-light site-areas');
  const aLeft = el('div', 'site-overview-left');
  aLeft.appendChild(bigPair('Áreas de', 'pesquisa'));
  const list = el('div', 'site-areas-list');
  d.areas.forEach(([title, text]) => {
    const item = el('div', 'site-area');
    item.append(el('h3', '', title), el('p', '', text));
    list.appendChild(item);
  });
  areas.append(aLeft, list);
  page.appendChild(areas);

  const tools = el('section', 'site-band site-dept-tools');
  const tCopy = el('div');
  tCopy.append(
    el('p', 'site-dept-hero-code', d.code),
    el('h2', 'site-section-title site-section-title-sm', 'ferramentas do departamento'),
    el(
      'p',
      'site-lead site-lead-dark',
      'Simulações e instrumentos do observatório usados nas pesquisas deste departamento. O trabalho dentro do departamento é exclusivo para membros aprovados.'
    )
  );
  const access = nav.deptAccess(d.id);
  const pills = el('div', 'site-tool-pills');
  d.tools.forEach((t) => {
    const b = button('site-pill', TOOL_LABELS[t] ?? t, () => nav.goModule(t));
    if (access !== 'ok') b.disabled = true;
    pills.appendChild(b);
  });
  const side = el('div', 'site-dept-access');
  side.appendChild(pills);
  if (access !== 'ok') {
    const lock = el('div', 'site-dept-lock');
    const msg: Record<string, string> = {
      loading: 'Verificando seu acesso…',
      'signed-out': 'Entre com sua conta para pedir acesso a este departamento.',
      pending: 'Seu pedido de acesso está em análise. Assim que a coordenação aprovar, as ferramentas abrem aqui.',
      other: 'Sua conta está ligada a outro departamento. Se você também faz parte deste, peça à coordenação da Hadron.',
    };
    lock.appendChild(el('p', '', msg[access]));
    if (access === 'signed-out') lock.appendChild(button('site-cta', 'Entrar com Google', () => nav.signIn()));
    side.appendChild(lock);
  }
  tools.append(tCopy, side);
  page.appendChild(tools);

  page.appendChild(footer(nav));
  host.appendChild(page);
}
