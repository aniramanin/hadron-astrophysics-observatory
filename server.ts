import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const HOST = '0.0.0.0';

// Allowed CDS Aladin HiPS surveys for live astronomical sky photography
const ALLOWED_HIPS = new Set([
  'CDS/P/DSS2/color',
  'CDS/P/DSS2/red',
  'CDS/P/2MASS/color',
  'CDS/P/Mellinger/color',
]);

// In-memory LRU tile cache (max 120 real sky plates)
const skyTileCache = new Map<string, { contentType: string; data: Buffer }>();
const MAX_SKY_TILE_CACHE = 120;

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeAdqlString(input: string): string {
  return input.replace(/['";\\]/g, '').trim().slice(0, 80);
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseArxivAtom(xml: string): Array<{
  id: string;
  title: string;
  authors: string[];
  published: string;
  summary: string;
  link: string;
}> {
  const entries: Array<{
    id: string;
    title: string;
    authors: string[];
    published: string;
    summary: string;
    link: string;
  }> = [];

  const entryMatches = xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g);
  for (const match of entryMatches) {
    const block = match[1];
    const idRaw = block.match(/<id>([\s\S]*?)<\/id>/)?.[1]?.trim() ?? '';
    const titleRaw = block.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.trim() ?? '';
    const publishedRaw = block.match(/<published>([\s\S]*?)<\/published>/)?.[1]?.trim() ?? '';
    const summaryRaw = block.match(/<summary>([\s\S]*?)<\/summary>/)?.[1]?.trim() ?? '';
    const authors: string[] = [];
    for (const authMatch of block.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)) {
      authors.push(decodeXmlEntities(authMatch[1].replace(/\s+/g, ' ').trim()));
    }
    const pdfMatch = block.match(/<link[^>]+title="pdf"[^>]+href="([^"]+)"/);
    const link = pdfMatch?.[1] ?? idRaw;

    entries.push({
      id: idRaw.split('/abs/').pop() ?? idRaw,
      title: decodeXmlEntities(titleRaw.replace(/\s+/g, ' ')),
      authors,
      published: publishedRaw.slice(0, 10),
      summary: decodeXmlEntities(summaryRaw.replace(/\s+/g, ' ')),
      link,
    });
  }
  return entries;
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

async function fetchWithTimeout(url: string, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'HadronAstrophysicsLab/1.0 (Scientific Research Platform)',
        Accept: 'application/json, application/atom+xml, text/plain',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'hadron-astrophysics-lab',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  // 1. NASA Exoplanet Archive TAP Query
  app.get('/api/archives/exoplanets', async (req, res) => {
    try {
      const rawQ = typeof req.query.q === 'string' ? req.query.q : '';
      const q = sanitizeAdqlString(rawQ);
      const whereClause = q
        ? `WHERE default_flag = 1 AND (UPPER(pl_name) LIKE UPPER('%${q}%') OR UPPER(hostname) LIKE UPPER('%${q}%'))`
        : 'WHERE default_flag = 1 AND pl_rade IS NOT NULL AND pl_orbper IS NOT NULL AND st_teff IS NOT NULL';

      const adql = `SELECT TOP 25 pl_name, hostname, pl_orbper, pl_orbsmax, pl_rade, pl_bmasse, pl_orbeccen, st_teff, st_rad, st_mass, sy_dist FROM ps ${whereClause} ORDER BY sy_dist ASC`;
      const url = `https://exoplanetarchive.ipac.caltech.edu/TAP/sync?query=${encodeURIComponent(adql)}&format=json`;

      const upstream = await fetchWithTimeout(url, 18000);
      if (!upstream.ok) {
        const msg = await upstream.text();
        res.status(upstream.status).json({
          error: `NASA Exoplanet Archive TAP returned HTTP ${upstream.status}: ${msg.slice(0, 240)}`,
        });
        return;
      }

      const rows = (await upstream.json()) as Array<Record<string, unknown>>;
      const records = rows.map((r) => ({
        pl_name: String(r.pl_name ?? ''),
        hostname: String(r.hostname ?? ''),
        pl_orbper: typeof r.pl_orbper === 'number' ? r.pl_orbper : null,
        pl_orbsmax: typeof r.pl_orbsmax === 'number' ? r.pl_orbsmax : null,
        pl_rade: typeof r.pl_rade === 'number' ? r.pl_rade : null,
        pl_bmasse: typeof r.pl_bmasse === 'number' ? r.pl_bmasse : null,
        pl_orbeccen: typeof r.pl_orbeccen === 'number' ? r.pl_orbeccen : null,
        st_teff: typeof r.st_teff === 'number' ? r.st_teff : null,
        st_rad: typeof r.st_rad === 'number' ? r.st_rad : null,
        st_mass: typeof r.st_mass === 'number' ? r.st_mass : null,
        sy_dist: typeof r.sy_dist === 'number' ? r.sy_dist : null,
        source: 'NASA Exoplanet Archive (PS TAP)',
      }));

      res.json({ source: 'NASA Exoplanet Archive (Caltech/IPAC)', count: records.length, records });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      res.status(502).json({ error: `Failed to query NASA Exoplanet Archive: ${msg}` });
    }
  });

  // 2. CDS SIMBAD TAP Astronomical Object Query
  app.get('/api/archives/simbad', async (req, res) => {
    try {
      const rawQ = typeof req.query.q === 'string' ? req.query.q : 'M31';
      const q = sanitizeAdqlString(rawQ) || 'M31';

      const adql = `SELECT TOP 20 basic.main_id, basic.otype, basic.ra, basic.dec, basic.sp_type, basic.rvz_radvel, basic.plx_value FROM basic JOIN ident ON ident.oidref = basic.oid WHERE UPPER(ident.id) LIKE UPPER('%${q}%')`;
      const url = `https://simbad.cds.unistra.fr/simbad/simbad-tap/sync?request=doQuery&lang=adql&format=json&query=${encodeURIComponent(adql)}`;

      const upstream = await fetchWithTimeout(url, 18000);
      if (!upstream.ok) {
        const msg = await upstream.text();
        res.status(upstream.status).json({
          error: `CDS SIMBAD TAP returned HTTP ${upstream.status}: ${msg.slice(0, 240)}`,
        });
        return;
      }

      const payload = (await upstream.json()) as {
        metadata?: Array<{ name: string }>;
        data?: Array<Array<unknown>>;
      };

      const cols = (payload.metadata ?? []).map((m) => m.name.toLowerCase());
      const rows = payload.data ?? [];
      const records = rows.map((row) => {
        const get = (name: string) => {
          const idx = cols.indexOf(name);
          return idx >= 0 ? row[idx] : null;
        };
        const numOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
        return {
          main_id: String(get('main_id') ?? ''),
          otype: String(get('otype') ?? ''),
          ra: numOrNull(get('ra')),
          dec: numOrNull(get('dec')),
          sp_type: get('sp_type') ? String(get('sp_type')) : null,
          rvz_radvel: numOrNull(get('rvz_radvel')),
          plx_value: numOrNull(get('plx_value')),
        };
      });

      res.json({ source: 'CDS SIMBAD Astronomical Database', count: records.length, records });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      res.status(502).json({ error: `Failed to query CDS SIMBAD: ${msg}` });
    }
  });

  // 3. arXiv astro-ph Literature Query
  app.get('/api/archives/arxiv', async (req, res) => {
    try {
      const rawQ = typeof req.query.q === 'string' ? req.query.q : 'black hole accretion';
      const q = rawQ.trim().slice(0, 120) || 'astrophysics';
      const searchExpr = `cat:astro-ph* AND all:${q.replace(/\s+/g, '+AND+all:')}`;
      const url = `http://export.arxiv.org/api/query?search_query=${encodeURIComponent(searchExpr)}&start=0&max_results=10&sortBy=submittedDate&sortOrder=descending`;

      const upstream = await fetchWithTimeout(url, 18000);
      if (!upstream.ok) {
        const msg = await upstream.text();
        res.status(upstream.status).json({
          error: `arXiv API returned HTTP ${upstream.status}: ${msg.slice(0, 240)}`,
        });
        return;
      }

      const xml = await upstream.text();
      const papers = parseArxivAtom(xml);
      res.json({ source: 'arXiv.org (astro-ph)', count: papers.length, papers });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      res.status(502).json({ error: `Failed to query arXiv: ${msg}` });
    }
  });

  // 4. Gemini Scientific Literature & Constants Search Grounding (Free Tier: gemini-4-hydrogen)
  app.post('/api/ai/search-grounding', async (req, res) => {
    try {
      const body = req.body as { query?: string; context?: string };
      const query = typeof body.query === 'string' ? body.query.trim() : '';
      if (!query) {
        res.status(400).json({ error: 'Missing query text.' });
        return;
      }

      const ai = createGeminiClient();
      const prompt = body.context
        ? `Simulation context:\n${body.context}\n\nScientific inquiry: ${query}`
        : query;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a computational astrophysics research assistant. Provide rigorous, quantitative answers grounded in peer-reviewed literature, SI/CGS units, and explicit physical equations. Cite key authors or catalogs where applicable.',
          tools: [{ googleSearch: {} }],
        },
      });

      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const groundingChunks = rawChunks
        .map((chunk) => ({
          title: chunk.web?.title ?? 'Source',
          uri: chunk.web?.uri ?? '',
        }))
        .filter((c) => Boolean(c.uri));

      res.json({
        text: response.text ?? '',
        groundingChunks,
        model: 'gemini-4-hydrogen',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const status = msg.includes('GEMINI_API_KEY') ? 503 : 500;
      res.status(status).json({ error: msg });
    }
  });

  // 5. Gemini Research Document / Dataset Analysis (inlineData + text via gemini-4-hydrogen)
  app.post('/api/ai/analyze-document', async (req, res) => {
    try {
      const body = req.body as {
        fileName?: string;
        mimeType?: string;
        base64Data?: string;
        question?: string;
      };

      if (!body.base64Data || !body.mimeType) {
        res.status(400).json({ error: 'Missing base64Data or mimeType for document analysis.' });
        return;
      }

      const ai = createGeminiClient();
      const question =
        body.question?.trim() ||
        `Analyze this astronomical dataset or scientific document (${body.fileName ?? 'upload'}). Extract physical parameters, units, uncertainties, methodology, and notable anomalies.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: body.mimeType,
                data: body.base64Data,
              },
            },
            { text: question },
          ],
        },
        config: {
          systemInstruction:
            'You are an astrophysics data analyst. Summarize uploaded research papers or scientific tables accurately, preserving exact numerical values, uncertainties, and units. Never invent values not present in the file.',
        },
      });

      res.json({
        text: response.text ?? '',
        model: 'gemini-4-hydrogen',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const status = msg.includes('GEMINI_API_KEY') ? 503 : 500;
      res.status(status).json({ error: msg });
    }
  });

  // 6. Gemini Semantic Vector Search over Workspace Experiments & Notes (gemini-embedding-2)
  app.post('/api/ai/embed-search', async (req, res) => {
    try {
      const body = req.body as {
        query?: string;
        documents?: Array<{ id: string; title: string; text: string }>;
      };
      const query = typeof body.query === 'string' ? body.query.trim() : '';
      const documents = Array.isArray(body.documents) ? body.documents : [];

      if (!query) {
        res.status(400).json({ error: 'Missing search query.' });
        return;
      }
      if (documents.length === 0) {
        res.json({ results: [], model: 'gemini-embedding-2' });
        return;
      }

      const ai = createGeminiClient();
      const texts = [query, ...documents.map((d) => `${d.title}\n${d.text}`.slice(0, 4000))];
      const embedResult = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: texts,
      });

      const embeddings = embedResult.embeddings ?? [];
      const queryVec = embeddings[0]?.values ?? [];
      if (queryVec.length === 0) {
        res.status(502).json({ error: 'Embedding model returned empty vector.' });
        return;
      }

      const scored = documents.map((doc, idx) => {
        const docVec = embeddings[idx + 1]?.values ?? [];
        return {
          id: doc.id,
          title: doc.title,
          score: cosineSimilarity(queryVec, docVec),
        };
      });

      scored.sort((a, b) => b.score - a.score);
      res.json({ results: scored, model: 'gemini-embedding-2' });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const status = msg.includes('GEMINI_API_KEY') ? 503 : 500;
      res.status(status).json({ error: msg });
    }
  });

  // 7. Approximate network IP geolocation fallback when browser GPS is unavailable/denied
  app.get('/api/geolocate', async (req, res) => {
    try {
      const fwd = req.headers['x-forwarded-for'];
      const rawIp = Array.isArray(fwd)
        ? fwd[0]
        : typeof fwd === 'string'
          ? fwd.split(',')[0].trim()
          : '';
      const cleanIp = rawIp.replace(/^::ffff:/, '');
      const isPrivate =
        !cleanIp ||
        cleanIp === '127.0.0.1' ||
        cleanIp === '::1' ||
        cleanIp.startsWith('10.') ||
        cleanIp.startsWith('192.168.');

      const targetUrl = isPrivate
        ? 'https://ipwho.is/'
        : `https://ipwho.is/${encodeURIComponent(cleanIp)}`;

      const upstream = await fetch(targetUrl, {
        signal: AbortSignal.timeout(4000),
      });
      if (!upstream.ok) {
        res.status(502).json({ error: 'Geolocalização de rede indisponível' });
        return;
      }
      const data = (await upstream.json()) as {
        success?: boolean;
        latitude?: number;
        longitude?: number;
        city?: string;
        region?: string;
        country?: string;
      };

      if (!data.success || typeof data.latitude !== 'number' || typeof data.longitude !== 'number') {
        res.status(502).json({ error: 'Sem coordenadas de rede' });
        return;
      }

      res.json({
        lat: data.latitude,
        lon: data.longitude,
        city: data.city ? `${data.city}${data.region ? `, ${data.region}` : ''}` : 'Localização Atual',
        region: [data.region, data.country].filter(Boolean).join(' · '),
      });
    } catch {
      res.status(502).json({ error: 'Falha ao consultar localização de rede' });
    }
  });

  // 8. Reverse geocode GPS coordinates to human-readable city/region in Portuguese
  app.get('/api/reverse-geocode', async (req, res) => {
    try {
      const lat = Number(req.query.lat);
      const lon = Number(req.query.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        res.status(400).json({ error: 'Coordenadas inválidas' });
        return;
      }
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&accept-language=pt`;
      const upstream = await fetch(url, {
        signal: AbortSignal.timeout(4500),
        headers: {
          'User-Agent': 'hadron-astrophysics-observatory/1.0',
        },
      });
      if (!upstream.ok) {
        res.status(502).json({ error: 'Falha na geocodificação reversa' });
        return;
      }
      const data = (await upstream.json()) as {
        address?: {
          city?: string;
          town?: string;
          village?: string;
          municipality?: string;
          state?: string;
          country?: string;
        };
      };
      const addr = data.address || {};
      const city = addr.city || addr.town || addr.village || addr.municipality || '';
      const region = [addr.state, addr.country].filter(Boolean).join(' · ');
      res.json({ city, region });
    } catch {
      res.status(502).json({ error: 'Erro na geocodificação reversa' });
    }
  });

  // 9. Real astronomical survey tile proxy (CDS Aladin hips2fits - DSS2 / 2MASS / Mellinger)
  app.get('/api/sky-tile', async (req, res) => {
    try {
      const raDeg = Number(req.query.ra);
      const decDeg = Number(req.query.dec);
      const fovDeg = Number(req.query.fov);
      const hipsRaw = String(req.query.hips || 'CDS/P/DSS2/color');
      const width = Math.min(1024, Math.max(256, Number(req.query.width) || 768));

      if (
        !Number.isFinite(raDeg) ||
        !Number.isFinite(decDeg) ||
        !Number.isFinite(fovDeg) ||
        fovDeg <= 0 ||
        fovDeg > 45
      ) {
        res.status(400).json({ error: 'Parâmetros astronômicos inválidos' });
        return;
      }

      const hips = ALLOWED_HIPS.has(hipsRaw) ? hipsRaw : 'CDS/P/DSS2/color';
      const normRa = (((raDeg % 360) + 360) % 360).toFixed(4);
      const clampedDec = Math.max(-89.9, Math.min(89.9, decDeg)).toFixed(4);
      const clampedFov = Math.max(0.15, Math.min(35, fovDeg)).toFixed(4);
      const cacheKey = `${hips}|${normRa}|${clampedDec}|${clampedFov}|${width}`;

      const cached = skyTileCache.get(cacheKey);
      if (cached) {
        skyTileCache.delete(cacheKey);
        skyTileCache.set(cacheKey, cached);
        res.setHeader('Content-Type', cached.contentType);
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.setHeader('X-Sky-Cache', 'HIT');
        res.send(cached.data);
        return;
      }

      const upstreamUrl = new URL(
        'https://alasky.cds.unistra.fr/hips-image-services/hips2fits'
      );
      upstreamUrl.searchParams.set('hips', hips);
      upstreamUrl.searchParams.set('ra', normRa);
      upstreamUrl.searchParams.set('dec', clampedDec);
      upstreamUrl.searchParams.set('fov', clampedFov);
      upstreamUrl.searchParams.set('width', String(width));
      upstreamUrl.searchParams.set('height', String(width));
      upstreamUrl.searchParams.set('format', 'jpg');
      upstreamUrl.searchParams.set('projection', 'STG');
      upstreamUrl.searchParams.set('rotation_angle', '0');

      const upstream = await fetch(upstreamUrl.toString(), {
        signal: AbortSignal.timeout(9000),
        headers: {
          'User-Agent': 'hadron-astrophysics-observatory/1.0',
        },
      });

      if (!upstream.ok) {
        res.status(502).json({ error: `Upstream survey HTTP ${upstream.status}` });
        return;
      }

      const arrayBuf = await upstream.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const contentType = upstream.headers.get('content-type') || 'image/jpeg';

      if (skyTileCache.size >= MAX_SKY_TILE_CACHE) {
        const oldestKey = skyTileCache.keys().next().value;
        if (oldestKey) skyTileCache.delete(oldestKey);
      }
      skyTileCache.set(cacheKey, { contentType, data: buffer });

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('X-Sky-Cache', 'MISS');
      res.send(buffer);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Falha ao consultar survey astronômico',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Hadron Astrophysics Simulation Lab listening on http://${HOST}:${PORT}`);
  });
}

void startServer();
