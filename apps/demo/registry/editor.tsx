"use client";

import type { Content, Extension } from "@editor-components/core";
import { Editor as Parts, usePhrase } from "@editor-components/react";
import type { Node } from "prosemirror-model";
import type { ComponentProps, ReactNode } from "react";
import { editorText } from "@/components/editor-text";
import { cn } from "@/lib/utils";
import { BlockHandle } from "@/components/ui/block-handle";
import { BubbleToolbar } from "@/components/ui/formatting-toolbar";
import { LinkPopover, openLink } from "@/components/ui/link-popover";
import { SlashMenu } from "@/components/ui/slash-menu";

/** Props for `Editor`: its extensions and first document, and the rest for the text. */
export interface EditorProps extends Omit<ComponentProps<typeof Parts.Content>, "children" | "defaultValue"> {
  /** What the editor can do: `basicSetup()`, usually, and what you add beside it. Read once, when it mounts. */
  extensions: Extension;
  /** The first document, as HTML or ProseMirror JSON. Read once. */
  defaultContent?: Content | undefined;
  /** Called with each new document. */
  onDocChange?: ((doc: Node) => void) | undefined;
  /** Parts of your own after the text, such as the controls an extension you add comes with. */
  children?: ReactNode | undefined;
}

/**
 * A rich-text editor: the text, a toolbar over the selection, a `/` menu of the block types, a
 * handle beside each block, and the link at the cursor. It does what its `extensions` give it, and
 * the menus offer what they find there. The text takes the editor's classes (`editorText`).
 */
export function Editor({ extensions, defaultContent, onDocChange, children, ...props }: EditorProps) {
  return (
    <Parts.Root extensions={[editorText, extensions]} defaultContent={defaultContent} onDocChange={onDocChange}>
      <Text {...props} />
      <BubbleToolbar onLink={openLink} />
      <SlashMenu />
      <BlockHandle />
      <LinkPopover />
      {children}
    </Parts.Root>
  );
}

/**
 * The text, "Text" to a screen reader unless labelled. Its start is the handle's gutter (`ps-10`),
 * so the handle is inside the editor wherever it is put; `ps-0` in `className` gives the room back.
 */
function Text({ "aria-label": label, className, ...props }: ComponentProps<typeof Parts.Content>) {
  const say = usePhrase();
  return <Parts.Content aria-label={label ?? say("Text")} className={cn("ps-10", className)} {...props} />;
}
