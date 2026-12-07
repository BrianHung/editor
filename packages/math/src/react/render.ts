import { useSyncExternalStore } from "react";

type Katex = typeof import("katex").default;

/** An equation as KaTeX HTML, and KaTeX's message when the source doesn't parse (shown in red instead). */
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

/** Render TeX with KaTeX, cached by source, so a document of equations renders each once. Null until KaTeX is here. */
export function renderMath(latex: string, displayMode: boolean): Rendered | null {
  if (!katex) return null;
  const key = `${displayMode ? "D" : "I"}${latex}`;
  let out = cache.get(key);
  if (out) return out;
  try {
    out = { html: katex.renderToString(latex, { displayMode, throwOnError: true }), error: null };
  } catch (e) {
    out = { html: katex.renderToString(latex, { displayMode, throwOnError: false }), error: e instanceof Error ? e.message : String(e) };
  }
  // A bounded cache: a long session typing equations shouldn't grow it without end.
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  cache.set(key, out);
  return out;
}
