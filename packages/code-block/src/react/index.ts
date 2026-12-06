import { codeLanguageMenuPlugin } from "@editor-components/code-block";
import { definePlugin, union } from "@editor-components/core";
import { defineNodeComponent } from "@editor-components/react";
import type { ComponentType } from "react";
import { defineCodeCaptions } from "./caption";
import { codeBlockView } from "./view";

export { type CodeLanguage, type UseCodeLanguageMenu, useCodeLanguageMenu } from "./menu";
export { CodeBlockCopyButton, CodeBlockHeader, CodeBlockLanguageButton, CodeBlockWrapButton, codeBlockView, type UseCodeBlock, useCodeBlock } from "./view";

/** Options for `defineCodeBlockViews`. */
export interface CodeBlockViewOptions {
  /** Your own header, drawn from `useCodeBlock()`; `CodeBlockHeader` by default. */
  Header?: ComponentType;
  /** What shows under the code: a diagram from `@editor-components/mermaid/react`. */
  Preview?: ComponentType;
  /**
   * A gutter of line numbers before the code (`[data-slot=code-gutter]`), shown where a style sets
   * `--editor-code-line-numbers-display` (none by default) and hidden while lines wrap.
   */
  lineNumbers?: boolean;
}

/**
 * Code blocks drawn with a header: the language, which opens the language menu (see
 * `useCodeLanguageMenu`), Copy and Wrap; and a caption field under a block that has one. Pass
 * `Header` to draw your own from `useCodeBlock()`, `Preview` for what shows under the code, and
 * `lineNumbers` for a gutter of line numbers.
 */
export function defineCodeBlockViews({ Header, Preview, lineNumbers = false }: CodeBlockViewOptions = {}) {
  return union(defineNodeComponent("code_block", codeBlockView(Header, Preview, lineNumbers)), definePlugin(codeLanguageMenuPlugin()), defineCodeCaptions());
}
