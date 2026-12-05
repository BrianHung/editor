import { codeLanguageMenuPlugin } from "@editor-components/code-block";
import { definePlugin, union } from "@editor-components/core";
import { defineNodeComponent } from "@editor-components/react";
import type { ComponentType } from "react";
import { codeBlockView } from "./view";

export { type CodeLanguage, type UseCodeLanguageMenu, useCodeLanguageMenu } from "./menu";
export { CodeBlockHeader, codeBlockView, type UseCodeBlock, useCodeBlock } from "./view";

/**
 * Code blocks drawn with a header: the language, which opens the language menu (see
 * `useCodeLanguageMenu`), and Copy. Pass `Header` to draw your own from `useCodeBlock()`.
 */
export function defineCodeBlockView({ Header }: { Header?: ComponentType } = {}) {
  return union(defineNodeComponent("code_block", codeBlockView(Header)), definePlugin(codeLanguageMenuPlugin()));
}
