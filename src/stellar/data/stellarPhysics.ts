import { localeTag } from '../../i18n/i18n.ts';
export type MassRegime = 'low' | 'intermediate' | 'high' | 'extreme';

export type PhaseId =
  | 'nebula'
  | 'protostar'
  | 'main_sequence'
  | 'blue_dwarf'
  | 'subgiant_red_giant'
  | 'helium_burning_agb'
  | 'planetary_nebula'
  | 'white_dwarf'
  | 'black_dwarf'
  | 'supergiant'
  | 'supernova'
  | 'neutron_star'
  | 'black_hole';

export interface InternalLayer {
  name: string;
  radiusFraction: number; // 0 to 1 from center
  color: string;
  temperatureLabel: string;
  composition: string;
  description: string;
}

export interface PhaseMetrics {
  surfaceTempK: number;
  coreTempMK: number; // Millions of Kelvin
  luminositySolar: number; // L / L_sun
  radiusSolar: number; // R / R_sun
  massSolar: number; // Current M / M_sun
  durationLabel: string;
  ageElapsedLabel: string;
  spectralClass: string;
  activeFuel: string;
  dominantPressure: string;
  gravityVsPressure: {
    gravity: number; // 0-100 visual equilibrium index
    thermalRadiation: number;
    quantumDegeneracy: number;
    stateLabel: string;
  };
  hrCoords: {
    tempK: number;
    luminositySolar: number;
  };
  visualColorHex: string;
  coronaColorHex: string;
  layers: InternalLayer[];
}

export interface StellarPhaseDefinition {
  id: PhaseId;
  orderIndex: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  categoryLabel: string;
  massApplicability: string;
  summary: string;
  detailedPhysics: string[];
  nuclearEquations: {
    name: string;
    equation: string;
    energyNote: string;
  }[];
  hydrostaticBalance: string;
  realExamples: {
    name: string;
    detail: string;
  }[];
  keyFacts: string[];
}

export interface StarPreset {
  id: string;
  name: string;
  massSolar: number;
  tagline: string;
  regimeLabel: string;
}

export const STAR_PRESETS: StarPreset[] = [
  {
    id: 'red-dwarf',
    name: 'Anã Vermelha (Proxima)',
    massSolar: 0.12,
    tagline: 'Convecção total e vida útil de trilhões de anos',
    regimeLabel: 'Baixa Massa',
  },
  {
    id: 'solar',
    name: 'Tipo Solar (Sol)',
    massSolar: 1.0,
    tagline: 'Equilíbrio estável por 10 bilhões de anos até Nebulosa Planetária',
    regimeLabel: 'Massa Intermediária',
  },
  {
    id: 'massive',
    name: 'Estrela Massiva (Betelgeuse)',
    massSolar: 15.0,
    tagline: 'Fusão rápida até o Ferro, Supernova Tipo II e Estrela de Nêutrons',
    regimeLabel: 'Alta Massa',
  },
  {
    id: 'hypergiant',
    name: 'Supermassiva (Classe O)',
    massSolar: 32.0,
    tagline: 'Radiação extrema e colapso direto em Buraco Negro Estelar',
    regimeLabel: 'Massa Extrema',
  },
];

export function getMassRegime(massSolar: number): MassRegime {
  if (massSolar < 0.5) return 'low';
  if (massSolar <= 8.0) return 'intermediate';
  if (massSolar <= 20.0) return 'high';
  return 'extreme';
}

export function getRegimeInfo(massSolar: number): {
  regime: MassRegime;
  label: string;
  fateSummary: string;
  pathway: PhaseId[];
} {
  const regime = getMassRegime(massSolar);
  switch (regime) {
    case 'low':
      return {
        regime,
        label: 'Estrela de Baixa Massa (< 0,5 M☉)',
        fateSummary:
          'Convecção total impede o acúmulo de núcleo inerte. Evolui lentamente para Anã Azul teórica e termina como Anã Branca de Hélio.',
        pathway: ['nebula', 'protostar', 'main_sequence', 'blue_dwarf', 'white_dwarf', 'black_dwarf'],
      };
    case 'intermediate':
      return {
        regime,
        label: 'Estrela de Massa Intermediária (0,5 – 8 M☉)',
        fateSummary:
          'Funde Hidrogênio e depois Hélio em Carbono/Oxigênio. Ejeta seu envelope como Nebulosa Planetária e deixa uma Anã Branca.',
        pathway: [
          'nebula',
          'protostar',
          'main_sequence',
          'subgiant_red_giant',
          'helium_burning_agb',
          'planetary_nebula',
          'white_dwarf',
          'black_dwarf',
        ],
      };
    case 'high':
      return {
        regime,
        label: 'Estrela de Alta Massa (8 – 20 M☉)',
        fateSummary:
          'Fusão em camadas concêntricas até o núcleo de Ferro. Colapsa em Supernova e forma uma Estrela de Nêutrons (Pulsar).',
        pathway: ['nebula', 'protostar', 'main_sequence', 'supergiant', 'supernova', 'neutron_star'],
      };
    case 'extreme':
      return {
        regime,
        label: 'Estrela Supermassiva (> 20 M☉)',
        fateSummary:
          'Luminosidade colossal e perda intensa de massa. O núcleo excede o limite de Tolman-Oppenheimer-Volkoff e colapsa em Buraco Negro.',
        pathway: ['nebula', 'protostar', 'main_sequence', 'supergiant', 'supernova', 'black_hole'],
      };
  }
}

