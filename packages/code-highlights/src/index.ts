import { definePlugin, type Extension } from "@editor-components/core";
import type { CodeHighlightsOptions } from "./options";
import { codeHighlightsPlugin, Loader } from "./plugin";

export type { CodeHighlightsOptions, Highlights, HighlightsLanguage, HighlightsOptions } from "./options";
export { type CodeToken, cssVariablesTheme } from "./themes";

/**
 * Highlights code blocks in their `language` with `@pierre/highlights`, as decorations: the
 * document is untouched. An edit re-tokenizes only the blocks it touched, each block's live
 * tokenizer being sent only the edit, and only the lines it re-tokenizes get new decorations, so
 * typing costs about the same in a long block or a long page as in a short one. It reads any
 * textblock whose spec has `code: true` (code-block's `code_block`, or a code node of your own) in its
 * `language` attribute; one with no language, as `math_block` has none, or one Pierre has no lexer
 * for, stays plain. So it highlights a different set of nodes from code-block's `isCodeBlock`,
 * which is `code_block` alone: it needs no code-block package.
 */
export function defineCodeHighlights(options: CodeHighlightsOptions): Extension<never, never> {
  const loader = new Loader(options);
  return definePlugin(() => codeHighlightsPlugin(loader));
}
