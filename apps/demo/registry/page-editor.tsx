"use client";

import { defineCodeBlockView } from "@editor-components/code-block/react";
import { cssVariablesTheme, defineCodeHighlights } from "@editor-components/code-highlights";
import { type Content, type Extension, Priority, union, withPriority } from "@editor-components/core";
import { defineBasicExtension, definePlaceholder } from "@editor-components/extensions";
import { openLinkEditor } from "@editor-components/extensions/link";
import { defineTrigger } from "@editor-components/extensions/trigger";
import { defineEmoji } from "@editor-components/emoji";
import { defineMentions, type MentionsOptions } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";
import { defineFind } from "@editor-components/find";
import { defineImage, type ImageOptions } from "@editor-components/image";
import { defineImageViews } from "@editor-components/image/react";
import { Editor } from "@editor-components/react";
import { defineMath } from "@editor-components/math";
import { defineMathViews } from "@editor-components/math/react";
import { defineTable } from "@editor-components/table";
import type { Node } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import type { ReactNode } from "react";
import { BlockHandle } from "@/components/ui/block-handle";
import { CodeLanguageMenu } from "@/components/ui/code-language-menu";
import { EmojiMenu } from "@/components/ui/emoji-menu";
import { FindBar, findHighlights } from "@/components/ui/find-bar";
import { ImageControls } from "@/components/ui/image-controls";
import { cn } from "@/lib/utils";
import { BubbleToolbar } from "@/components/ui/formatting-toolbar";
import { LinkPopover } from "@/components/ui/link-popover";
import { MathEditor } from "@/components/ui/math-editor";
import { type SlashItem, SlashMenu } from "@/components/ui/slash-menu";
import { TableControls } from "@/components/ui/table-controls";

export interface PageOptions {
  placeholder?: string;
  /**
   * The menus typing opens, by character. Default `/`, `@` and `:`; leave one out when its menu comes
   * from elsewhere, as `defineAutocomplete` does.
   */
  triggers?: Record<string, string>;
  /** Options for `defineMentions`: whether a mention can be selected, what Backspace after one does. */
  mentions?: MentionsOptions;
  /** Options for `defineImage`: where pasted, dropped and chosen image files are uploaded. */
  images?: ImageOptions;
}

/** A page's extensions: every block, highlighted code with a language menu, tables, equations, images, find and replace, `:shortcode:` emoji, mentions, the `/`, `@` and `:` triggers, and a placeholder. */
export function definePage({
  placeholder = "Write, or type '/' for commands…",
  triggers = { "/": "slash", "@": "mention", ":": "emoji" },
  mentions,
  images,
}: PageOptions = {}) {
  return union(
    withPriority(defineTrigger({ chars: triggers, spaced: ["mention"] }), Priority.high),
    defineBasicExtension(),
    defineCodeBlockView(),
    // Code colors are `--editor-code-*` variables, so a style restyles code with CSS.
    defineCodeHighlights({ highlights: () => import("@pierre/highlights"), options: { theme: cssVariablesTheme } }),
    defineTable(),
    defineFind(),
    defineMath(),
    defineMathViews(),
    defineImage(images),
    defineImageViews(),
    defineEmoji(),
    defineMentions(mentions),
    defineMentionViews(),
    definePlaceholder({ text: (block) => (block.type === "heading" ? `Heading ${block.attrs.level}` : placeholder) }),
  );
}

const page = definePage();

/** The link popover's field, for the selection: a toolbar's Link button. */
export const openLink = (view: EditorView) => openLinkEditor()(view.state, view.dispatch, view);

export interface PageEditorProps {
  defaultContent?: Content;
  /** Your own extensions instead of `definePage()`. Read once. */
  extension?: Extension;
  onDocChange?: (doc: Node) => void;
  className?: string;
  /** The text's accessible name. */
  label?: string;
  /** The toolbar over selected text, instead of `BubbleToolbar`'s default row: a `<BubbleToolbar>` of your own buttons. */
  toolbar?: ReactNode;
  /** Your own `/` menu, instead of the basic blocks: `<SlashMenu items={…} />`; `null` for none, when another part opens one. */
  slashMenu?: ReactNode;
  /** The `/` menu's blocks, for the default menu; `basicBlocks` when unset. */
  slashItems?: SlashItem[];
  /** More parts inside the editor: a mention menu, an `EmojiPickerButton`. */
  children?: ReactNode;
}

/**
 * A page: the text, `/` and `:` menus, a toolbar over the selection, a handle beside each block (⌘/
 * for its menu), the link at the cursor (⌘K), and find and replace (⌘F).
 */
export function PageEditor({
  defaultContent,
  extension = page,
  onDocChange,
  className,
  label = "Page text",
  toolbar,
  slashMenu,
  slashItems,
  children,
}: PageEditorProps) {
  return (
    <Editor.Root extension={extension} defaultContent={defaultContent} onDocChange={onDocChange}>
      <Editor.Content className={cn(findHighlights, className)} aria-label={label} />
      {slashMenu === undefined ? <SlashMenu items={slashItems} /> : slashMenu}
      <BlockHandle />
      <EmojiMenu />
      {toolbar ?? <BubbleToolbar onLink={openLink} />}
      <LinkPopover />
      <MathEditor />
      <ImageControls />
      <CodeLanguageMenu />
      <TableControls />
      <FindBar />
      {children}
    </Editor.Root>
  );
}
