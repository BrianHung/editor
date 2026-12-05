"use client";

import { type Content, type Extension, Priority, union, withPriority } from "@editor-components/core";
import { defineBasicExtension, definePlaceholder } from "@editor-components/extensions";
import { defineTrigger } from "@editor-components/extensions/trigger";
import { Editor, useEditor } from "editor-components";
import type { Node } from "prosemirror-model";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { EditorContent } from "@/components/ui/editor-content";
import { BubbleToolbar } from "@/components/ui/formatting-toolbar";
import { SlashMenu } from "@/components/ui/slash-menu";

/** A page's extensions: every block with Notion's keys, the `/` menu's trigger, and a placeholder. */
export function definePage({ placeholder = "Write, or type '/' for commands…" }: { placeholder?: string } = {}) {
  return union(
    withPriority(defineTrigger({ chars: { "/": "slash", "@": "mention" }, spaced: ["mention"] }), Priority.high),
    defineBasicExtension(),
    definePlaceholder({ text: (block) => (block.type === "heading" ? `Heading ${block.attrs.level}` : placeholder) }),
  );
}

const page = definePage();

export interface PageEditorProps {
  defaultContent?: Content;
  /** Your own extensions instead of `definePage()`. Made once. */
  extension?: Extension;
  onDocChange?: (doc: Node) => void;
  className?: string;
  /** The text's accessible name. */
  label?: string;
  /** More parts inside the editor: a mention menu, your own toolbar. */
  children?: ReactNode;
}

/** A Notion-like page: the text, a `/` menu, and a toolbar over the selection. */
export function PageEditor({ defaultContent, extension = page, onDocChange, className, label = "Page text", children }: PageEditorProps) {
  const editor = useEditor({ extension, defaultContent });
  return (
    <Editor.Root editor={editor} onDocChange={onDocChange}>
      <EditorContent className={cn("px-(--page-padding,0)", className)} aria-label={label} />
      <SlashMenu />
      <BubbleToolbar />
      {children}
    </Editor.Root>
  );
}