export const ALL_PHASES: Record<PhaseId, StellarPhaseDefinition> = {
  nebula: {
    id: 'nebula',
    orderIndex: 1,
    title: 'Nebulosa Molecular (Berçário Estelar)',
    shortTitle: 'Nebulosa',
    subtitle: 'Colapso gravitacional de uma nuvem fria de gás e poeira interestelar',
    categoryLabel: 'Formação Inicial',
    massApplicability: 'Todas as massas (0,08 a > 100 M☉)',
    summary:
      'Toda estrela nasce dentro de nuvens moleculares gigantes compostas por ~70% de Hidrogênio molecular (H₂), ~28% de Hélio e ~2% de elementos mais pesados (poeira cósmica). Quando uma perturbação supera a pressão interna da nuvem, a gravidade inicia o colapso.',
    detailedPhysics: [
      'Em temperaturas extremamente baixas (10 K a 30 K), a pressão térmica do gás é insuficiente para conter grandes concentrações de massa. Quando um fragmento ultrapassa a chamada Massa de Jeans, torna-se gravitacionalmente instável e começa a contrair-se em queda livre.',
      'A perturbação inicial costuma vir de ondas de choque de supernovas vizinhas, colisões entre nuvens moleculares ou passagem por braços espirais de galáxias. A nuvem fragmenta-se em dezenas ou milhares de glóbulos densos — explicando por que estrelas nascem em aglomerados.',
      'À medida que a densidade sobe, a conservação do momento angular faz a nuvem girar mais rápido e achatar-se em um disco, enquanto a energia potencial gravitacional liberada começa a aquecer o centro opaco.'
    ],
    nuclearEquations: [
      {
        name: 'Critério de Instabilidade de Jeans',
        equation: 'M_J ∝ (T³ / ρ)^(1/2)',
        energyNote: 'Sem fusão nuclear ainda; energia vem exclusivamente da contração gravitacional (mecanismo de Kelvin-Helmholtz inicial).'
      }
    ],
    hydrostaticBalance:
      'Desequilíbrio gravitacional: a força da gravidade supera a pressão térmica e turbulenta do gás frio, mantendo a nuvem em contração acelerada.',
    realExamples: [
      { name: 'Nebulosa de Órion (M42)', detail: 'Berçário ativo a 1.344 anos-luz com milhares de protoestrelas em formação' },
      { name: 'Pilares da Criação (M16)', detail: 'Colunas de gás e poeira molecular esculpidas por radiação jovem na Nebulosa da Águia' }
    ],
    keyFacts: [
      'Composição primordial: 71% Hidrogênio, 27% Hélio e 2% metais astronômicos (C, O, Fe, silicatos).',
      'Densidade inicial típica de 10² a 10⁶ moléculas/cm³ — mais rarefeita que qualquer vácuo terrestre, mas colossal em escala de anos-luz.',
      'Duração da fragmentação inicial: cerca de 100 mil a poucos milhões de anos.'
    ]
  },

  protostar: {
    id: 'protostar',
    orderIndex: 2,
    title: 'Protoestrela (Fase T Tauri / Pré-Sequência Principal)',
    shortTitle: 'Protoestrela',
    subtitle: 'Núcleo hidrostático opaco com disco de acreção e jatos bipolares',
    categoryLabel: 'Contração Gravitacional',
    massApplicability: 'Todas as massas',
    summary:
      'Quando o núcleo central fica denso o suficiente para reter a radiação infravermelha, a queda livre desacelera. Forma-se um objeto central quente rodeado por um disco protoplanetário e jatos magnéticos polares que expelem excesso de momento angular.',
    detailedPhysics: [
      'A energia potencial gravitacional convertida em calor eleva a temperatura central para milhões de Kelvin. Na superfície (~3.000–4.500 K), a protoestrela brilha intensamente no infravermelho através da poeira ao redor, mas ainda não funde Hidrogênio-1 de forma sustentada.',
      'Ao redor de ~1 milhão de Kelvin, ocorre uma breve fusão de Deutério (²H), que ajuda a regular a temperatura interna temporariamente. Campos magnéticos intensos canalizam parte do gás do disco para os polos, lançando jatos relativísticos chamados Objetos Herbig-Haro.',
      'Em estrelas massivas (> 8 M☉), a contração é tão veloz (cerca de 10⁵ anos) que a estrela já acende o núcleo enquanto ainda está engolindo o casulo de gás ao redor.'
    ],
    nuclearEquations: [
      {
        name: 'Queima Temporária de Deutério',
        equation: '²H + ¹H → ³He + γ  (+5,49 MeV)',
        energyNote: 'Ocorre por volta de 10⁶ K; o calor principal da fase ainda provém da contração de Kelvin-Helmholtz.'
      }
    ],
    hydrostaticBalance:
      'Quase-equilíbrio em contração lenta: a pressão térmica já freia o colapso brusco, mas a estrela perde energia pela superfície e continua encolhendo até o núcleo atingir ~10–15 milhões de Kelvin.',
    realExamples: [
      { name: 'HL Tauri', detail: 'Estrela jovem T Tauri a 450 anos-luz com anéis nítidos de formação planetária fotografados pelo ALMA' },
      { name: 'HH 30', detail: 'Protoestrela clássica exibindo disco escuro de poeira e jatos bipolares perpendiculares' }
    ],
    keyFacts: [
      'É durante o final desta fase que planetas rochosos e gigantes gasosos se agregam no disco protoplanetário.',
      'Estrelas abaixo de 0,08 M☉ (~80 massas de Júpiter) nunca atingem temperatura para fundir ¹H e tornam-se Anãs Marrons.',
      'Ventos estelares vigorosos acabam dissipando o casulo de poeira, revelando a estrela no óptico.'
    ]
  },

  main_sequence: {
    id: 'main_sequence',
    orderIndex: 3,
    title: 'Sequência Principal (Equilíbrio Hidrostático)',
    shortTitle: 'Sequência Principal',
    subtitle: 'Fusão estável de Hidrogênio em Hélio — a fase mais longa da vida estelar',
    categoryLabel: 'Maturidade Estelar',
    massApplicability: 'Todas as estrelas (0,08 a > 100 M☉)',
    summary:
      'Quando o núcleo atinge ~10 milhões de Kelvin, inicia-se a fusão sustentada de Hidrogênio em Hélio. A energia gerada cria uma pressão térmica e de radiação que equilibra exatamente a gravidade, mantendo a estrela estável por 90% de sua existência.',
    detailedPhysics: [
      'A massa inicial dita tudo nesta fase: estrelas abaixo de ~1,3 M☉ fundem Hidrogênio principalmente pela cadeia Próton-Próton (lenta e estável). Estrelas mais massivas (> 1,3 M☉) atingem temperaturas acima de 17 milhões de Kelvin e passam a dominar o Ciclo CNO (Carbono-Nitrogênio-Oxigênio), que é extremamente sensível à temperatura.',
      'A luminosidade escala brutalmente com a massa (L ∝ M^3,5). Uma estrela de 15 M☉ brilha dezenas de milhares de vezes mais que o Sol e consome seu combustível em meros 10 milhões de anos, enquanto uma Anã Vermelha de 0,12 M☉ queima devagar por trilhões de anos.',
      'A estrutura interna também muda conforme a massa: Anãs Vermelhas são totalmente convectivas; estrelas solares têm núcleo radiativo e envelope convectivo; estrelas massivas invertem isso com núcleo convectivo e envelope radiativo.'
    ],
    nuclearEquations: [
      {
        name: 'Cadeia Próton-Próton (M < 1,3 M☉)',
        equation: '4 ¹H → ⁴He + 2 e⁺ + 2 νₑ + 2 γ  (+26,73 MeV)',
        energyNote: 'Converte 0,7% da massa dos prótons em energia pura via E = mc².'
      },
      {
        name: 'Ciclo Catalítico CNO (M ≥ 1,3 M☉)',
        equation: '¹²C + 4 ¹H → ¹²C + ⁴He + 2 e⁺ + 2 νₑ + 3 γ',
        energyNote: 'Taxa proporcional a T¹⁶ — gera núcleos extremamente quentes e alta luminosidade azul-branca.'
      }
    ],
    hydrostaticBalance:
      'Equilíbrio Hidrostático Perfeito: se o núcleo esquenta demais, ele expande e esfria, reduzindo a taxa de fusão; se esfria, contrai e aquece novamente — um termostato gravitacional natural.',
    realExamples: [
      { name: 'Sol (Classe G2V)', detail: 'Estrela de 1,0 M☉ na metade de seus ~10 bilhões de anos na Sequência Principal' },
      { name: 'Proxima Centauri (Classe M5.5V)', detail: 'Anã vermelha de 0,12 M☉ totalmente convectiva com vida estimada em 4 trilhões de anos' },
      { name: 'Sirius A (Classe A1V)', detail: 'Estrela branco-azulada de 2,06 M☉ e 25 vezes mais luminosa que o Sol' }
    ],
    keyFacts: [
      'O Sol converte cerca de 600 milhões de toneladas de Hidrogênio em Hélio a cada segundo.',
      'Um fóton gerado no núcleo solar leva em média 100.000 anos em zigue-zague radiativo até escapar da fotosfera.',
      'Ao longo desta fase, a estrela fica gradualmente mais brilhante pois o acúmulo de Hélio torna o núcleo mais denso.'
    ]
  },

  blue_dwarf: {
    id: 'blue_dwarf',
    orderIndex: 4,
    title: 'Anã Azul (Estágio Teórico de Baixa Massa)',
    shortTitle: 'Anã Azul',
    subtitle: 'Aquecimento tardio de anãs vermelhas antes da exaustão total do Hidrogênio',
    categoryLabel: 'Evolução Lenta',
    massApplicability: 'Baixa massa (0,08 – 0,25 M☉)',
    summary:
      'Estrelas muito pequenas têm convecção do núcleo até a superfície, misturando todo o Hidrogênio disponível. Elas nunca incham em gigantes vermelhas; em vez disso, conforme o Hélio aumenta em toda a estrela, a opacidade cai e a estrela esquenta, ficando azulada antes de apagar.',
    detailedPhysics: [
      'Como o universo tem apenas 13,8 bilhões de anos e uma Anã Vermelha vive trilhões de anos, nenhuma estrela ainda alcançou o estágio de Anã Azul — trata-se de uma previsão robusta de modelos de estrutura estelar.',
      'Ao contrário do Sol, que acumula um núcleo inerte de Hélio e expande suas camadas externas, uma estrela de 0,12 M☉ circula todo o seu gás continuamente. Quando o Hélio passa a dominar a composição global, o peso molecular médio sobe e o raio contrai ligeiramente.',
      'Para irradiar sua energia através de uma atmosfera mais transparente e compacta, a temperatura superficial sobe de ~3.000 K para ~5.000–7.000 K, mudando sua emissão do vermelho para o branco-azulado.'
    ],
    nuclearEquations: [
      {
        name: 'Fusão Residual Global de Prótons',
        equation: '4 ¹H → ⁴He + energia  (em mistura convectiva total)',
        energyNote: 'Praticamente 100% do Hidrogênio inicial da estrela é aproveitado como combustível.'
      }
    ],
    hydrostaticBalance:
      'Equilíbrio térmico em contração gradual: com menos Hidrogênio restante, a estrela precisa comprimir-se e elevar sua temperatura efetiva para manter a luminosidade.',
    realExamples: [
      { name: 'Previsão Astrofísica Futura', detail: 'O universo atual (13,8 Ga) é jovem demais para existir qualquer Anã Azul observada; ocorrerão daqui a ~1–5 trilhões de anos.' }
    ],
    keyFacts: [
      'Não confundir com Gigantes Azuis da Sequência Principal (Classe O/B), que são estrelas massivas e jovens.',
      'Mesmo na fase de Anã Azul, sua luminosidade absoluta permanece modesta (menor que a do Sol atual).',
      'Ao esgotar o último Hidrogênio, não há massa para atingir 100 milhões de K e fundir Hélio — vai direto para Anã Branca de Hélio.'
    ]
  },

  subgiant_red_giant: {
    id: 'subgiant_red_giant',
    orderIndex: 5,
    title: 'Gigante Vermelha (Ramo RGB)',
    shortTitle: 'Gigante Vermelha',
    subtitle: 'Núcleo inerte de Hélio em contração e envelope expandido em centenas de vezes',
    categoryLabel: 'Pós-Sequência Principal',
    massApplicability: 'Massa intermediária (0,5 – 8 M☉)',
    summary:
      'Quando o Hidrogênio no centro acaba, o núcleo de Hélio não tem calor suficiente para fundir e começa a colapsar. Esse colapso aquece uma casca de Hidrogênio ao redor do núcleo, multiplicando a energia gerada e inflando a atmosfera externa a proporções gigantescas.',
    detailedPhysics: [
      'Durante a fase de Subgigante, o núcleo de Hélio comprime-se até se tornar matéria degenerada (regida pela mecânica quântica, não mais pela temperatura). Ao mesmo tempo, uma fina casca de Hidrogênio logo acima do núcleo queima em ritmo frenético.',
      'Pelo chamado "Princípio do Espelho", quando o núcleo contrai, o envelope externo se expande dramaticamente. O Sol crescerá mais de 150 a 200 vezes em raio, provavelmente engolindo Mercúrio, Vênus e possivelmente a Terra.',
      'Como a energia agora é irradiada por uma área superficial dezenas de milhares de vezes maior, a temperatura da superfície cai de ~5.800 K para ~3.000–3.500 K, conferindo à estrela um brilho alaranjado/carmesim profundo apesar de sua luminosidade mil vezes maior.'
    ],
    nuclearEquations: [
      {
        name: 'Fusão de Hidrogênio em Casca (Shell Burning)',
        equation: '4 ¹H (em casca externa) → ⁴He + energia  (acima de núcleo inerte de He)',
        energyNote: 'A taxa de queima na casca aumenta conforme o núcleo central fica mais denso e compacto.'
      }
    ],
    hydrostaticBalance:
      'Desacoplamento núcleo-envelope: o núcleo degenerado contrai sob gravidade crescente enquanto a alta luminosidade da casca empurra o envelope convectivo externo em expansão.',
    realExamples: [
      { name: 'Aldebaran (α Tauri)', detail: 'Gigante laranja K5III com ~44 raios solares e massa próxima a 1,16 M☉' },
      { name: 'Arcturus (α Boötis)', detail: 'Gigante vermelha clássica a 36,7 anos-luz com ~25 vezes o raio do Sol' }
    ],
    keyFacts: [
      'A densidade média das camadas externas de uma Gigante Vermelha é menor que a de um laboratório de alto vácuo na Terra.',
      'Ao final do Ramo das Gigantes Vermelhas (em estrelas ≤ 2 M☉), o núcleo degenerado atinge 100 milhões de K e sofre o "Flash do Hélio" — liberando em minutos tanta energia quanto toda a galáxia, porém absorvida internamente sem explodir a estrela.',
      'Ventos estelares intensos começam a remover parte da massa superficial para o espaço.'
    ]
  },

  helium_burning_agb: {
    id: 'helium_burning_agb',
    orderIndex: 6,
    title: 'Fusão de Hélio & Ramo Assintótico (AGB)',
    shortTitle: 'Fusão de Hélio / AGB',
    subtitle: 'Queima de Hélio em Carbono/Oxigênio e pulsações térmicas finais',
    categoryLabel: 'Estágio Tardio Solar',
    massApplicability: 'Massa intermediária (0,5 – 8 M☉)',
    summary:
      'A 100 milhões de Kelvin, o Hélio começa a fundir em Carbono e Oxigênio pelo processo Triplo-Alfa. Depois que o Hélio central também se esgota, a estrela entra no Ramo Assintótico das Gigantes (AGB), alternando queimas explosivas em duas cascas concêntricas.',
    detailedPhysics: [
      'No Ramo Horizontal (ou Red Clump), a estrela estabiliza temporariamente encolhendo um pouco em relação ao pico da Gigante Vermelha enquanto funde Hélio no núcleo e Hidrogênio numa casca externa.',
      'Quando o núcleo passa a ser uma mistura inerte de Carbono (¹²C) e Oxigênio (¹⁶O), formam-se duas cascas ativas: uma interna de Hélio e outra externa de Hidrogênio. Essa configuração é instável e produz Pulsações Térmicas periódicas a cada 10.000–100.000 anos.',
      'Durante as pulsações do AGB, correntes de convecção trazem Carbono e elementos do processo-s (como estrôncio e bário) até a superfície, enquanto superventos sopram poeira rica em carbono para a galáxia.'
    ],
    nuclearEquations: [
      {
        name: 'Processo Triplo-Alfa',
        equation: '3 ⁴He → ¹²C + γ  (+7,27 MeV)',
        energyNote: 'Exige ~10⁸ K para vencer a barreira eletrostática; catalisado pela ressonância do Estado de Hoyle.'
      },
      {
        name: 'Captura Alfa em Carbono',
        equation: '¹²C + ⁴He → ¹⁶O + γ  (+7,16 MeV)',
        energyNote: 'Define a proporção final de Carbono e Oxigênio que formará a futura Anã Branca.'
      }
    ],
    hydrostaticBalance:
      'Instabilidade pulsacional: o núcleo de C/O permanece sustentado por elétrons degenerados, enquanto as duas cascas alternam picos de pressão de radiação que lançam o envelope para fora.',
    realExamples: [
      { name: 'Mira (o Ceti)', detail: 'Estrela AGB pulsante cujo brilho varia centenas de vezes em ciclos de 332 dias' },
      { name: 'CW Leonis', detail: 'Estrela de carbono na fase AGB cercada por espessa nuvem de poeira ejetada' }
    ],
    keyFacts: [
      'Grande parte do Carbono presente nos seres vivos da Terra foi forjada em estrelas AGB e soprada para o meio interestelar.',
      'Estrelas abaixo de 8 M☉ não têm gravidade suficiente para esquentar o núcleo até 600 milhões de K e fundir Carbono.',
      'Ao final da fase AGB, quase todo o envelope externo se desprende do núcleo central.'
    ]
  },

  planetary_nebula: {
    id: 'planetary_nebula',
    orderIndex: 7,
    title: 'Nebulosa Planetária',
    shortTitle: 'Nebulosa Planetária',
    subtitle: 'Ejeção das camadas externas iluminadas pela radiação ultravioleta do núcleo exposto',
    categoryLabel: 'Transição Final Solar',
    massApplicability: 'Massa intermediária (0,5 – 8 M☉)',
    summary:
      'Os últimos superventos da fase AGB desnudam completamente o núcleo escaldante de Carbono-Oxigênio. Com temperaturas acima de 30.000–100.000 K, o núcleo emite fótons ultravioleta que ionizam o gás ejetado ao redor, criando cascas fluorescentes espetaculares.',
    detailedPhysics: [
      'Apesar do nome histórico dado por William Herschel no século XVIII (por parecerem discos de planetas gigantes em telescópios antigos), nebulosas planetárias não têm relação com planetas.',
      'Um vento rápido e rarefeito vindo do núcleo exposto (~1.000–3.000 km/s) alcança e comprime o vento lento e denso ejetado antes (~15 km/s), esculpindo anéis, ampulhetas bipolares ou estruturas filamentares complexas.',
      'As cores características vêm da recombinação atômica: Hidrogênio-alfa e Nitrogênio brilham em vermelho/magenta, enquanto o Oxigênio duplamente ionizado ([O III]) emite um ciano-esverdeado intenso. A nebulosa se dispersa completamente no espaço em apenas 20.000 a 50.000 anos.'
    ],
    nuclearEquations: [
      {
        name: 'Fotoionização e Fluorescência Nebular',
        equation: 'hν (UV > 13,6 eV) + H → H⁺ + e⁻ ;  O²⁺* → O²⁺ + γ (500,7 nm)',
        energyNote: 'Fusão nuclear cessa no núcleo; o brilho visível da nuvem é alimentado por fótons UV da estrela central em contração.'
      }
    ],
    hydrostaticBalance:
      'Separação definitiva: o envelope está em expansão livre acima da velocidade de escape; o núcleo remanescente contrai até atingir seu raio degenerado final.',
    realExamples: [
      { name: 'Nebulosa do Anel (M57)', detail: 'Concha ionizada clássica na constelação de Lira com anã branca central a ~120.000 K' },
      { name: 'Nebulosa da Hélice (NGC 7293)', detail: 'Uma das nebulosas planetárias mais próximas da Terra (~650 anos-luz)' },
      { name: 'Nebulosa Olho de Gato (NGC 6543)', detail: 'Múltiplos anéis concêntricos revelando pulsações periódicas da estrela AGB progenitora' }
    ],
    keyFacts: [
      'É uma fase efêmera em termos cósmicos: dura poucas dezenas de milhares de anos.',
      'Devolve ao meio interestelar matéria enriquecida em Hélio, Carbono, Nitrogênio e Oxigênio para futuras gerações de estrelas e planetas.',
      'O objeto restante exatamente no centro já é uma jovem Anã Branca.'
    ]
  },

  white_dwarf: {
    id: 'white_dwarf',
    orderIndex: 8,
    title: 'Anã Branca',
    shortTitle: 'Anã Branca',
    subtitle: 'Remanescente denso sustentado por pressão de degenerescência eletrônica',
    categoryLabel: 'Remanescente Compacto',
    massApplicability: 'Baixa e intermediária massa (≤ 8 M☉ iniciais)',
    summary:
      'Sem fusão nuclear, o núcleo exposto de Carbono-Oxigênio (ou Hélio, em estrelas de baixíssima massa) é comprimido até o tamanho da Terra. O colapso só para graças ao Princípio da Exclusão de Pauli, que impede os elétrons de ocuparem o mesmo estado quântico.',
    detailedPhysics: [
      'A densidade é assombrosa: cerca de 1 tonelada por centímetro cúbico (~10⁶ g/cm³). Uma colher de chá de matéria de anã branca pesaria tanto quanto um automóvel ou elefante.',
      'Como a pressão de degenerescência independe da temperatura, a Anã Branca não contrai ao perder calor — apenas irradia seu estoque térmico residual ao longo de dezenas de bilhões de anos, mudando de branco-azulada (100.000 K) para amarela e vermelha.',
      'Existe um limite físico absoluto descoberto por Subrahmanyan Chandrasekhar: nenhuma Anã Branca pode exceder 1,44 M☉. Se acumular massa acima disso (de uma companheira binária, por exemplo), ela explode como Supernova Tipo Ia.'
    ],
    nuclearEquations: [
      {
        name: 'Limite de Chandrasekhar (Degenerescência Relativística)',
        equation: 'M_Ch ≈ 1,44 M☉   |   P_e ∝ ρ^(5/3) → ρ^(4/3)',
        energyNote: 'Zero reações nucleares internas; toda luminosidade advém do resfriamento lento de íons cristalizando no núcleo.'
      }
    ],
    hydrostaticBalance:
      'Equilíbrio Quântico-Gravitacional: a gravidade extrema é equilibrada pela pressão de degenerescência dos elétrons (mecânica quântica), totalmente independente da geração de calor.',
    realExamples: [
      { name: 'Sirius B', detail: 'Anã branca de 1,02 M☉ compactada no diâmetro aproximado da Terra, a apenas 8,6 anos-luz' },
      { name: 'Procyon B', detail: 'Anã branca antiga de ~0,60 M☉ com atmosfera rica em Hélio e metais pesados' }
    ],
    keyFacts: [
      'Mais de 97% de todas as estrelas da Via Láctea (incluindo o Sol) terminarão suas vidas como Anãs Brancas.',
      'À medida que esfria abaixo de ~10 milhões K no núcleo, o Carbono e o Oxigênio cristalizam em uma rede sólida gigante semelhante a diamante cósmico.',
      'Quanto maior a massa de uma anã branca, MENOR é o seu raio!'
    ]
  },

  black_dwarf: {
    id: 'black_dwarf',
    orderIndex: 9,
    title: 'Anã Negra (Estágio Final Teórico)',
    shortTitle: 'Anã Negra',
    subtitle: 'Anã branca completamente resfriada em equilíbrio térmico com o universo',
    categoryLabel: 'Destino Termodinâmico',
    massApplicability: 'Baixa e intermediária massa (≤ 8 M☉ iniciais)',
    summary:
      'Depois de trilhões ou quatrilhões de anos irradiando lentamente seu calor residual para o espaço, uma Anã Branca atinge a temperatura do fundo cósmico de micro-ondas (~3 K) e deixa de emitir luz visível, tornando-se um cristal frio e escuro de Carbono-Oxigênio.',
    detailedPhysics: [
      'O tempo necessário para uma Anã Branca esfriar até não emitir mais luz visível ou infravermelha é estimado entre 10¹⁴ e 10¹⁵ anos — milhares de vezes mais longo que a idade atual do Universo (13,8 × 10⁹ anos).',
      'Por essa razão, ainda não existe nenhuma Anã Negra no cosmos atual; mesmo as anãs brancas mais antigas conhecidas ainda possuem temperaturas superficiais de ~3.000–4.000 K.',
      'No interior frio, os núcleos atômicos estão congelados em uma matriz cristalina sólida permeada por um mar de elétrons degenerados imóveis.'
    ],
    nuclearEquations: [
      {
        name: 'Resfriamento Radiativo de Mestel',
        equation: 'L(t) ∝ t^(-7/5)   →   T_eff → T_CMB (~2,7 K)',
        energyNote: 'Em escalas de 10¹⁵⁰⁰ anos (teoria especulativa), fusão picnonuclear por tunelamento quântico poderia converter carbono em ferro lentamente.'
      }
    ],
    hydrostaticBalance:
      'Equilíbrio estático eterno: gravidade perfeitamente neutralizada pela degenerescência eletrônica em estado fundamental de energia mínima.',
    realExamples: [
      { name: 'WD J2147-4035 (Precursora mais fria)', detail: 'Uma das anãs brancas mais antigas observadas (~10,7 bilhões de anos), ainda a ~3.050 K — longe de ser negra' }
    ],
    keyFacts: [
      'Totalmente invisível em telescópios ópticos; no futuro distante do universo, só seria detectável por microlente gravitacional.',
      'Não tem relação alguma com Buracos Negros ou Anãs Marrons (estas últimas nunca iniciaram fusão de ¹H).',
      'Representa o estado final silencioso das estrelas de massa baixa e solar.'
    ]
  },

  supergiant: {
    id: 'supergiant',
    orderIndex: 10,
    title: 'Supergigante (Fusão em Camadas / Estrutura em Cebola)',
    shortTitle: 'Supergigante',
    subtitle: 'Fusão sucessiva de elementos até o núcleo letal de Ferro-56',
    categoryLabel: 'Evolução de Alta Massa',
    massApplicability: 'Alta massa (> 8 M☉)',
    summary:
      'Estrelas com mais de 8 massas solares possuem gravidade colossal no núcleo, permitindo que vençam a repulsão de núcleos cada vez mais pesados. Após o Hélio, fundem Carbono, Neônio, Oxigênio e Silício em cascas concêntricas como uma cebola — até formar um núcleo de Ferro.',
    detailedPhysics: [
      'A cada nova etapa de fusão, o combustível gera menos energia por reação e exige temperaturas exponencialmente maiores — levando a uma aceleração vertiginosa: o Hidrogênio dura milhões de anos; o Hélio, centenas de milhares; o Carbono, séculos; o Oxigênio, meses; e o Silício queima por apenas alguns DIAS!',
      'Durante essa transição, a estrela alterna ou evolui entre Supergigante Azul e Supergigante Vermelha (como Betelgeuse), podendo atingir raios de 500 a 1.500 vezes o do Sol — se colocada no Sistema Solar, engoliria até a órbita de Júpiter.',
      'Ao atingir o Silício fundindo em Ferro-56 e Níquel-56, o desastre está selado: o núcleo de Ferro tem a maior energia de ligação nuclear por núcleon. Fundir Ferro CONSOME energia em vez de gerar, desligando instantaneamente o suporte térmico central.'
    ],
    nuclearEquations: [
      {
        name: 'Cadeia Avançada até o Ferro',
        equation: '¹²C → ²⁰Ne → ¹⁶O → ²⁸Si → ⁵⁶Ni → ⁵⁶Fe',
        energyNote: 'Queima de Silício ocorre a ~3,5 × 10⁹ K e produz um núcleo de Ferro do tamanho da Terra em cerca de 1 a 5 dias.'
      }
    ],
    hydrostaticBalance:
      'Equilíbrio precário em contagem regressiva: sustentado por fusão frenética e perda extrema de energia por neutrinos, prestes a romper o limite de Chandrasekhar (~1,44 M☉) do núcleo de Ferro.',
    realExamples: [
      { name: 'Betelgeuse (α Orionis)', detail: 'Supergigante vermelha de ~15–19 M☉ com raio superior a 750 R☉ a ~548 anos-luz' },
      { name: 'Rigel (β Orionis)', detail: 'Supergigante azul de ~21 M☉ e 120.000 vezes mais luminosa que o Sol' }
    ],
    keyFacts: [
      'A grande maioria da energia gerada nas fases finais de Carbono a Silício escapa na forma de neutrinos fantasmagóricos antes mesmo da luz reagir.',
      'A estrutura interna lembra uma cebola química: H na casca externa, seguido por He, C, Ne, O, Si e Fe no centro.',
      'Todos os elementos essenciais da química planetária (oxigênio que respiramos, cálcio dos ossos, ferro do sangue) foram sintetizados aqui.'
    ]
  },

  supernova: {
    id: 'supernova',
    orderIndex: 11,
    title: 'Supernova de Colapso de Núcleo (Tipo II / Ib / Ic)',
    shortTitle: 'Supernova',
    subtitle: 'Implosão do núcleo em milissegundos e explosão que supera uma galáxia inteira',
    categoryLabel: 'Cataclismo Cósmico',
    massApplicability: 'Alta massa (> 8 M☉)',
    summary:
      'Quando o núcleo inerte de Ferro ultrapassa ~1,44 M☉, os elétrons não resistem à gravidade e são forçados a se fundir com prótons, formando nêutrons. O núcleo colapsa a 25% da velocidade da luz, ricocheteia e lança uma onda de choque impulsionada por neutrinos que destrói a estrela.',
    detailedPhysics: [
      'Em menos de 0,25 segundo, um núcleo de ferro do tamanho da Terra desaba para uma esfera de apenas 20 km de diâmetro. A captura eletrônica (p + e⁻ → n + νₑ) libera uma avalanche inimaginável de neutrinos — carregando 99% de toda a energia da explosão (~10⁴⁶ Joules).',
      'Quando o núcleo atinge a densidade nuclear e endurece subitamente, as camadas internas ricocheteiam e, reaquecidas pelo banho intenso de neutrinos, lançam uma onda de choque a mais de 10.000 km/s através do envelope da supergigante.',
      'A explosão brilha tanto quanto bilhões de estrelas combinadas por semanas e cria, por captura rápida de nêutrons (processo-r), elementos mais pesados que o Ferro — como Ouro, Platina, Prata, Iodo e Urânio — espalhando-os pela galáxia.'
    ],
    nuclearEquations: [
      {
        name: 'Neutronização por Captura Eletrônica',
        equation: 'p⁺ + e⁻ → n⁰ + νₑ   |   E_total ≈ 10⁴⁶ Joules',
        energyNote: '99% da energia escapa como neutrinos; 1% acelera a onda de choque (energia cinética) e 0,01% gera a luz visível brilhante.'
      }
    ],
    hydrostaticBalance:
      'Colapso gravitacional catastrófico no centro seguido por ejeção hidrodinâmica explosiva de todo o envelope estelar externo.',
    realExamples: [
      { name: 'SN 1987A', detail: 'Supernova observada em 1987 na Grande Nuvem de Magalhães; detectamos seus neutrinos 3 horas antes da luz' },
      { name: 'Nebulosa do Caranguejo (M1 / SN 1054)', detail: 'Remanescente expansivo de supernova registrada por astrônomos chineses no ano 1054 d.C.' }
    ],
    keyFacts: [
      'Se Betelgeuse explodisse hoje, seria visível à luz do dia na Terra por várias semanas, sem causar dano biológico (está longe o bastante).',
      'Os átomos de ouro em joias ou circuitos eletrônicos nasceram em explosões de supernovas e colisões de estrelas de nêutrons.',
      'A onda de choque comprime nuvens vizinhas, desencadeando o nascimento da próxima geração de estrelas.'
    ]
  },

  neutron_star: {
    id: 'neutron_star',
    orderIndex: 12,
    title: 'Estrela de Nêutrons / Pulsar',
    shortTitle: 'Estrela de Nêutrons',
    subtitle: 'Esfera de 20 km de nêutrons degenerados girando dezenas de vezes por segundo',
    categoryLabel: 'Remanescente Extremo',
    massApplicability: 'Alta massa (8 – 20 M☉ iniciais)',
    summary:
      'Se o núcleo colapsado tiver entre ~1,4 e ~2,1–2,3 massas solares (abaixo do limite de Tolman-Oppenheimer-Volkoff), o colapso é freado pela degenerescência dos nêutrons e pela força nuclear forte. Surge um objeto com massa superior à do Sol espremida no tamanho de uma cidade.',
    detailedPhysics: [
      'A densidade supera a do núcleo atômico (~4 × 10¹⁴ g/cm³): um cubo de açúcar desse material pesaria cerca de 1 bilhão de toneladas na Terra. A gravidade superficial é centenas de bilhões de vezes maior que a terrestre.',
      'Pela conservação do momento angular, uma estrela que girava em semanas passa a girar de dezenas a centenas de vezes por segundo ao encolher para ~10–12 km de raio. Da mesma forma, o campo magnético é amplificado para trilhões de Gauss (ou até 10¹⁵ Gauss em Magnetares).',
      'Partículas aceleradas nos polos magnéticos emitem feixes contínuos de ondas de rádio e raios X. Quando o eixo magnético é inclinado em relação ao eixo de rotação, esses feixes varrem o espaço como um farol — fenômeno observado da Terra como um Pulsar.'
    ],
    nuclearEquations: [
      {
        name: 'Limite de Tolman-Oppenheimer-Volkoff (TOV)',
        equation: 'M_TOV ≈ 2,17 M☉   |   R ≈ 10 – 12 km',
        energyNote: 'Sustentada por degenerescência de nêutrons e repulsão da força nuclear forte a curtíssimas distâncias.'
      }
    ],
    hydrostaticBalance:
      'Equilíbrio relativístico extremo: gravidade à beira de dobrar o espaço-tempo é contida pela pressão quântica de nêutrons e força nuclear forte.',
    realExamples: [
      { name: 'Pulsar do Caranguejo (PSR B0531+21)', detail: 'Estrela de nêutrons jovem girando 30,2 vezes por segundo no centro da Nebulosa do Caranguejo' },
      { name: 'PSR J1748-2446ad', detail: 'O pulsar mais rápido conhecido, completando 716 rotações por segundo (~24% da velocidade da luz no equador)' }
    ],
    keyFacts: [
      'A superfície possui uma crosta sólida de ferro cristalino coberta por "montanhas" de apenas alguns milímetros de altura devido à gravidade brutal.',
      'No interior profundo, os nêutrons formam um superfluido sem viscosidade capaz de fluir sem atrito.',
      'Fusões entre duas estrelas de nêutrons geram ondas gravitacionais e "kilonovas" ricas em metais preciosos.'
    ]
  },

  black_hole: {
    id: 'black_hole',
    orderIndex: 13,
    title: 'Buraco Negro Estelar',
    shortTitle: 'Buraco Negro',
    subtitle: 'Colapso gravitacional completo além do Horizonte de Eventos',
    categoryLabel: 'Singularidade Gravitacional',
    massApplicability: 'Massa extrema (> 20 M☉ iniciais)',
    summary:
      'Quando o núcleo remanescente da supernova ultrapassa o limite de Tolman-Oppenheimer-Volkoff (~2,2–3 M☉), nenhuma força quântica conhecida consegue deter a gravidade. A matéria colapsa além de seu Raio de Schwarzschild, isolando uma região do espaço-tempo de onde nem a luz escapa.',
    detailedPhysics: [
      'O limite externo sem retorno é o Horizonte de Eventos, cujo raio depende apenas da massa: R_s = 2GM / c². Um buraco negro estelar típico de 10 M☉ concentra toda essa massa dentro de um horizonte de apenas ~30 km de raio.',
      'Para um observador distante, o tempo sofre dilatação gravitacional extrema perto do horizonte: um relógio caindo no buraco negro parece desacelerar e sua luz sofre desvio extremo para o vermelho até desaparecer.',
      'Se o buraco negro possuir gás ao redor (como de uma estrela companheira em sistema binário), a matéria forma um Disco de Acreção superaquecido a milhões de Kelvin que emite raios X intensos e jatos relativísticos antes de cruzar o horizonte.'
    ],
    nuclearEquations: [
      {
        name: 'Raio de Schwarzschild (Horizonte de Eventos)',
        equation: 'R_s = 2 G M / c² ≈ 2,95 km × (M / M☉)',
        energyNote: 'Na Relatividade Geral, a velocidade de escape no horizonte iguala exatamente a velocidade da luz c.'
      }
    ],
    hydrostaticBalance:
      'Vitória absoluta da gravidade: não há equilíbrio hidrostático. Toda a massa-energia colapsa inevitavelmente em direção à singularidade central.',
    realExamples: [
      { name: 'Cygnus X-1', detail: 'Primeiro buraco negro confirmado (~21 M☉) devorando vento estelar de uma supergigante azul companheira' },
      { name: 'GW150914 (LIGO)', detail: 'Fusão histórica de dois buracos negros estelares detectada diretamente por ondas gravitacionais em 2015' }
    ],
    keyFacts: [
      'A luz que passa próxima ao horizonte é curvada pela geometria do espaço-tempo, criando um brilhante "Anel de Fótons" em torno da sombra.',
      'Buracos negros são completamente descritos por apenas três propriedades externas: Massa, Carga elétrica e Spin (rotação).',
      'Em escalas de tempo inimagináveis (10⁶⁷ anos), evaporariam lentamente por Radiação Hawking.'
    ]
  }
};

