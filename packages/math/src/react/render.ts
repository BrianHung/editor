import katex from "katex";

/** An equation as KaTeX HTML, and KaTeX's message when the source doesn't parse (shown in red instead). */
export interface Rendered {
  html: string;
  error: string | null;
}

const cache = new Map<string, Rendered>();

/** Render TeX with KaTeX, cached by source, so a document of equations renders each once. */
export function renderMath(latex: string, displayMode: boolean): Rendered {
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
