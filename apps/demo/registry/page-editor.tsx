"use client";

import { defineBlockIds } from "@editor-components/block-ids";
import { defineCodeBlockView } from "@editor-components/code-block/react";
import { cssVariablesTheme, defineCodeHighlights } from "@editor-components/code-highlights";
import { defineColumns } from "@editor-components/columns";
import { pierreLanguage } from "@editor-components/code-highlights/languages";
import { type Content, type Extension, union } from "@editor-components/core";
import { defineBasicExtension, definePlaceholder } from "@editor-components/extensions";
import { openLinkEditor } from "@editor-components/extensions/link";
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
import { defineTableOfContents, isHeading } from "@editor-components/toc";
import type { Node } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import type { ReactNode } from "react";
import { BlockHandle } from "@/components/ui/block-handle";
import { CodeLanguageMenu } from "@/components/ui/code-language-menu";
import { ColumnControls } from "@/components/ui/column-controls";
import { EmojiMenu } from "@/components/ui/emoji-menu";
import { FindBar, findHighlights } from "@/components/ui/find-bar";
import { ImageControls } from "@/components/ui/image-controls";
import { cn } from "@/lib/utils";
import { BubbleToolbar } from "@/components/ui/formatting-toolbar";
import { LinkPopover } from "@/components/ui/link-popover";
import { MathEditor } from "@/components/ui/math-editor";
import { type SlashItem, SlashMenu } from "@/components/ui/slash-menu";
import { defineTableOfContentsBlock } from "@/components/ui/table-of-contents";
import { TableControls } from "@/components/ui/table-controls";

export interface PageOptions {
  placeholder?: string;
  /** Options for `defineMentions`: whether a mention can be selected, what Backspace after one does. */
  mentions?: MentionsOptions;
  /** Options for `defineImage`: where pasted, dropped and chosen image files are uploaded. */
  images?: ImageOptions;
}

/**
 * A page's extensions: every block, highlighted code with a language menu, tables, equations,
 * images, columns, a table of contents, find and replace, `:shortcode:` emoji, mentions and a placeholder. The `/`, `@` and `:` menus add their
 * own completions.
 */
export function definePage({ placeholder = "Write, or type '/' for commands…", mentions, images }: PageOptions = {}) {
  return union(
    defineBasicExtension(),
    defineCodeBlockView(),
    // Code colors are `--editor-code-*` variables, so a style restyles code with CSS.
    defineCodeHighlights({ highlights: () => import("@pierre/highlights"), language: pierreLanguage, options: { theme: cssVariablesTheme } }),
    defineTable(),
    defineFind(),
    defineMath(),
    defineMathViews(),
    defineImage(images),
    defineImageViews(),
    defineColumns(),
    defineEmoji(),
    defineMentions(mentions),
    defineMentionViews(),
    // Each heading's id, for the table of contents' links.
    defineBlockIds({ types: isHeading }),
    defineTableOfContents(),
    defineTableOfContentsBlock(),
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
      <ColumnControls />
      <CodeLanguageMenu />
      <TableControls />
      <FindBar />
      {children}
    </Editor.Root>
  );
}
