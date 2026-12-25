import type { Extension } from "@editor-components/core";
import { codeBlock as baseCodeBlock, type CodeBlockOptions } from "@editor-components/code-block";
import type { ComponentType } from "react";
import { CodeCaptionView, codeBlockView } from "./view";
import { nodeComponents } from "@editor-components/core/binding";

/** Options for `codeBlock.views`. */
export interface CodeBlockViewsOptions {
  /** Your own header, drawn from `useCodeBlock()`; `CodeBlockHeader` by default. */
  header?: ComponentType | undefined;
  /** What shows under the code: a diagram from `@editor-components/mermaid/react`. */
  preview?: ComponentType | undefined;
  /**
   * A gutter of line numbers before the code (`[data-slot=code-gutter]`), hidden unless a
   * style shows it, and while lines wrap.
   */
  lineNumbers?: boolean | undefined;
}

/** `codeBlock()` from the root entry, drawn with React (`codeBlock.views`). */
export function codeBlock(options: CodeBlockOptions & CodeBlockViewsOptions = {}): Extension {
  return [baseCodeBlock(options), codeBlock.views(options)];
}

/**
 * Code blocks drawn with a header: the language, which opens the language menu (`usePopup(codeBlock.languageMenu)`),
 * Copy and Wrap; and a block's caption, showing a placeholder while empty. Pass
 * `header` to draw your own from `useCodeBlock()`, `preview` for what shows under the code, and
 * `lineNumbers` for a gutter of line numbers.
 */
codeBlock.views = ({ header, preview, lineNumbers = false }: CodeBlockViewsOptions = {}) =>
  nodeComponents.of({ code_block: codeBlockView(header, preview, lineNumbers), code_caption: CodeCaptionView });

/** The language menu as a popup, `codeBlock.languageMenu` from the root entry: `usePopup(codeBlock.languageMenu)`. */
codeBlock.languageMenu = baseCodeBlock.languageMenu;