export const ORDERED_ALL_PHASE_IDS: PhaseId[] = [
  'nebula',
  'protostar',
  'main_sequence',
  'blue_dwarf',
  'subgiant_red_giant',
  'helium_burning_agb',
  'planetary_nebula',
  'white_dwarf',
  'black_dwarf',
  'supergiant',
  'supernova',
  'neutron_star',
  'black_hole',
];

function formatDurationYears(years: number): string {
  if (years >= 1e12) return `${(years / 1e12).toFixed(1).replace('.', ',')} trilhões de anos`;
  if (years >= 1e9) return `${(years / 1e9).toFixed(1).replace('.', ',')} bilhões de anos`;
  if (years >= 1e6) return `${(years / 1e6).toFixed(1).replace('.', ',')} milhões de anos`;
  if (years >= 1e3) return `${(years / 1e3).toFixed(0)} mil anos`;
  return `${Math.max(1, Math.round(years))} anos`;
}

export function tempToColorHex(tempK: number): string {
  if (tempK >= 25000) return '#60A5FA'; // O-type blue
  if (tempK >= 10000) return '#93C5FD'; // B/A blue-white
  if (tempK >= 7200) return '#E0F2FE';  // F/A crisp white
  if (tempK >= 5500) return '#FDE68A';  // G solar warm white-yellow
  if (tempK >= 4200) return '#FBBF24';  // K orange-gold
  if (tempK >= 3200) return '#F97316';  // M/Giant orange-red
  return '#EF4444';                     // Deep red giant / cool
}

