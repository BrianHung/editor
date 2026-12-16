import type * as Pierre from "@pierre/highlights";
import type { CodeToTokensBaseOptions, CodeToTokensOptions, Theme, ThemeFamily, ThemeOptions } from "@pierre/highlights";

/**
 * The highlighter, `@pierre/highlights`: pass the module, `import * as highlights from "@pierre/highlights"`.
 * Declared here as what the plugin calls of it, so the module's other exports aren't this package's API.
 */
export interface CodeHighlighter {
  readonly LiveTokenizer: typeof Pierre.LiveTokenizer;
  readonly codeToTokens: typeof Pierre.codeToTokens;
  readonly isSupportedLanguage: (name: string) => boolean;
  readonly isRegisteredLanguage: (name: string) => boolean;
}

/** A color theme, as `@pierre/highlights` exports them (Zed's format), or `cssVariablesTheme`. */
export type CodeTheme = Theme;

/** One language's lexer, as `@pierre/highlights/langs/<name>` exports it. */
export type CodeLexer = Pierre.Language;

/** `codeToTokens`'s options without `lang`, which comes from the block: `theme` for one theme, `themes` for several. */
export type HighlightsOptions = Omit<CodeToTokensBaseOptions<string>, "lang"> & ThemeOptions;

/** `options` for highlighting `lang`, as `codeToTokens` and the live tokenizer take them. */
export const withLanguage = (options: HighlightsOptions, lang: string): CodeToTokensOptions<Theme | ThemeFamily, string> => ({ ...options, lang });

/** The highlighter as the module is, with the light and dark themes it brings. */
export type WithDefaultThemes = CodeHighlighter & { readonly pierreLight?: Theme; readonly pierreDark?: Theme };

/** Pierre's options for `theme`: one theme, or a light and a dark one in one `light-dark()` color. */
export function optionsOf(theme: CodeTheme | { light: CodeTheme; dark: CodeTheme }): HighlightsOptions {
  return "style" in theme ? { theme } : { themes: { light: theme.light, dark: theme.dark }, defaultColor: "light-dark()" };
}

/** Options for `defineCodeHighlights`. */
export interface CodeHighlightsOptions {
  /**
   * `@pierre/highlights`, or a function that imports it: the live tokenizer, which re-reads only
   * the lines an edit changes. A function is called the first time a code block has a language,
   * or, with `loadLanguage`, after the first paint, so its Wasm stays off it.
   */
  highlights: CodeHighlighter | (() => Promise<CodeHighlighter>);
  /**
   * One language's lexer, for highlighting code before `highlights` loads:
   * `(name) => import(\`@pierre/highlights/langs/${name}\`)`. Each block is highlighted once its
   * language arrives (about 20 KB, not the whole module). `highlights` then loads while the browser
   * is idle, or as soon as the cursor is in code; a read-only editor never fetches it.
   */
  loadLanguage?: (name: string) => Promise<CodeLexer | { default: CodeLexer }>;
  /**
   * The colors: one theme, or a light and a dark one in one `light-dark()` color, so the page's
   * `color-scheme` picks one and switching needs no re-highlight. By default the highlighter's own
   * light and dark themes. `cssVariablesTheme` colors each token with a `--editor-code-*` variable.
   */
  theme?: CodeTheme | { light: CodeTheme; dark: CodeTheme };
  /**
   * The language to highlight a code block that has none in, from its code, or null to leave it
   * plain: for a box whose fences name no language, highlighted as what it looks like. The block's
   * `language` stays empty. Called again as the code changes.
   */
  guessLanguage?: (code: string) => string | null;
}
