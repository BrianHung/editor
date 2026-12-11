import { definePlugin, type Extension } from "@editor-components/core";
import type { CodeHighlightsOptions } from "./options";
import { codeHighlightsPlugin } from "./plugin";

export type { CodeHighlightsOptions, Highlights, HighlightsLanguage, HighlightsOptions } from "./options";
export { type CodeToken, cssVariablesTheme } from "./themes";

/**
 * Highlights code blocks in their `language` with `@pierre/highlights`, as decorations: the
 * document is untouched. Each block keeps a live tokenizer that is sent only the edit, and only the
 * lines it re-tokenizes get new decorations, so typing in a long block costs about the same as in
 * a short one. A block with no language, or one Pierre has no lexer for, stays plain. Any node
 * whose spec has `code: true` is highlighted.
 */
export function defineCodeHighlights(options: CodeHighlightsOptions): Extension {
  return definePlugin(() => codeHighlightsPlugin(options));
}
