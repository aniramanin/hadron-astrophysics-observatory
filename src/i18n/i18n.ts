/**
 * Hadron i18n — runtime DOM translation layer.
 *
 * The app's UI text lives in many components (vanilla DOM HUD + several React labs,
 * written in a mix of Portuguese and English). Instead of threading a `t()` call through
 * every component, this module keeps a dictionary keyed by the source text and
 * translates text nodes, a few attributes and canvas text as they appear.
 *
 * Runtime values are matched with "§" placeholders (e.g. "Fase § de §").
 */
import DICT from './dictionary.json';

export type Locale = 'en' | 'pt' | 'es';
export const LOCALES: Array<{ id: Locale; label: string; name: string; htmlLang: string }> = [
  { id: 'en', label: 'EN', name: 'English', htmlLang: 'en' },
  { id: 'pt', label: 'PT', name: 'Português', htmlLang: 'pt-BR' },
  { id: 'es', label: 'ES', name: 'Español', htmlLang: 'es' },
];

const STORAGE_KEY = 'hadron_locale_v1';
const LOCALE_INDEX: Record<Locale, number> = { en: 0, pt: 1, es: 2 };
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT']);

type Entry = [string, string, string];
const exact = new Map<string, Entry>();
const patterns = new Map<string, Entry>();

const NUM_RE = /[-+−]?\d[\d.,]*(?:[eE][-+]?\d+)?/g;

function registerVariant(text: string, entry: Entry): void {
  const key = text.replace(/\s+/g, ' ').trim();
  if (!key) return;
  if (key.includes('§')) {
    if (!patterns.has(key)) patterns.set(key, entry);
  } else if (!exact.has(key)) {
    exact.set(key, entry);
  }
}

// Index every language variant so text written in any language maps to the same entry.
for (const [src, value] of Object.entries(DICT as unknown as Record<string, Entry>)) {
  registerVariant(src, value);
}
for (const value of Object.values(DICT as unknown as Record<string, Entry>)) {
  value.forEach((v) => registerVariant(v, value));
}

// Placeholder patterns compiled to regexes (longest first so specific ones win).
const compiledPatterns: Array<{ re: RegExp; entry: Entry; slots: number }> = [...patterns.entries()]
  .sort((a, b) => b[0].length - a[0].length)
  .map(([key, entry]) => {
    const parts = key.split('§').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return { re: new RegExp(`^${parts.join('(.+?)')}$`, 'u'), entry, slots: parts.length - 1 };
  })
  .filter((p) => p.slots > 0 && p.re.source.replace(/\(\.\+\?\)/g, '').replace(/[\^$\\ ]/g, '').length >= 2);

function detectLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as Locale | null;
    if (saved && saved in LOCALE_INDEX) return saved;
  } catch {
    /* storage unavailable */
  }
  const nav = (navigator.language || 'pt').slice(0, 2).toLowerCase();
  if (nav === 'en' || nav === 'es') return nav;
  return 'pt';
}

let locale: Locale = detectLocale();
const listeners = new Set<(l: Locale) => void>();
const cache = new Map<string, string>();

export function getLocale(): Locale {
  return locale;
}

function fill(template: string, values: string[]): string {
  let i = 0;
  return template.replace(/§/g, () => values[i++] ?? '');
}

