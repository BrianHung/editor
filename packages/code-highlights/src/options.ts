/*
 * The highlighter as this package declares it: what the plugin calls of `@pierre/highlights`, in
 * types of its own, so a release of that 0.x library changes none of this package's API. The module
 * is assignable to them as it is; a change to what the plugin calls of it fails `tsc` here, not in apps.
 */

/** A color theme in Zed's format, as `@pierre/highlights/themes/<name>` exports them, or `cssVariablesTheme`. The highlighter reads it; this package only passes it on. */
export interface CodeTheme {
  readonly name: string;
  /** `"light"` or `"dark"`. */
  readonly appearance: string;
  /** Its editor colors and syntax styles. */
  readonly style: object;
  /** Colors as CSS variables: `true`, or the prefix and fallbacks of each (`cssVariablesTheme`'s). */
  readonly cssVariables?: true | object | undefined;
}

/** One language's lexer, as `@pierre/highlights/langs/<name>` exports it. */
export interface CodeLexer {
  readonly name: string;
  readonly aliases: Readonly<Record<string, number>>;
  /** The lexer's WebAssembly, as base64 or compiled. */
  readonly wasm: string | WebAssembly.Module;
}

/** How the highlighter highlights: one theme (`theme`), or several in CSS variables (`themes`, `defaultColor`). Themes go to it as they are. */
export interface HighlightsOptions {
  readonly theme?: unknown;
  readonly themes?: Readonly<Record<string, unknown>> | undefined;
  readonly defaultColor?: string | false | undefined;
}

/** `HighlightsOptions` for one language. */
export interface LanguageOptions extends HighlightsOptions {
  readonly lang: string;
}

/** A run of highlighted text in a line, at `offset` in it. */
export interface HighlightedToken {
  readonly content: string;
  readonly offset: number;
  readonly color?: string | undefined;
  /** Shiki's flags: italic 1, bold 2, underline 4, strikethrough 8. */
  readonly fontStyle?: number | undefined;
  /** Its whole style, with several themes. */
  readonly htmlStyle?: Readonly<Record<string, string>> | undefined;
}

/** Code highlighted whole: each line's tokens, and the colors around them. */
export interface HighlightedCode {
  readonly tokens: readonly (readonly HighlightedToken[])[];
  readonly fg?: string | undefined;
  readonly bg?: string | undefined;
  readonly rootStyle?: string | undefined;
}

/** A position in the live tokenizer's text, by line and UTF-16 column. */
export interface TextPosition {
  readonly line: number;
  readonly character: number;
}

/** One replacement in the live tokenizer's text. */
export interface TextEdit {
  readonly range: { readonly start: TextPosition; readonly end: TextPosition };
  readonly newText: string;
}

/**
 * A block's code, tokenized again only where an edit changes it. Declared as a class, as Pierre's
 * is, so that its constructor, whose options name Pierre's own theme types, compares with this one.
 */
export declare class LiveTokenizer {
  constructor(options: LanguageOptions & { readonly code?: string | undefined });
  /** Apply `edits`, saying which lines, as numbered after them, were tokenized again. */
  applyEdits(edits: readonly TextEdit[]): { readonly lineChanges: readonly { readonly newStartLine: number; readonly newEndLine: number }[] };
  getLineTokens(line: number): { readonly tokens: readonly HighlightedToken[] };
  /** Free its WebAssembly. */
  dispose(): void;
}

/**
 * The highlighter, `@pierre/highlights`: pass the module, `import * as highlights from "@pierre/highlights"`.
 * Declared here as what the plugin calls of it, so the module's other exports aren't this package's API.
 */
export interface CodeHighlighter {
  readonly LiveTokenizer: typeof LiveTokenizer;
  codeToTokens(code: string, options: LanguageOptions): HighlightedCode;
  isSupportedLanguage(name: string): boolean;
  isRegisteredLanguage(name: string): boolean;
}

/** `options` for highlighting `lang`, as `codeToTokens` and the live tokenizer take them. */
export const withLanguage = (options: HighlightsOptions, lang: string): LanguageOptions => ({ ...options, lang });

/** The highlighter as the module is, with the light and dark themes it brings. */
export type WithDefaultThemes = CodeHighlighter & { readonly pierreLight?: CodeTheme | undefined; readonly pierreDark?: CodeTheme | undefined };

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
  loadLanguage?: ((name: string) => Promise<CodeLexer | { default: CodeLexer }>) | undefined;
  /**
   * The colors: one theme, or a light and a dark one in one `light-dark()` color, so the page's
   * `color-scheme` picks one and switching needs no re-highlight. By default the highlighter's own
   * light and dark themes. `cssVariablesTheme` colors each token with a `--editor-code-*` variable.
   */
  theme?: CodeTheme | { light: CodeTheme; dark: CodeTheme } | undefined;
  /**
   * The language to highlight a code block that has none in, from its code, or null to leave it
   * plain: for a box whose fences name no language, highlighted as what it looks like. The block's
   * `language` stays empty. Called again as the code changes.
   */
  guessLanguage?: ((code: string) => string | null) | undefined;
}
