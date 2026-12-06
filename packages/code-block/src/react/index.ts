import { codeLanguageMenuPlugin } from "@editor-components/code-block";
import { definePlugin, union } from "@editor-components/core";
import { defineNodeComponent } from "@editor-components/react";
import type { ComponentType } from "react";
import { defineCodeCaptions } from "./caption";
import { codeBlockView } from "./view";

export { type CodeLanguage, type UseCodeLanguageMenu, useCodeLanguageMenu } from "./menu";
export { CodeBlockCopyButton, CodeBlockHeader, CodeBlockLanguageButton, CodeBlockWrapButton, codeBlockView, type UseCodeBlock, useCodeBlock } from "./view";

/**
 * Code blocks drawn with a header: the language, which opens the language menu (see
 * `useCodeLanguageMenu`), Copy and Wrap; and a caption field under a block that has one. Pass
 * `Header` to draw your own from `useCodeBlock()`, and `Preview` for what shows under the code (a
 * diagram from `@editor-components/mermaid/react`).
 */
export function defineCodeBlockView({ Header, Preview }: { Header?: ComponentType; Preview?: ComponentType } = {}) {
  return union(defineNodeComponent("code_block", codeBlockView(Header, Preview)), definePlugin(codeLanguageMenuPlugin()), defineCodeCaptions());
}