/** Translate a whole string (without surrounding whitespace handling). */
export function translateString(input: string): string {
  if (!input || !/\p{L}/u.test(input)) return input;
  const cacheKey = `${locale}\u0000${input}`;
  const hit = cache.get(cacheKey);
  if (hit !== undefined) return hit;

  const lead = input.match(/^\s*/)![0];
  const trail = input.match(/\s*$/)![0];
  const core = input.slice(lead.length, input.length - trail.length).replace(/\s+/g, ' ');
  let result = input;

  const direct = exact.get(core);
  if (direct) {
    result = lead + direct[LOCALE_INDEX[locale]] + trail;
  } else {
    for (const p of compiledPatterns) {
      const m = core.match(p.re);
      if (m) {
        const values = m.slice(1);
        // A placeholder stands for a runtime value (number, name, unit). If it swallowed
        // ordinary words, this pattern is too generic for the text — try the next one.
        if (values.some((v) => !exact.has(v.trim()) && /(^|[\s(])\p{Ll}{3,}/u.test(v))) continue;
        // Values may themselves be translatable words (e.g. a planet name).
        const translatedValues = values.map((v) => (exact.has(v) ? exact.get(v)![LOCALE_INDEX[locale]] : v));
        result = lead + fill(p.entry[LOCALE_INDEX[locale]], translatedValues) + trail;
        break;
      }
    }
  }
  if (cache.size > 20000) cache.clear();
  cache.set(cacheKey, result);
  return result;
}

/** Explicit helper for code that builds strings itself. */
export const t = translateString;

// ---------------------------------------------------------------------------
// DOM translation
// ---------------------------------------------------------------------------
interface NodeState {
  src: string;
  out: string;
}
const textState = new WeakMap<Node, NodeState>();
const attrState = new WeakMap<Element, Map<string, NodeState>>();
let observer: MutationObserver | null = null;
let applying = false;

function isSkipped(node: Node): boolean {
  let el: Node | null = node.nodeType === Node.TEXT_NODE ? node.parentNode : node;
  while (el && el.nodeType === Node.ELEMENT_NODE) {
    const e = el as HTMLElement;
    if (SKIP_TAGS.has(e.tagName) || e.hasAttribute('data-no-i18n') || e.isContentEditable) return true;
    el = e.parentNode;
  }
  return false;
}

function translateTextNode(node: Text): void {
  const value = node.nodeValue ?? '';
  const prev = textState.get(node);
  let src = value;
  if (prev && value === prev.out) src = prev.src;
  if (!/\p{L}/u.test(src)) {
    if (prev) textState.delete(node);
    return;
  }
  const out = translateString(src);
  textState.set(node, { src, out });
  if (out !== value) node.nodeValue = out;
}

function translateAttrs(el: Element): void {
  for (const name of ATTRS) {
    const value = el.getAttribute(name);
    if (value === null) continue;
    let states = attrState.get(el);
    const prev = states?.get(name);
    let src = value;
    if (prev && value === prev.out) src = prev.src;
    const out = translateString(src);
    if (!states) {
      states = new Map();
      attrState.set(el, states);
    }
    states.set(name, { src, out });
    if (out !== value) el.setAttribute(name, out);
  }
}

function translateTree(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) {
    if (!isSkipped(root)) translateTextNode(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
  if (root.nodeType === Node.ELEMENT_NODE && isSkipped(root)) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode(n) {
      if (n.nodeType === Node.ELEMENT_NODE) {
        const e = n as HTMLElement;
        if (SKIP_TAGS.has(e.tagName) || e.hasAttribute('data-no-i18n')) return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  if (root.nodeType === Node.ELEMENT_NODE) translateAttrs(root as Element);
  let n = walker.nextNode();
  while (n) {
    if (n.nodeType === Node.TEXT_NODE) translateTextNode(n as Text);
    else translateAttrs(n as Element);
    n = walker.nextNode();
  }
}

function withObserverPaused(fn: () => void): void {
  applying = true;
  try {
    fn();
  } finally {
    observer?.takeRecords();
    applying = false;
  }
}

function startObserver(): void {
  observer = new MutationObserver((records) => {
    if (applying) return;
    withObserverPaused(() => {
      for (const r of records) {
        if (r.type === 'characterData') {
          if (!isSkipped(r.target)) translateTextNode(r.target as Text);
        } else if (r.type === 'attributes') {
          if (!isSkipped(r.target)) translateAttrs(r.target as Element);
        } else {
          r.addedNodes.forEach((n) => translateTree(n));
        }
      }
    });
  });
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS,
  });
}

// ---------------------------------------------------------------------------
// Canvas text (charts, sky maps)
// ---------------------------------------------------------------------------
function patchCanvas(): void {
  const proto = CanvasRenderingContext2D.prototype;
  const fill = proto.fillText;
  const stroke = proto.strokeText;
  const measure = proto.measureText;
  proto.fillText = function (text: string, x: number, y: number, maxWidth?: number) {
    const s = translateString(String(text));
    return maxWidth === undefined ? fill.call(this, s, x, y) : fill.call(this, s, x, y, maxWidth);
  };
  proto.strokeText = function (text: string, x: number, y: number, maxWidth?: number) {
    const s = translateString(String(text));
    return maxWidth === undefined ? stroke.call(this, s, x, y) : stroke.call(this, s, x, y, maxWidth);
  };
  proto.measureText = function (text: string) {
    return measure.call(this, translateString(String(text)));
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
export function setLocale(next: Locale): void {
  if (next === locale) return;
  locale = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* ignore */
  }
  applyDocumentLang();
  withObserverPaused(() => translateTree(document.body));
  listeners.forEach((fn) => fn(next));
}

export function onLocaleChange(fn: (l: Locale) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function applyDocumentLang(): void {
  document.documentElement.lang = LOCALES.find((l) => l.id === locale)?.htmlLang ?? 'pt-BR';
}

let started = false;
export function initI18n(): void {
  if (started) return;
  started = true;
  applyDocumentLang();
  patchCanvas();
  const boot = () => {
    withObserverPaused(() => translateTree(document.body));
    startObserver();
  };
  if (document.body) boot();
  else document.addEventListener('DOMContentLoaded', boot, { once: true });
}

/** BCP-47 tag for number/date formatting in the active language. */
export function localeTag(): string {
  return locale === 'en' ? 'en-US' : locale === 'es' ? 'es-ES' : 'pt-BR';
}
