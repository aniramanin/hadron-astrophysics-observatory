<div align="center">

<img src="public/brand/hadron-logo.png" alt="hadron" width="280" />

### Astrophysics Observatory

**Laboratório de astrofísica computacional com física real, simulações 3D e dados científicos ao vivo.**

![Stack](https://img.shields.io/badge/stack-Vite%20·%20React%20·%20Three.js%20·%20TypeScript-11C4A0?style=flat-square&labelColor=000000)
![WebXR](https://img.shields.io/badge/WebXR-ready-11C4A0?style=flat-square&labelColor=000000)

</div>

---

**🌐 Acesse no navegador:** https://aniramanin.github.io/hadron-astrophysics-observatory/

**Idiomas:** English · Português · Español (seletor no canto superior direito)

## Visão geral

Hadron é um observatório virtual inspirado nos painéis de controle de missão da NASA. Reúne simuladores
baseados em equações físicas consolidadas, solvers numéricos e integração com arquivos astronômicos reais.

| Módulo | O que faz |
| --- | --- |
| **Telescópio & Céu Real** | Telescópio virtual com imagens reais do survey DSS2, montagem equatorial, óptica configurável e calendário astronômico. |
| **Evolução Estelar** | Ciclo de vida completo de uma estrela, com diagrama H-R e corte interno 3D. |
| **Horizonte Relativístico** | Dilatação temporal nas métricas de Schwarzschild e Kerr, com sondas em órbita. |
| **Sistema Solar** | Órbitas keplerianas a partir de elementos J2000 em cena 3D interativa. |
| **Cosmologia FLRW** | Equações de Friedmann, redshift, distâncias cosmológicas e espectro da CMB. |
| **Galáctico** | Curvas de rotação e halos de matéria escura NFW. |
| **Nebulosas / ISM** | Esferas de Strömgren, regiões HII e critério de Jeans. |
| **Asteroides & NEOs** | Perturbações orbitais, energia de impacto e crateras. |
| **Lab Numérico** | Euler, RK4, RKF45 e Velocity Verlet; tensor de Kerr, PDE de difusão e FFT. |
| **Arquivos & FITS** | NASA Exoplanet Archive, CDS SIMBAD, arXiv e leitor de imagens FITS. |
| **Workspace & IA** | Experimentos salvos, comparação de execuções e pesquisa com Gemini. |

## Design

Interface no estilo *mission control*: fundo preto profundo, linhas finas, tipografia **Inter / Inter Tight**
com dados em **IBM Plex Mono**, e um único tom de destaque, o verde-menta **`#11C4A0`**, aplicado em todo o
app por meio de tokens de design (`src/index.css`).

## Idiomas

O app é trilíngue (EN / PT / ES). A camada de tradução fica em `src/i18n/`: um dicionário com cerca de
1.700 entradas e um tradutor de interface que aplica o idioma escolhido em todos os módulos, inclusive
nos textos desenhados em gráficos. A escolha fica salva no navegador.

## Versão web (GitHub Pages)

Cada push na branch `main` publica o site automaticamente pelo GitHub Actions
(`.github/workflows/deploy-pages.yml`). Na versão web, as imagens reais do céu (CDS hips2fits) e a
localização são buscadas direto do navegador. As consultas ao vivo ao NASA Exoplanet Archive, SIMBAD e
arXiv, e os recursos de IA (Gemini), precisam do servidor e funcionam ao rodar o projeto localmente.

## Como rodar

**Pré-requisito:** Node.js 20+

```bash
npm install
cp .env.example .env.local   # opcional: adicione sua GEMINI_API_KEY para os recursos de IA
npm run dev
```

O app abre em `http://localhost:3000`.

Para produção:

```bash
npm run build
NODE_ENV=production npm start
```

## Estrutura

```
src/
├── blackhole/   Horizonte relativístico (React + Three.js)
├── stellar/     Evolução estelar e diagrama H-R
├── planetary/   Sistema Solar kepleriano
├── telescope/   Telescópio, efemérides e catálogo
├── engine/      Motor matemático e física de cada módulo
├── scene/       Cena 3D WebXR principal
├── data/        Parsers FITS / CSV, API dos observatórios e modo estático
├── i18n/        Idiomas (EN / PT / ES)
└── ui/          Shell do observatório (HUD), gráficos e FITS
server.ts        Servidor Express: proxies de arquivos científicos e Gemini
```
