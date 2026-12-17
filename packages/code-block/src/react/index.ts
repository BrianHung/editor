import { nodeComponents, union } from "@editor-components/core";
import { codeBlock as baseCodeBlock, type CodeBlockOptions } from "@editor-components/code-block";
import type { ComponentType } from "react";
import { CodeCaptionView } from "./caption";
import { codeBlockView } from "./view";

export { CodeBlockLabels } from "./labels";
export { type UseCodeBlock, useCodeBlock } from "./use-code-block";
export { type UseCodeLanguageMenu, type UseCodeLanguageMenuOptions, useCodeLanguageMenu } from "./use-code-language-menu";
export * as CodeBlock from "./parts";
export { CodeBlockHeader } from "./header";

/** Options for `codeBlock.views`. */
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

/** `codeBlock()` from the root entry, drawn with React (`codeBlock.views`). */
export function codeBlock(options: CodeBlockOptions & CodeBlockViewOptions = {}) {
  return union(baseCodeBlock(options), codeBlock.views(options));
}

/**
 * Code blocks drawn with a header: the language, which opens the language menu (see
 * `useCodeLanguageMenu`), Copy and Wrap; and a block's caption, showing a placeholder while empty. Pass
 * `header` to draw your own from `useCodeBlock()`, `preview` for what shows under the code, and
 * `lineNumbers` for a gutter of line numbers.
 */
codeBlock.views = ({ header, preview, lineNumbers = false }: CodeBlockViewOptions = {}) =>
  nodeComponents.of({ code_block: codeBlockView(header, preview, lineNumbers), code_caption: CodeCaptionView });
