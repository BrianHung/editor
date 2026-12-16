import { defineNodeComponents } from "@editor-components/react";
import type { ComponentType } from "react";
import { CodeCaptionView } from "./caption";
import { codeBlockView } from "./view";

export { CodeBlockLabels } from "./labels";
export { type UseCodeBlock, useCodeBlock } from "./use-code-block";
export { type UseCodeLanguageMenu, type UseCodeLanguageMenuOptions, useCodeLanguageMenu } from "./use-code-language-menu";
export * as CodeBlock from "./parts";
export { CodeBlockHeader } from "./header";

/** Options for `defineCodeBlockViews`. */
export interface CodeBlockViewOptions {
  /** Your own header, drawn from `useCodeBlock()`; `CodeBlockHeader` by default. */
  header?: ComponentType | undefined;
  /** What shows under the code: a diagram from `@editor-components/mermaid/react`. */
  preview?: ComponentType | undefined;
  /**
   * A gutter of line numbers before the code (`[data-slot=code-gutter]`), shown where a style sets
   * `--editor-code-line-numbers-display` (none by default) and hidden while lines wrap.
   */
  lineNumbers?: boolean | undefined;
}

/**
 * Code blocks drawn with a header: the language, which opens the language menu (see
 * `useCodeLanguageMenu`), Copy and Wrap; and a block's caption, showing a placeholder while empty. Pass
 * `header` to draw your own from `useCodeBlock()`, `preview` for what shows under the code, and
 * `lineNumbers` for a gutter of line numbers.
 */
export function defineCodeBlockViews({ header, preview, lineNumbers = false }: CodeBlockViewOptions = {}) {
  return defineNodeComponents({ code_block: codeBlockView(header, preview, lineNumbers), code_caption: CodeCaptionView });
}
