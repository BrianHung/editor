// chatgpt's copy of registry/page-code-header.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
"use client";

import { useCodeBlock } from "@editor-components/code-block/react";
import { type CodePreview, mermaid } from "@editor-components/mermaid";
import { keepFocus, useEditorView, useNodeAttributes, useNodeParts, usePhrase } from "@editor-components/react";
import type { ComponentProps } from "react";
import { BlockActionsButton } from "@/registry/styles/chatgpt/block-menu";
import { CodeBlockMenuItems } from "@/registry/styles/chatgpt/block-menu-sections";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorMenu, EditorMenuContent, EditorMenuRadioGroup, EditorMenuRadioItem, EditorMenuTrigger } from "@/registry/styles/chatgpt/editor-menu";
import { EditorTooltip } from "@/registry/styles/chatgpt/editor-tooltip";
import { CodeHeaderCopy, CodeHeaderLanguage, CodeHeaderWrap, codeHeaderButton } from "@/registry/styles/chatgpt/code-language-menu";
import { DiagramActions } from "@/registry/styles/chatgpt/diagram-viewer";
import { cn } from "@/lib/utils";

const PREVIEW_MODES = [
  { mode: "code", label: "Code", icon: EditorIcons.showCode },
  { mode: "preview", label: "Preview", icon: EditorIcons.showPreview },
  { mode: "split", label: "Split", icon: EditorIcons.showSplit },
] as const;

/** For a diagram's code block (Mermaid): show its code, its diagram, or both. */
function CodePreviewMenu() {
  const { node, getPos } = useCodeBlock();
  const action = useNodeAttributes("page-code-header-action", node).className;
  const view = useEditorView();
  const mode = mermaid.codePreviewOf(node);
  const current = PREVIEW_MODES.find((m) => m.mode === mode);
  const say = usePhrase();
  if (!current) return null;
  return (
    <EditorMenu>
      <EditorTooltip label={say("Code, preview or both")}>
        <EditorMenuTrigger aria-label={say("Show: $1", say(current.label))} className={cn(codeHeaderButton, action)} onMouseDown={keepFocus()}>
          <current.icon aria-hidden className="size-4" />
        </EditorMenuTrigger>
      </EditorTooltip>
      <EditorMenuContent align="end" finalFocus={() => view?.dom ?? true}>
        <EditorMenuRadioGroup value={mode} onValueChange={(next: CodePreview) => view && mermaid.setCodePreview(next, getPos())(view.state, view.dispatch)}>
          {PREVIEW_MODES.map((m) => (
            <EditorMenuRadioItem key={m.mode} value={m.mode} icon={<m.icon className="size-4" />}>
              {say(m.label)}
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuContent>
    </EditorMenu>
  );
}

/**
 * A code block's header: its language, which opens the language menu, and Copy, Wrap, a short
 * menu (⋯: Caption, Copy link, Duplicate, Delete) and Delete where a style shows it, shown while the block is hovered or focused.
 * A diagram's block adds Code, Preview or Split, Expand and Download. Laid out as the header's own (`display: contents`).
 * Its own buttons take the text's `page-code-header-action` classes, and Delete's wrapper `page-code-header-delete`'s.
 */
export function CodeHeader({ className, ...props }: Omit<ComponentProps<"span">, "children">) {
  const { node, editable, remove } = useCodeBlock();
  const say = usePhrase();
  const part = useNodeParts(node);
  const action = cn(codeHeaderButton, useNodeAttributes("page-code-header-action", node).className);
  return (
    <span data-slot="page-code-header" className={cn("contents", className)} {...props}>
      <CodeHeaderLanguage />
      <span {...part("code-actions")}>
        {editable && <CodePreviewMenu />}
        <DiagramActions className={action} />
        <CodeHeaderCopy />
        {editable && (
          <>
            <CodeHeaderWrap />
            <BlockActionsButton className={action} search={false}>
              <CodeBlockMenuItems />
            </BlockActionsButton>
            {/* Hidden unless a style shows it. */}
            <span {...part("page-code-header-delete")}>
              <EditorTooltip label={say("Delete")}>
                <button type="button" aria-label={say("Delete code block")} className={action} onMouseDown={keepFocus()} onClick={remove}>
                  <EditorIcons.trash aria-hidden className="size-4" />
                </button>
              </EditorTooltip>
            </span>
          </>
        )}
      </span>
    </span>
  );
}
