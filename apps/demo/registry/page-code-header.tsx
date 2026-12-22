"use client";

import { useCodeBlock } from "@editor-components/code-block/react";
import { type CodePreview, codePreviewOf, setCodePreview } from "@editor-components/mermaid";
import { keepFocus, useEditorView, usePhrase } from "@editor-components/react";
import type { ComponentProps } from "react";
import { BlockActionsButton } from "@/components/ui/block-menu";
import { CodeBlockMenuItems } from "@/components/ui/block-menu-sections";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorMenu, EditorMenuContent, EditorMenuRadioGroup, EditorMenuRadioItem, EditorMenuTrigger } from "@/components/ui/editor-menu";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { CodeHeaderCopy, CodeHeaderLanguage, CodeHeaderWrap, codeHeaderButton } from "@/components/ui/code-language-menu";
import { DiagramActions } from "@/components/ui/diagram-viewer";
import { cn } from "@/lib/utils";

const PREVIEW_MODES = [
  { mode: "code", label: "Code", icon: EditorIcons.showCode },
  { mode: "preview", label: "Preview", icon: EditorIcons.showPreview },
  { mode: "split", label: "Split", icon: EditorIcons.showSplit },
] as const;

/** For a diagram's code block (Mermaid): show its code, its diagram, or both. */
function CodePreviewMenu() {
  const { node, getPos } = useCodeBlock();
  const view = useEditorView();
  const mode = codePreviewOf(node);
  const current = PREVIEW_MODES.find((m) => m.mode === mode);
  const say = usePhrase();
  if (!current) return null;
  return (
    <EditorMenu>
      <EditorTooltip label={say("Code, preview or both")}>
        <EditorMenuTrigger aria-label={say("Show: $1", say(current.label))} className={codeHeaderButton} onMouseDown={keepFocus()}>
          <current.icon aria-hidden className="size-(--editor-icon-size)" />
        </EditorMenuTrigger>
      </EditorTooltip>
      <EditorMenuContent align="end" finalFocus={() => view?.dom ?? true}>
        <EditorMenuRadioGroup value={mode} onValueChange={(next: CodePreview) => view && setCodePreview(next, getPos())(view.state, view.dispatch)}>
          {PREVIEW_MODES.map((m) => (
            <EditorMenuRadioItem key={m.mode} value={m.mode} closeOnClick icon={<m.icon className="size-(--editor-icon-size)" />}>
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
 */
export function CodeHeader({ className, ...props }: Omit<ComponentProps<"span">, "children">) {
  const { editable, remove, getPos } = useCodeBlock();
  const say = usePhrase();
  return (
    <span data-slot="page-code-header" className={cn("contents", className)} {...props}>
      <CodeHeaderLanguage />
      <span data-slot="code-actions" className="flex">
        {editable && <CodePreviewMenu />}
        <DiagramActions className={codeHeaderButton} />
        <CodeHeaderCopy />
        {editable && (
          <>
            <CodeHeaderWrap />
            <BlockActionsButton getPos={getPos} className={codeHeaderButton}>
              <CodeBlockMenuItems />
            </BlockActionsButton>
            {/* Shown where a style sets --editor-code-delete-display. */}
            <span data-slot="code-delete">
              <EditorTooltip label={say("Delete")}>
                <button type="button" aria-label={say("Delete code block")} className={codeHeaderButton} onMouseDown={keepFocus()} onClick={remove}>
                  <EditorIcons.trash aria-hidden className="size-(--editor-icon-size)" />
                </button>
              </EditorTooltip>
            </span>
          </>
        )}
      </span>
    </span>
  );
}
