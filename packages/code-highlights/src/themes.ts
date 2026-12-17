import {
  type CodeHighlightsOptions,
  type CodeLexer,
  type CodeTheme,
  type HighlightedCode,
  type HighlightsOptions,
  type LanguageOptions,
  optionsOf,
  type WithDefaultThemes,
  withLanguage,
} from "./options";

/* The themes: Pierre's two by default, or every color a `--editor-code-*` variable. */

/** What `codeToTokens` gives for one language before the live tokenizer is here. */
export type Tokens = (code: string, language: string) => HighlightedCode;

/** `@pierre/highlights/core`, as the painter calls it. */
interface HighlighterCore {
  createHighlighter(options: { readonly langs: readonly CodeLexer[]; readonly themes: readonly unknown[] }): Promise<{
    codeToTokens(code: string, options: LanguageOptions): HighlightedCode;
  }>;
}

/** Pierre's whole-block highlighter for one language, and the options it highlights with. */
export async function painter(
  name: string,
  load: NonNullable<CodeHighlightsOptions["loadLanguage"]>,
  theme: CodeHighlightsOptions["theme"],
): Promise<{ tokens: Tokens; options: HighlightsOptions }> {
  const core: HighlighterCore = await import("@pierre/highlights/core");
  const [module, options] = await Promise.all([load(name), theme ? optionsOf(theme) : pierreThemes()]);
  const language = "default" in module ? module.default : module;
  const themes = options.theme ? [options.theme] : Object.values(options.themes ?? {});
  const highlighter = await core.createHighlighter({ langs: [language], themes });
  return {
    options,
    tokens: (code, lang) => highlighter.codeToTokens(code, withLanguage(options, lang)),
  };
}

/** The default themes on their own, for highlighting before the module that has them loads. */
async function pierreThemes(): Promise<HighlightsOptions> {
  const [light, dark] = await Promise.all([import("@pierre/highlights/themes/pierre-light"), import("@pierre/highlights/themes/pierre-dark")]);
  return defaultOptions({ pierreLight: light.default, pierreDark: dark.default });
}

/** Pierre Light and Pierre Dark in one `light-dark()` color, or the CSS variables for a module without them. */
function defaultOptions({ pierreLight, pierreDark }: Pick<WithDefaultThemes, "pierreLight" | "pierreDark">): HighlightsOptions {
  if (!pierreLight || !pierreDark) return { theme: cssVariablesTheme };
  return optionsOf({ light: pierreLight, dark: pierreDark });
}

/** The options to highlight with `module`: `theme`'s, or else the module's own themes. */
export const optionsFor = (theme: CodeHighlightsOptions["theme"], module: WithDefaultThemes): HighlightsOptions =>
  theme ? optionsOf(theme) : defaultOptions(module);

/**
 * Each token's color, as the `--editor-code-*` variable it reads, and the color it falls back to
 * without one: Pierre Light's and Pierre Dark's, in `light-dark()`. `text` is code no token matched.
 */
const codeTokens = {
  text: "currentColor",
  comment: "#737373",
  keyword: "light-dark(#d32a61, #ff678d)",
  operator: "#08c0ef",
  punctuation: "#636363",
  string: "light-dark(#199f43, #5ecc71)",
  regex: "light-dark(#17a5af, #64d1db)",
  number: "light-dark(#1ca1c7, #68cdf2)",
  constant: "light-dark(#d5a910, #ffd452)",
  function: "light-dark(#693acf, #9d6afb)",
  type: "light-dark(#a631be, #d568ea)",
  // A class where one is named or made (`class Foo`, `new Foo`): a type's color unless a style tells them
  // apart, as Prism colors these and leaves other names (`Math`, `x: Foo`) plain.
  class: "var(--editor-code-type, light-dark(#a631be, #d568ea))",
  variable: "light-dark(#d47628, #ffa359)",
  property: "light-dark(#d47628, #ffa359)",
  attribute: "light-dark(#18a46c, #60d199)",
  tag: "light-dark(#d5512f, #ff855e)",
} as const;

/** A token in `codeTokens`. */
export type CodeToken = keyof typeof codeTokens;

// Pierre's scopes to tokens. A dotted scope not listed takes its parent's (`keyword.control`, `keyword`);
// the rest are listed as `text`, since Pierre gives an unlisted one `--editor-code-foreground`.
type Scope = CodeToken | { color: CodeToken; font_style?: string | undefined; font_weight?: number | undefined };
const scopes: [scope: string, token: Scope][] = [
  ["attribute", "attribute"],
  ["boolean", "number"],
  ["comment", "comment"],
  ["constant", "constant"],
  ["constructor", "type"],
  ["diff.minus", "keyword"],
  ["diff.plus", "string"],
  ["embedded", "text"],
  ["emphasis", { color: "text", font_style: "italic" }],
  ["emphasis.strong", { color: "text", font_weight: 700 }],
  ["emphasis.strong.italic", { color: "text", font_style: "italic", font_weight: 700 }],
  ["enum", "type"],
  ["function", "function"],
  ["hint", "comment"],
  ["keyword", "keyword"],
  ["keyword.operator", "operator"],
  ["label", "constant"],
  ["link_text", "text"],
  ["link_uri", "string"],
  ["markup", "text"],
  ["namespace", "type"],
  ["number", "number"],
  ["operator", "operator"],
  ["predictive", "comment"],
  ["preproc", "keyword"],
  ["primary", "text"],
  ["property", "property"],
  ["punctuation", "punctuation"],
  ["selector", "tag"],
  ["string", "string"],
  ["string.escape", "regex"],
  ["string.regex", "regex"],
  ["string.special.symbol", "constant"],
  ["tag", "tag"],
  ["tag.component.jsx", "type"],
  ["text", "text"],
  ["title", { color: "keyword", font_weight: 700 }],
  ["type", "type"],
  ["type.class", "class"],
  ["variable", "variable"],
  ["variable.special", "keyword"],
  ["variant", "constant"],
];

/**
 * A theme whose every color is a CSS variable, `var(--editor-code-keyword, …)`, falling back to
 * `codeTokens`. Set the variables on any ancestor of the editor to restyle its code, per editor or
 * per color scheme, with no re-highlight.
 */
export const cssVariablesTheme: CodeTheme = {
  name: "Editor code tokens",
  appearance: "light",
  cssVariables: { prefix: "--editor-code-", defaults: codeTokens },
  // Code that no scope matched reads `text`; `background` is the code block's own token.
  style: {
    foreground: "text",
    background: "background",
    syntax: Object.fromEntries(scopes.map(([scope, token]) => [scope, typeof token === "string" ? { color: token } : token])),
  },
};