export function getSpectralClass(tempK: number, phaseId: PhaseId): string {
  if (phaseId === 'nebula') return 'Nuvem Molecular H₂';
  if (phaseId === 'protostar') return 'T Tauri / YSO';
  if (phaseId === 'planetary_nebula') return 'Nebulosa Ionizada';
  if (phaseId === 'white_dwarf') return 'Anã Branca DA/DB';
  if (phaseId === 'black_dwarf') return 'Degenerada Fria';
  if (phaseId === 'supernova') return 'Tipo II / Ib-Ic';
  if (phaseId === 'neutron_star') return 'Pulsar / NS';
  if (phaseId === 'black_hole') return 'Buraco Negro (Kerr)';

  const lumSuffix =
    phaseId === 'supergiant' ? 'Ia/Ib' : phaseId === 'subgiant_red_giant' || phaseId === 'helium_burning_agb' ? 'III' : 'V';

  if (tempK >= 30000) return `O ${lumSuffix}`;
  if (tempK >= 10000) return `B ${lumSuffix}`;
  if (tempK >= 7500) return `A ${lumSuffix}`;
  if (tempK >= 6000) return `F ${lumSuffix}`;
  if (tempK >= 5200) return `G ${lumSuffix}`;
  if (tempK >= 3700) return `K ${lumSuffix}`;
  return `M ${lumSuffix}`;
}

