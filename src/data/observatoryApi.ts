import { ArxivPaper, ExoplanetRecord, SimbadRecord } from '../types.ts';
import { assertServerAvailable } from './runtime.ts';

async function parseJsonOrThrow<T>(response: Response): Promise<T> {
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }
  return data;
}

export async function queryExoplanetArchive(query: string): Promise<{
  source: string;
  count: number;
  records: ExoplanetRecord[];
}> {
  assertServerAvailable();
  const res = await fetch(`/api/archives/exoplanets?q=${encodeURIComponent(query)}`);
  return parseJsonOrThrow(res);
}

export async function querySimbadArchive(query: string): Promise<{
  source: string;
  count: number;
  records: SimbadRecord[];
}> {
  assertServerAvailable();
  const res = await fetch(`/api/archives/simbad?q=${encodeURIComponent(query)}`);
  return parseJsonOrThrow(res);
}

export async function queryArxivPapers(query: string): Promise<{
  source: string;
  count: number;
  papers: ArxivPaper[];
}> {
  assertServerAvailable();
  const res = await fetch(`/api/archives/arxiv?q=${encodeURIComponent(query)}`);
  return parseJsonOrThrow(res);
}

export async function queryGeminiSearchGrounding(
  query: string,
  context?: string
): Promise<{
  text: string;
  groundingChunks: Array<{ title: string; uri: string }>;
  model: string;
}> {
  assertServerAvailable();
  const res = await fetch('/api/ai/search-grounding', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, context }),
  });
  return parseJsonOrThrow(res);
}

export async function analyzeDocumentWithGemini(payload: {
  fileName: string;
  mimeType: string;
  base64Data: string;
  question?: string;
}): Promise<{ text: string; model: string }> {
  assertServerAvailable();
  const res = await fetch('/api/ai/analyze-document', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function semanticSearchWorkspace(
  query: string,
  documents: Array<{ id: string; title: string; text: string }>
): Promise<{
  results: Array<{ id: string; title: string; score: number }>;
  model: string;
}> {
  assertServerAvailable();
  const res = await fetch('/api/ai/embed-search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, documents }),
  });
  return parseJsonOrThrow(res);
}
