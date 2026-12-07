import { useSyncExternalStore } from "react";

type Katex = typeof import("katex").default;

/** An equation as KaTeX HTML, or KaTeX's message when the source doesn't parse (shown instead). */
interface Rendered {
  html: string;
  error: string | null;
}

let katex: Katex | null = null;
let loading: Promise<Katex> | null = null;
const listeners = new Set<() => void>();

/** KaTeX, imported the first time an equation is drawn, so it stays out of the page's first chunk. */
export function loadKatex(): Promise<Katex> {
  loading ??= import("katex").then(
    (module) => {
      katex = module.default;
      for (const listener of listeners) listener();
      return katex;
    },
    (error) => {
      // Tried again by the next equation drawn.
      loading = null;
      throw error;
    },
  );
  return loading;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Whether KaTeX is here; starts loading it when it isn't. */
export function useKatex(): boolean {
  const ready = useSyncExternalStore(
    subscribe,
    () => katex !== null,
    () => false,
  );
  if (!ready) loadKatex().catch(() => {});
  return ready;
}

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
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  cache.set(key, out);
  return out;
}