/**
 * Computes realistic mass-scaled physical telemetry and internal layer structure
 * for any phase and initial stellar mass (0.08 to 40 M_sun).
 */
export function computePhaseMetrics(phaseId: PhaseId, initialMass: number): PhaseMetrics {
  const m = Math.max(0.08, Math.min(40, initialMass));
  // Main sequence baseline formulas
  const msLifetimeYears = 1e10 * Math.pow(m, -2.5);
  const msLuminosity = m < 0.43 ? 0.23 * Math.pow(m, 2.3) : m < 2 ? Math.pow(m, 4) : 1.4 * Math.pow(m, 3.5);
  const msRadius = m < 1 ? Math.pow(m, 0.8) : Math.pow(m, 0.57);
  const msTempK = 5778 * Math.pow(msLuminosity / (msRadius * msRadius), 0.25);

  switch (phaseId) {
    case 'nebula': {
      return {
        surfaceTempK: 20,
        coreTempMK: 0.0001,
        luminositySolar: 0.01,
        radiusSolar: 1.5e7,
        massSolar: m * 1.3,
        durationLabel: formatDurationYears(Math.max(2e5, 2e6 / Math.sqrt(m))),
        ageElapsedLabel: '0 anos (Início)',
        spectralClass: 'Nuvem Molecular H₂',
        activeFuel: 'Nenhum (Colapso Gravitacional)',
        dominantPressure: 'Pressão Térmica Fraca / Turbulência',
        gravityVsPressure: {
          gravity: 82,
          thermalRadiation: 18,
          quantumDegeneracy: 0,
          stateLabel: 'Colapso Gravitacional (Jeans)',
        },
        hrCoords: { tempK: 1500, luminositySolar: 0.05 }, // Edge anchor for diagram reference
        visualColorHex: '#818CF8',
        coronaColorHex: '#38BDF8',
        layers: [
          {
            name: 'Núcleo Denso Pré-Estelar',
            radiusFraction: 0.35,
            color: '#F59E0B',
            temperatureLabel: '~40 K',
            composition: 'H₂ denso + poeira silicatada',
            description: 'Região central onde a densidade sobe rapidamente e o colapso acelera.',
          },
          {
            name: 'Envelope Molecular em Queda',
            radiusFraction: 0.72,
            color: '#6366F1',
            temperatureLabel: '~18 K',
            composition: '71% H₂, 27% He, 2% CO/poeira',
            description: 'Gás frio sendo puxado para o centro pela gravidade da massa de Jeans.',
          },
          {
            name: 'Halo Difuso da Nuvem',
            radiusFraction: 1.0,
            color: '#1E293B',
            temperatureLabel: '~10 K',
            composition: 'Gás molecular e filamentos escuros',
            description: 'Fronteira externa ligada à nuvem molecular gigante original.',
          },
        ],
      };
    }

    case 'protostar': {
      const protoT = Math.min(4800, 2900 + m * 120);
      const protoR = 2.5 + Math.pow(m, 0.6) * 2.2;
      const protoL = Math.max(1.5, msLuminosity * 4.5);
      const dur = Math.max(1e5, 5e7 * Math.pow(m, -2.1));
      return {
        surfaceTempK: Math.round(protoT),
        coreTempMK: Number((1.2 + Math.min(6, m * 0.4)).toFixed(1)),
        luminositySolar: Number(protoL.toPrecision(3)),
        radiusSolar: Number(protoR.toFixed(1)),
        massSolar: Number((m * 0.92).toFixed(2)),
        durationLabel: formatDurationYears(dur),
        ageElapsedLabel: formatDurationYears(dur * 0.5),
        spectralClass: getSpectralClass(protoT, 'protostar'),
        activeFuel: 'Contração Kelvin-Helmholtz + Deutério (²H)',
        dominantPressure: 'Pressão Térmica em Aquecimento',
        gravityVsPressure: {
          gravity: 64,
          thermalRadiation: 36,
          quantumDegeneracy: 0,
          stateLabel: 'Contração Lenta (Acreção)',
        },
        hrCoords: { tempK: protoT, luminositySolar: Math.min(5e4, Math.max(0.4, protoL)) },
        visualColorHex: '#F97316',
        coronaColorHex: '#FB923C',
        layers: [
          {
            name: 'Núcleo Hidrostático em Aquecimento',
            radiusFraction: 0.3,
            color: '#FDE047',
            temperatureLabel: `${(1.2 + Math.min(6, m * 0.4)).toFixed(1)} MK`,
            composition: 'Hidrogênio ionizado + Deutério',
            description: 'Centro opaco comprimido que converte energia gravitacional em calor térmico.',
          },
          {
            name: 'Envelope Convectivo Espesso',
            radiusFraction: 0.78,
            color: '#EA580C',
            temperatureLabel: '10⁵ – 4.000 K',
            composition: 'Plasma turbulento rico em Hidrogênio',
            description: 'Correntes convectivas transportam o calor até a superfície avermelhada.',
          },
          {
            name: 'Disco de Acreção & Jatos Polares',
            radiusFraction: 1.0,
            color: '#9A3412',
            temperatureLabel: '1.500 – 200 K',
            composition: 'Gás em rotação + grãos de poeira',
            description: 'Material caindo em espiral para o equador enquanto campos magnéticos lançam jatos.',
          },
        ],
      };
    }

    case 'main_sequence': {
      const clampedT = Math.round(Math.max(2800, Math.min(42000, msTempK)));
      const coreMK = Number((10 + 5.5 * Math.pow(m, 0.48)).toFixed(1));
      const color = tempToColorHex(clampedT);
      const isFullyConvective = m < 0.35;
      const hasConvectiveCore = m > 1.3;

      const layers: InternalLayer[] = isFullyConvective
        ? [
            {
              name: 'Núcleo de Fusão Próton-Próton',
              radiusFraction: 0.3,
              color: '#FEF08A',
              temperatureLabel: `${coreMK} MK`,
              composition: '¹H → ⁴He (lento)',
              description: 'Funde Hidrogênio de forma extremamente econômica graças à baixa pressão.',
            },
            {
              name: 'Zona Totalmente Convectiva',
              radiusFraction: 0.94,
              color: '#F97316',
              temperatureLabel: `${coreMK} MK → ${clampedT} K`,
              composition: 'Mistura contínua de ¹H e ⁴He',
              description: 'O gás sobe e desce do núcleo até a fotosfera, renovando o combustível do centro.',
            },
            {
              name: 'Fotosfera Fria M-Type',
              radiusFraction: 1.0,
              color: '#DC2626',
              temperatureLabel: `${clampedT} K`,
              composition: 'Hidrogênio neutro + moléculas TiO',
              description: 'Superfície alaranjada/avermelhada sujeita a erupções magnéticas intensas.',
            },
          ]
        : hasConvectiveCore
          ? [
              {
                name: 'Núcleo Convectivo (Ciclo CNO)',
                radiusFraction: 0.34,
                color: '#E0F2FE',
                temperatureLabel: `${coreMK} MK`,
                composition: '¹H → ⁴He catalisado por C, N, O',
                description: 'Geração de energia tão concentrada que força o núcleo a ferver em convecção.',
              },
              {
                name: 'Zona Radiativa Externa',
                radiusFraction: 0.95,
                color: '#38BDF8',
                temperatureLabel: '10 MK → 15.000 K',
                composition: 'Plasma transparente altamente ionizado',
                description: 'Fótons de alta energia viajam diretamente por difusão radiativa até perto da borda.',
              },
              {
                name: 'Fotosfera Azul-Branca',
                radiusFraction: 1.0,
                color: color,
                temperatureLabel: `${clampedT.toLocaleString(localeTag())} K`,
                composition: 'Hidrogênio e Hélio ionizados',
                description: 'Superfície extremamente luminosa com ventos estelares contínuos impulsionados por UV.',
              },
            ]
          : [
              {
                name: 'Núcleo de Fusão (Cadeia P-P)',
                radiusFraction: 0.25,
                color: '#FEF9C3',
                temperatureLabel: `${coreMK} MK`,
                composition: '¹H → ⁴He (~600 Mt/s no Sol)',
                description: 'Fornalha termonuclear onde prótons vencem a repulsão por tunelamento quântico.',
              },
              {
                name: 'Zona Radiativa',
                radiusFraction: 0.71,
                color: '#FBBF24',
                temperatureLabel: '7 MK → 2 MK',
                composition: 'Plasma denso de H e He',
                description: 'Fótons são absorvidos e reemitidos por ~100 mil anos até alcançar a camada acima.',
              },
              {
                name: 'Zona Convectiva & Fotosfera',
                radiusFraction: 1.0,
                color: color,
                temperatureLabel: `2 MK → ${clampedT.toLocaleString(localeTag())} K`,
                composition: 'Células de granulação solar',
                description: 'Bolsões quentes de plasma sobem à superfície e irradiam luz para o espaço.',
              },
            ];

      return {
        surfaceTempK: clampedT,
        coreTempMK: coreMK,
        luminositySolar: Number(msLuminosity.toPrecision(3)),
        radiusSolar: Number(msRadius.toFixed(2)),
        massSolar: Number(m.toFixed(2)),
        durationLabel: formatDurationYears(msLifetimeYears),
        ageElapsedLabel: formatDurationYears(msLifetimeYears * 0.5),
        spectralClass: getSpectralClass(clampedT, 'main_sequence'),
        activeFuel: m > 1.3 ? 'Hidrogênio via Ciclo CNO' : 'Hidrogênio via Cadeia Próton-Próton',
        dominantPressure: m > 10 ? 'Pressão Térmica + Pressão de Radiação' : 'Pressão Térmica de Gás Ideal',
        gravityVsPressure: {
          gravity: 50,
          thermalRadiation: 50,
          quantumDegeneracy: 0,
          stateLabel: 'Equilíbrio Hidrostático Estável',
        },
        hrCoords: { tempK: clampedT, luminositySolar: msLuminosity },
        visualColorHex: color,
        coronaColorHex: color,
        layers,
      };
    }

    case 'blue_dwarf': {
      const bdTemp = Math.round(4800 + m * 4200);
      const bdLum = Number((msLuminosity * 2.6).toPrecision(2));
      const bdRad = Number((msRadius * 0.85).toFixed(2));
      return {
        surfaceTempK: bdTemp,
        coreTempMK: 18,
        luminositySolar: bdLum,
        radiusSolar: bdRad,
        massSolar: Number((m * 0.98).toFixed(2)),
        durationLabel: formatDurationYears(msLifetimeYears * 0.15),
        ageElapsedLabel: formatDurationYears(msLifetimeYears * 1.05),
        spectralClass: getSpectralClass(bdTemp, 'blue_dwarf'),
        activeFuel: 'Últimos 10% de Hidrogênio Residual',
        dominantPressure: 'Pressão Térmica + Início de Degenerescência',
        gravityVsPressure: {
          gravity: 52,
          thermalRadiation: 38,
          quantumDegeneracy: 10,
          stateLabel: 'Contração Gradual Pré-Apagamento',
        },
        hrCoords: { tempK: bdTemp, luminositySolar: bdLum },
        visualColorHex: '#93C5FD',
        coronaColorHex: '#60A5FA',
        layers: [
          {
            name: 'Núcleo Rico em Hélio-4',
            radiusFraction: 0.4,
            color: '#BAE6FD',
            temperatureLabel: '18 MK',
            composition: '90% ⁴He + ¹H restante',
            description: 'Quase todo o hidrogênio da estrela foi convertido ao longo de trilhões de anos.',
          },
          {
            name: 'Camada Convectiva Rasa',
            radiusFraction: 0.9,
            color: '#60A5FA',
            temperatureLabel: '5 MK → 10.000 K',
            composition: 'Plasma transparente rico em He',
            description: 'Menor opacidade do Hélio deixa a radiação escapar com mais eficiência.',
          },
          {
            name: 'Fotosfera Aquecida',
            radiusFraction: 1.0,
            color: '#93C5FD',
            temperatureLabel: `${bdTemp.toLocaleString(localeTag())} K`,
            composition: 'Atmosfera compacta de H/He',
            description: 'Brilha com tom branco-azulado apesar do tamanho diminuto.',
          },
        ],
      };
    }

    case 'subgiant_red_giant': {
      const rgTemp = Math.round(3100 + Math.min(700, m * 80));
      const rgRad = Math.round(65 + Math.pow(m, 1.15) * 48);
      const rgLum = Math.round(850 + Math.pow(m, 2.5) * 320);
      const rgDur = msLifetimeYears * 0.12;
      return {
        surfaceTempK: rgTemp,
        coreTempMK: 85,
        luminositySolar: rgLum,
        radiusSolar: rgRad,
        massSolar: Number((m * 0.93).toFixed(2)),
        durationLabel: formatDurationYears(rgDur),
        ageElapsedLabel: formatDurationYears(msLifetimeYears + rgDur * 0.6),
        spectralClass: getSpectralClass(rgTemp, 'subgiant_red_giant'),
        activeFuel: 'Hidrogênio em Casca ao redor de Núcleo de Hélio',
        dominantPressure: 'Núcleo Degenerado + Casca em Alta Pressão Térmica',
        gravityVsPressure: {
          gravity: 38,
          thermalRadiation: 48,
          quantumDegeneracy: 14,
          stateLabel: 'Expansão do Envelope Externo',
        },
        hrCoords: { tempK: rgTemp, luminositySolar: rgLum },
        visualColorHex: '#EA580C',
        coronaColorHex: '#DC2626',
        layers: [
          {
            name: 'Núcleo Inerte de Hélio Degenerado',
            radiusFraction: 0.14,
            color: '#FDE047',
            temperatureLabel: '85 MK',
            composition: 'Hélio-4 comprimido (sem fusão)',
            description: 'Compacto como a Terra, mas com ~0,4 M☉; esquenta até atingir 100 MK.',
          },
          {
            name: 'Casca de Fusão de Hidrogênio',
            radiusFraction: 0.22,
            color: '#FB923C',
            temperatureLabel: '40 – 60 MK',
            composition: '¹H → ⁴He em ritmo acelerado',
            description: 'Gera mais energia do que toda a antiga Sequência Principal, inflando a estrela.',
          },
          {
            name: 'Envelope Convectivo Gigante',
            radiusFraction: 1.0,
            color: '#DC2626',
            temperatureLabel: `${rgTemp.toLocaleString(localeTag())} K na borda`,
            composition: 'Gás extremamente rarefeito',
            description: 'Atmosfera expandida em dezenas ou centenas de raios solares e resfriada para o vermelho.',
          },
        ],
      };
    }

    case 'helium_burning_agb': {
      const agbTemp = Math.round(2950 + Math.min(500, m * 55));
      const agbRad = Math.round(140 + Math.pow(m, 1.2) * 75);
      const agbLum = Math.round(2800 + Math.pow(m, 2.6) * 650);
      const agbDur = msLifetimeYears * 0.03;
      return {
        surfaceTempK: agbTemp,
        coreTempMK: 160,
        luminositySolar: agbLum,
        radiusSolar: agbRad,
        massSolar: Number((m * 0.72).toFixed(2)),
        durationLabel: formatDurationYears(agbDur),
        ageElapsedLabel: formatDurationYears(msLifetimeYears * 1.13),
        spectralClass: getSpectralClass(agbTemp, 'helium_burning_agb'),
        activeFuel: 'Hélio (Triplo-Alfa → C/O) + Casca de Hidrogênio',
        dominantPressure: 'Pulsações Térmicas em Duas Cascas',
        gravityVsPressure: {
          gravity: 32,
          thermalRadiation: 54,
          quantumDegeneracy: 14,
          stateLabel: 'Pulsações e Perda Intensa de Massa',
        },
        hrCoords: { tempK: agbTemp, luminositySolar: agbLum },
        visualColorHex: '#DC2626',
        coronaColorHex: '#F97316',
        layers: [
          {
            name: 'Núcleo de Carbono e Oxigênio',
            radiusFraction: 0.12,
            color: '#E2E8F0',
            temperatureLabel: '160 MK',
            composition: '¹²C e ¹⁶O degenerados',
            description: 'Cinzas finais da fusão de Hélio; não esquentará o suficiente para fundir Carbono.',
          },
          {
            name: 'Casca de Fusão de Hélio',
            radiusFraction: 0.19,
            color: '#FDE047',
            temperatureLabel: '120 MK',
            composition: '3 ⁴He → ¹²C (pulsações térmicas)',
            description: 'Acende em flashes periódicos que sacodem todo o envelope da estrela.',
          },
          {
            name: 'Casca de Hidrogênio & Envelope AGB',
            radiusFraction: 1.0,
            color: '#B91C1C',
            temperatureLabel: `${agbTemp.toLocaleString(localeTag())} K na borda`,
            composition: 'H, He e poeira de carbono',
            description: 'Superventos sopram as camadas externas para formar uma futura nebulosa planetária.',
          },
        ],
      };
    }

    case 'planetary_nebula': {
      const pnTemp = Math.round(75000 + m * 7000);
      const pnLum = Math.round(3500 + m * 600);
      return {
        surfaceTempK: pnTemp,
        coreTempMK: 110,
        luminositySolar: pnLum,
        radiusSolar: 0.12, // Central star radius; nebula itself is ~1e6 R_sun
        massSolar: Number((Math.min(1.38, 0.48 + m * 0.1)).toFixed(2)),
        durationLabel: '30 mil anos',
        ageElapsedLabel: formatDurationYears(msLifetimeYears * 1.15),
        spectralClass: 'Estrela Central UV + Nebulosa',
        activeFuel: 'Nenhum (Resfriamento + Fotoionização UV)',
        dominantPressure: 'Vento Rápido & Pressão de Radiação UV',
        gravityVsPressure: {
          gravity: 25,
          thermalRadiation: 50,
          quantumDegeneracy: 25,
          stateLabel: 'Ejeção do Envelope / Exposição do Núcleo',
        },
        hrCoords: { tempK: Math.min(95000, pnTemp), luminositySolar: pnLum },
        visualColorHex: '#22D3EE',
        coronaColorHex: '#F43F5E',
        layers: [
          {
            name: 'Núcleo Central Exposto (Pré-Anã Branca)',
            radiusFraction: 0.14,
            color: '#E0F2FE',
            temperatureLabel: `${pnTemp.toLocaleString(localeTag())} K`,
            composition: '¹²C e ¹⁶O + fina película de He',
            description: 'Emite fótons ultravioleta extremos que ionizam o gás ao redor.',
          },
          {
            name: 'Concha Interna Ionizada [O III]',
            radiusFraction: 0.58,
            color: '#06B6D4',
            temperatureLabel: '~10.000 K (gás ionizado)',
            composition: 'Oxigênio duplamente ionizado',
            description: 'Região interna varrida pelo vento rápido, brilhando em azul-esverdeado.',
          },
          {
            name: 'Halo Externo H-Alfa & Nitrogênio',
            radiusFraction: 1.0,
            color: '#F43F5E',
            temperatureLabel: '~8.000 K',
            composition: 'H, N⁺ e poeira em expansão',
            description: 'Antigo envelope da AGB expandindo a ~20 km/s rumo ao meio interestelar.',
          },
        ],
      };
    }

    case 'white_dwarf': {
      const wdMass = m < 0.5 ? Number((m * 0.85).toFixed(2)) : Number(Math.min(1.38, 0.48 + m * 0.1).toFixed(2));
      const wdTemp = 28000;
      const wdRad = Number((0.013 * Math.pow(wdMass, -0.33)).toFixed(3));
      const wdLum = Number((0.02 * Math.pow(wdMass, 0.5)).toFixed(3));
      const isHeliumWD = m < 0.5;
      return {
        surfaceTempK: wdTemp,
        coreTempMK: 25,
        luminositySolar: wdLum,
        radiusSolar: wdRad,
        massSolar: wdMass,
        durationLabel: '~10 a 50 bilhões de anos (resfriando)',
        ageElapsedLabel: formatDurationYears(msLifetimeYears * 1.2),
        spectralClass: isHeliumWD ? 'Anã Branca de He' : 'Anã Branca C/O (DA)',
        activeFuel: 'Nenhum (Energia Térmica Residual)',
        dominantPressure: 'Pressão de Degenerescência Eletrônica',
        gravityVsPressure: {
          gravity: 50,
          thermalRadiation: 2,
          quantumDegeneracy: 48,
          stateLabel: 'Equilíbrio Quântico (Pauli)',
        },
        hrCoords: { tempK: wdTemp, luminositySolar: wdLum },
        visualColorHex: '#E0F2FE',
        coronaColorHex: '#7DD3FC',
        layers: [
          {
            name: isHeliumWD ? 'Núcleo Degenerado de Hélio' : 'Núcleo Cristalino de C / O',
            radiusFraction: 0.82,
            color: '#BAE6FD',
            temperatureLabel: '25 MK → resfriando',
            composition: isHeliumWD ? 'Hélio-4 degenerado' : 'Carbono-12 e Oxigênio-16',
            description: 'Densidade de ~10⁶ g/cm³ sustentada por elétrons degenerados.',
          },
          {
            name: 'Crosta Não-Degenerada',
            radiusFraction: 0.94,
            color: '#E0F2FE',
            temperatureLabel: '1 MK → 30.000 K',
            composition: 'Plasma fino de Hélio',
            description: 'Camada isolante de ~50 km que retarda a perda de calor do núcleo.',
          },
          {
            name: 'Atmosfera Fina de Hidrogênio',
            radiusFraction: 1.0,
            color: '#FFFFFF',
            temperatureLabel: '28.000 K',
            composition: 'Película de metros de Hidrogênio',
            description: 'Pela gravidade 300.000× maior que a da Terra, elementos pesados afundam rapidamente.',
          },
        ],
      };
    }

    case 'black_dwarf': {
      const wdMass = m < 0.5 ? Number((m * 0.85).toFixed(2)) : Number(Math.min(1.38, 0.48 + m * 0.1).toFixed(2));
      const wdRad = Number((0.013 * Math.pow(wdMass, -0.33)).toFixed(3));
      return {
        surfaceTempK: 3,
        coreTempMK: 0.000003,
        luminositySolar: 0.000001,
        radiusSolar: wdRad,
        massSolar: wdMass,
        durationLabel: '> 10¹⁵ anos (Estado Final)',
        ageElapsedLabel: '~1 quatrilhão de anos',
        spectralClass: 'Cristal Degenerado Frio',
        activeFuel: 'Nenhum (Equilíbrio Térmico Cósmico)',
        dominantPressure: 'Degenerescência Eletrônica Pura',
        gravityVsPressure: {
          gravity: 50,
          thermalRadiation: 0,
          quantumDegeneracy: 50,
          stateLabel: 'Estado Estático Permanente',
        },
        hrCoords: { tempK: 2600, luminositySolar: 0.00015 },
        visualColorHex: '#334155',
        coronaColorHex: '#1E293B',
        layers: [
          {
            name: 'Rede Cristalina Sólida de C/O',
            radiusFraction: 0.92,
            color: '#1E293B',
            temperatureLabel: '~3 K',
            composition: 'Cristal denso de Carbono-Oxigênio',
            description: 'Todo calor residual foi irradiado; elétrons degenerados mantêm a estrutura intacta.',
          },
          {
            name: 'Superfície Escura Fria',
            radiusFraction: 1.0,
            color: '#0F172A',
            temperatureLabel: '~2,7 K',
            composition: 'Gás superficial congelado',
            description: 'Invisível no espectro óptico; detectável apenas pela sua gravidade.',
          },
        ],
      };
    }

    case 'supergiant': {
      const sgTemp = m > 25 ? 4200 : 3500;
      const sgRad = Math.round(520 + m * 28);
      const sgLum = Math.round(msLuminosity * 2.2);
      const sgDur = msLifetimeYears * 0.08;
      return {
        surfaceTempK: sgTemp,
        coreTempMK: 3500, // 3.5 GK in Silicon burning!
        luminositySolar: sgLum,
        radiusSolar: sgRad,
        massSolar: Number((m * 0.78).toFixed(2)),
        durationLabel: formatDurationYears(sgDur),
        ageElapsedLabel: formatDurationYears(msLifetimeYears * 1.06),
        spectralClass: getSpectralClass(sgTemp, 'supergiant'),
        activeFuel: 'Estrutura em Cebola (H → He → C → Ne → O → Si → Fe)',
        dominantPressure: 'Pressão de Radiação Extrema',
        gravityVsPressure: {
          gravity: 51,
          thermalRadiation: 47,
          quantumDegeneracy: 2,
          stateLabel: 'Fusão Acelerada até Núcleo de Ferro',
        },
        hrCoords: { tempK: sgTemp, luminositySolar: Math.min(9e5, sgLum) },
        visualColorHex: m > 25 ? '#FB923C' : '#EF4444',
        coronaColorHex: '#F97316',
        layers: [
          {
            name: 'Núcleo Inerte de Ferro (⁵⁶Fe)',
            radiusFraction: 0.11,
            color: '#94A3B8',
            temperatureLabel: '3,5 – 5,0 GK',
            composition: 'Ferro-56 e Níquel (sem ganho energético)',
            description: 'Acumula massa até atingir ~1,44 M☉; não gera energia ao fundir.',
          },
          {
            name: 'Cascas Internas (Si → O → Ne → C)',
            radiusFraction: 0.34,
            color: '#FDE047',
            temperatureLabel: '3 GK → 600 MK',
            composition: 'Silício, Oxigênio, Neônio, Carbono',
            description: 'Fusão cada vez mais rápida: Silício queima por apenas poucos dias.',
          },
          {
            name: 'Casca de Hélio & Hidrogênio',
            radiusFraction: 0.54,
            color: '#FB923C',
            temperatureLabel: '180 MK → 40 MK',
            composition: 'Hélio-4 e Hidrogênio em fusão',
            description: 'Sustentam a luminosidade colossal de centenas de milhares de sóis.',
          },
          {
            name: 'Envelope Supergigante Convectivo',
            radiusFraction: 1.0,
            color: '#DC2626',
            temperatureLabel: `${sgTemp.toLocaleString(localeTag())} K`,
            composition: 'Hidrogênio estendido a ~1.000 R☉',
            description: 'Células convectivas gigantescas deformam a estrela com perda intensa de massa.',
          },
        ],
      };
    }

    case 'supernova': {
      return {
        surfaceTempK: 150000,
        coreTempMK: 50000, // 50 GK shockwave
        luminositySolar: 1.5e9,
        radiusSolar: 4500,
        massSolar: Number((m * 0.72).toFixed(2)),
        durationLabel: 'Colapso em 0,25 s · Brilho por ~3 meses',
        ageElapsedLabel: formatDurationYears(msLifetimeYears * 1.09),
        spectralClass: 'Supernova Tipo II / Ib',
        activeFuel: 'Captura Rápida de Nêutrons (Processo-r)',
        dominantPressure: 'Onda de Choque Impulsionada por Neutrinos',
        gravityVsPressure: {
          gravity: 22,
          thermalRadiation: 78,
          quantumDegeneracy: 0,
          stateLabel: 'Explosão Cataclísmica do Envelope',
        },
        hrCoords: { tempK: 42000, luminositySolar: 1.2e6 },
        visualColorHex: '#38BDF8',
        coronaColorHex: '#F59E0B',
        layers: [
          {
            name: 'Proto-Remanescente Compacto',
            radiusFraction: 0.12,
            color: '#FFFFFF',
            temperatureLabel: '50+ GK',
            composition: 'Matéria nuclear neutronizada',
            description: 'Núcleo recém-colapsado emitindo 10⁵⁸ neutrinos em segundos.',
          },
          {
            name: 'Onda de Choque & Nucleossíntese',
            radiusFraction: 0.56,
            color: '#38BDF8',
            temperatureLabel: '10 GK → 100 MK',
            composition: 'Síntese de Au, Pt, U, ⁵⁶Ni',
            description: 'Choque supersônico forja elementos pesados além do Ferro.',
          },
          {
            name: 'Ejecta em Expansão (10.000 km/s)',
            radiusFraction: 1.0,
            color: '#F59E0B',
            temperatureLabel: '150.000 K → esfriando',
            composition: 'Camadas da antiga estrela lançadas ao espaço',
            description: 'Filamentos incandescentes que semeiam o cosmos com metais pesados.',
          },
        ],
      };
    }

    case 'neutron_star': {
      const nsMass = Number(Math.min(2.1, 1.35 + (m - 8) * 0.05).toFixed(2));
      return {
        surfaceTempK: 650000,
        coreTempMK: 1000,
        luminositySolar: 0.15,
        radiusSolar: 0.000017, // ~12 km!
        massSolar: nsMass,
        durationLabel: 'Bilhões de anos (desacelerando)',
        ageElapsedLabel: formatDurationYears(msLifetimeYears * 1.1),
        spectralClass: 'Pulsar / Estrela de Nêutrons',
        activeFuel: 'Nenhum (Energia Rotacional e Térmica)',
        dominantPressure: 'Degenerescência de Nêutrons + Força Nuclear Forte',
        gravityVsPressure: {
          gravity: 50,
          thermalRadiation: 1,
          quantumDegeneracy: 49,
          stateLabel: 'Equilíbrio Nuclear Relativístico',
        },
        hrCoords: { tempK: 48000, luminositySolar: 0.12 },
        visualColorHex: '#38BDF8',
        coronaColorHex: '#818CF8',
        layers: [
          {
            name: 'Núcleo Interno Ultra-Denso',
            radiusFraction: 0.45,
            color: '#C084FC',
            temperatureLabel: '~10⁹ K',
            composition: 'Superfluido de nêutrons / quarks livres',
            description: 'Densidade acima de 10¹⁵ g/cm³ sob pressões impossíveis de reproduzir na Terra.',
          },
          {
            name: 'Núcleo Externo Superfluido',
            radiusFraction: 0.85,
            color: '#38BDF8',
            temperatureLabel: '~5×10⁸ K',
            composition: 'Nêutrons superfluidos + prótons supercondutores',
            description: 'Gera campos magnéticos de trilhões de Gauss que alimentam os jatos de pulsar.',
          },
          {
            name: 'Crosta Sólida de Ferro (~1 km)',
            radiusFraction: 1.0,
            color: '#E0F2FE',
            temperatureLabel: '650.000 K (raios X)',
            composition: 'Rede cristalina rígida de núcleos de ferro',
            description: 'Esfera de apenas ~12 km de raio girando dezenas de vezes por segundo.',
          },
        ],
      };
    }

    case 'black_hole': {
      const bhMass = Number((3.2 + (m - 20) * 0.42).toFixed(1));
      const rsKm = Math.round(bhMass * 2.95);
      return {
        surfaceTempK: 0, // Horizon emits virtually zero Hawking temp
        coreTempMK: 0,
        luminositySolar: 0,
        radiusSolar: Number((rsKm / 696340).toExponential(2)),
        massSolar: bhMass,
        durationLabel: '~10⁶⁸ anos (Evaporação de Hawking)',
        ageElapsedLabel: formatDurationYears(msLifetimeYears * 1.1),
        spectralClass: `Buraco Negro (R_s ≈ ${rsKm} km)`,
        activeFuel: 'Nenhum (Singularidade Espaço-Temporal)',
        dominantPressure: 'Nenhuma — Gravidade Venceu Todas as Forças',
        gravityVsPressure: {
          gravity: 100,
          thermalRadiation: 0,
          quantumDegeneracy: 0,
          stateLabel: 'Colapso Gravitacional Total',
        },
        hrCoords: { tempK: 45000, luminositySolar: 0.0004 },
        visualColorHex: '#020617',
        coronaColorHex: '#F59E0B',
        layers: [
          {
            name: 'Singularidade Central (Teórica)',
            radiusFraction: 0.14,
            color: '#F59E0B',
            temperatureLabel: 'Densidade ∞ (Relatividade)',
            composition: 'Toda a massa comprimida além do limite TOV',
            description: 'Onde a curvatura do espaço-tempo tende ao infinito na Relatividade Geral.',
          },
          {
            name: 'Interior do Horizonte de Eventos',
            radiusFraction: 0.65,
            color: '#020617',
            temperatureLabel: 'Espaço e Tempo Invertidos',
            composition: 'Vácuo curvo sem saída causal',
            description: `Raio de Schwarzschild de ~${rsKm} km: velocidade de escape supera a da luz.`,
          },
          {
            name: 'Esfera de Fótons & Disco de Acreção',
            radiusFraction: 1.0,
            color: '#F97316',
            temperatureLabel: '10⁷ K no disco externo',
            composition: 'Luz curvada + plasma em órbita relativística',
            description: 'Fótons orbitam o buraco negro criando um anel luminoso ao redor da sombra.',
          },
        ],
      };
    }
  }
}
