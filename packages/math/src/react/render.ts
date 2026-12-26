import { useEditorView } from "@editor-components/react";
import { useEffect, useSyncExternalStore } from "react";

type Katex = typeof import("katex").default;

/** An equation as KaTeX HTML, or KaTeX's message when the source doesn't parse (shown instead). */
interface Rendered {
  html: string;
  error: string | null;
}

let katex: Katex | null = null;
let importing: Promise<Katex> | null = null;
/** The documents KaTeX's faces have loaded in, and those they are loading in. */
const faced = new WeakSet<Document>();
const loading = new WeakMap<Document, Promise<Katex>>();
const listeners = new Set<() => void>();

/**
 * The faces of KaTeX's fonts most equations are set in. Its stylesheet loads each with
 * `font-display: block`, so an equation drawn before its faces have loaded is blank, then appears.
 */
const FACES = ["1em KaTeX_Main", "italic 1em KaTeX_Math", "1em KaTeX_Size1", "1em KaTeX_Size2", "1em KaTeX_AMS"];

/** Load `FACES` in `document`, whose stylesheets declare them. Never fails: a face that doesn't load is drawn when it does. */
const loadFaces = (ownerDocument: Document): Promise<unknown> =>
  ownerDocument.fonts ? Promise.all(FACES.map((face) => ownerDocument.fonts.load(face))).catch(() => {}) : Promise.resolve();

/** Whether KaTeX is here, with its faces loaded in `ownerDocument`. */
export const hasKatex = (ownerDocument: Document) => katex !== null && faced.has(ownerDocument);

/**
 * KaTeX, imported the first time an equation is drawn, so it stays out of the page's first chunk,
 * and ready in a document once its common faces have loaded there too, so the first equations
 * don't flash in. Each document (a page, an iframe) loads its own faces.
 */
export function loadKatex(ownerDocument: Document): Promise<Katex> {
  let ready = loading.get(ownerDocument);
  if (ready) return ready;
  importing ??= import("katex").then(
    (module) => (katex = module.default),
    (error) => {
      // Tried again by the next equation drawn.
      importing = null;
      throw error;
    },
  );
  ready = Promise.all([importing, loadFaces(ownerDocument)]).then(
    ([module]) => {
      faced.add(ownerDocument);
      for (const listener of listeners) listener();
      return module;
    },
    (error) => {
      loading.delete(ownerDocument);
      throw error;
    },
  );
  loading.set(ownerDocument, ready);
  return ready;
}

/** Hear when KaTeX arrives. */
export const subscribeKatex = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const cache = new Map<string, Rendered>();

/**
 * KaTeX's HTML for the eye and MathML for assistive technology (its default output), which names
 * the equation for a screen reader. Untrusted commands (`\href`, `\url`) stay off, and warnings
 * about non-standard input aren't logged on every keystroke.
 */
const options = { output: "htmlAndMathml", trust: false, strict: "ignore" } as const;

/** Render TeX with KaTeX, cached by source, so a document of equations renders each once. Null until KaTeX is here. */
export function renderMath(latex: string, displayMode: boolean): Rendered | null {
  if (!katex) return null;
  const key = `${displayMode ? "D" : "I"}${latex}`;
  let out = cache.get(key);
  if (out) return out;
  try {
    out = { html: katex.renderToString(latex, { ...options, displayMode, throwOnError: true }), error: null };
  } catch (e) {
    // Any error, not only a parse error (a bad macro definition throws others), shows as KaTeX's message.
    out = { html: "", error: e instanceof Error ? e.message : String(e) };
  }
  // A bounded cache: a long session typing equations shouldn't grow it without end.
  const oldest = cache.keys().next();
  if (cache.size > 500 && !oldest.done) cache.delete(oldest.value);
  cache.set(key, out);
  return out;
}

/**
 * Whether KaTeX is here, with its faces in the editor's document; starts loading them once drawn,
 * when they aren't. Without a view (`Editor.Static`, a sent message) that is the page's document.
 */
export function useKatex(): boolean {
  const view = useEditorView();
  const ownerDocument = view?.dom.ownerDocument ?? globalThis.document ?? null;
  const ready = useSyncExternalStore(
    subscribeKatex,
    () => !!ownerDocument && hasKatex(ownerDocument),
    () => false,
  );
  useEffect(() => {
    // Not ready stays not ready: `loadKatex` forgets a failed load, so the next equation drawn tries again.
    if (!ready && ownerDocument) loadKatex(ownerDocument).catch(() => {});
  }, [ready, ownerDocument]);
  return ready;
}
