import type * as Pierre from "@pierre/highlights";
import type { CodeToTokensBaseOptions, CodeToTokensOptions, Theme, ThemeFamily, ThemeOptions } from "@pierre/highlights";

/**
 * What the plugin uses of `@pierre/highlights`: pass the module, `import * as highlights from "@pierre/highlights"`.
 * The default themes, Pierre Light and Pierre Dark, come from the module too, so they load with it.
 */
export type Highlights = Pick<typeof Pierre, "LiveTokenizer" | "codeToTokens" | "isSupportedLanguage" | "isRegisteredLanguage"> &
  Partial<Pick<typeof Pierre, "pierreLight" | "pierreDark">>;

/** `codeToTokens`'s options without `lang`, which comes from the block: `theme` for one theme, `themes` for several. */
export type HighlightsOptions = Omit<CodeToTokensBaseOptions<string>, "lang"> & ThemeOptions;

/** `options` for highlighting `lang`, as `codeToTokens` and the live tokenizer take them. */
export const withLanguage = (options: HighlightsOptions, lang: string): CodeToTokensOptions<Theme | ThemeFamily, string> => ({ ...options, lang });

/** One language's lexer, as `@pierre/highlights/langs/<name>` exports it. */
export type HighlightsLanguage = Pierre.Language;

/** Options for `defineCodeHighlights`. */
export interface CodeHighlightsOptions {
  /**
   * `@pierre/highlights`, or a function that imports it: the live tokenizer, which re-reads only
   * the lines an edit changes. A function is called the first time a code block has a language,
   * or, with `loadLanguage`, after the first paint, so its Wasm stays off it.
   */
  highlights: Highlights | (() => Promise<Highlights>);
  /**
   * One language's lexer, for highlighting code before `highlights` loads:
   * `(name) => import(\`@pierre/highlights/langs/${name}\`)`. Each block is highlighted once its
   * language arrives (about 20 KB, not the whole module). `highlights` then loads while the browser
   * is idle, or as soon as the cursor is in code; a read-only editor never fetches it.
   */
  loadLanguage?: (name: string) => Promise<HighlightsLanguage | { default: HighlightsLanguage }>;
  /**
   * Themes and other `codeToTokens` options. By default Pierre Light and Pierre Dark in one
   * `light-dark()` color, so the page's `color-scheme` picks one and switching needs no re-highlight.
   * `{ theme: cssVariablesTheme }` colors each token with a `--editor-code-*` variable instead.
   */
  options?: HighlightsOptions;
  /**
   * The language to highlight a code block that has none in, from its code, or null to leave it
   * plain: for a box whose fences name no language, highlighted as what it looks like. The block's
   * `language` stays empty. Called again as the code changes.
   */
  guessLanguage?: (code: string) => string | null;
}
