// chatgpt's copy of registry/page-editor.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
"use client";

import { type Content as DocContent, type EditorMode, type Extension, union } from "@editor-components/core";
import { Editor, usePhrase } from "@editor-components/react";
import type { BlockRange } from "@editor-components/extensions/block-actions";
import type { Palette } from "@editor-components/extensions/color";
import type { Node } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ComponentProps, type ReactNode, useMemo, useState } from "react";
import { type CommentHandler, CommentPopover } from "@/registry/styles/chatgpt/comment-composer";
import { BlockHandle } from "@/registry/styles/chatgpt/block-handle";
import { CodeLanguageMenu } from "@/registry/styles/chatgpt/code-language-menu";
import { EmbedControls } from "@/registry/styles/chatgpt/embed-controls";
import { ColumnControls } from "@/components/ui/column-controls";
import { DatePicker } from "@/registry/styles/chatgpt/date-picker";
import { EmojiMenu } from "@/registry/styles/chatgpt/emoji-menu";
import { FindBar, findHighlights } from "@/registry/styles/chatgpt/find-bar";
import { FilePicker } from "@/registry/styles/chatgpt/file-block";
import { ImageControls } from "@/registry/styles/chatgpt/image-controls";
import { PasteMenu } from "@/registry/styles/chatgpt/paste-menu";
import { cn } from "@/lib/utils";
import { BubbleToolbar } from "@/registry/styles/chatgpt/formatting-toolbar";
import { LinkPopover, type LinkSuggestion, openLink } from "@/registry/styles/chatgpt/link-popover";
import { LinkPreview } from "@/registry/styles/chatgpt/link-preview";
import { MentionMenu, type MentionSection } from "@/registry/styles/chatgpt/mention-menu";
import { MathEditor } from "@/registry/styles/chatgpt/math-editor";
import { SlashMenu } from "@/registry/styles/chatgpt/slash-menu";
import { TableControls } from "@/registry/styles/chatgpt/table-controls";
import { VideoControls } from "@/registry/styles/chatgpt/video-controls";
import { linkAddress } from "@/registry/styles/chatgpt/page-link-address";
import { pageSetup } from "@/registry/styles/chatgpt/page-extensions";

export { pageSetup, type PageOptions } from "@/registry/styles/chatgpt/page-extensions";

const defaultPage = pageSetup();

/** A block menu's Comment from a selection's: the block's text selected, then commented on. */
export const commentOnBlock = (onComment: (view: EditorView) => void) => (block: BlockRange, view: EditorView) => {
  const { doc } = view.state;
  view.dispatch(view.state.tr.setSelection(TextSelection.between(doc.resolve(block.from), doc.resolve(block.to))));
  onComment(view);
};

/** Props for `PageEditor.Root`: `Editor.Root`'s, with the page's extensions in `setup` and yours added in `extension`. */
export interface PageEditorRootProps extends Omit<ComponentProps<typeof Editor.Root>, "extension" | "defaultContent" | "onDocChange" | "mode" | "children"> {
  /**
   * The first document, as HTML or ProseMirror JSON, read on mount. HTML is parsed in the browser, so a
   * server renders the editor empty; pass JSON to render the content on the server.
   */
  defaultContent?: DocContent | undefined;
  /** The page's extensions, `pageSetup()` unless given: pass `pageSetup({ … })` to configure it, or your own set to replace it. Read once. */
  setup?: Extension | undefined;
  /** Extensions added to `setup`: comments, suggestions, phrases, keys of your own. Read once. */
  extension?: Extension | undefined;
  /** Called with each new document. */
  onDocChange?: ((doc: Node) => void) | undefined;
  /**
   * What the person may do: `"edit"` (the default), `"suggest"` (needs `suggestions` from
   * @editor-components/review in `extension`), `"comment"` (select and comment, through the
   * toolbar's `actions`) or `"view"`. Read-only modes hide the handle, the menus and the formatting.
   */
  mode?: EditorMode | undefined;
  /** The page's parts, in the order they render: a header, `PageEditor.Content`, the menus and `PageEditor.Controls`. */
  children?: ReactNode | undefined;
}

/**
 * The page's editor: `setup` (`pageSetup()` by default) and your `extension` on top. It renders only its children: lay the page out
 * with them, a `<PageHeader />` or a title of your own before `PageEditor.Content`, and the menus
 * you want after it.
 */
function Root({ setup = defaultPage, extension, ...props }: PageEditorRootProps) {
  const extensions = useMemo(() => (extension ? union(setup, extension) : setup), [setup, extension]);
  return <Editor.Root extension={extensions} {...props} />;
}

/** The page's text, "Page text" to a screen reader unless labelled, with find's matches highlighted; its slot is `editor-content`, which the content's styles read. */
function Content({ className, "aria-label": label, ...props }: ComponentProps<typeof Editor.Content>) {
  const say = usePhrase();
  return <Editor.Content aria-label={label ?? say("Page text")} className={cn(findHighlights, className)} {...props} />;
}

/** Props for `PageEditor.Controls`. */
export interface PageEditorControlsProps {
  /** Pages offered under the link field (⌘K), "Recents"; none when unset. */
  linkSuggestions?: LinkSuggestion[] | undefined;
  /** An image's, video's and embed's placements include Wide and Full width, past the text column (its `layout`). Default true. */
  mediaBreakout?: boolean | undefined;
}

/**
 * What the page's own blocks open: the link at the cursor (⌘K) and the pointer's link's address, an equation's editor, a date
 * mention's picker, the image, video and embed toolbars, a pasted link's choices, the file picker,
 * column, code language and table controls, and find and replace (⌘F).
 */
function Controls({ linkSuggestions, mediaBreakout = true }: PageEditorControlsProps) {
  return (
    <>
      <LinkPopover atCursor={false} suggestions={linkSuggestions} />
      <LinkPreview delay={400}>{linkAddress}</LinkPreview>
      <MathEditor />
      <DatePicker />
      <ImageControls breakout={mediaBreakout} />
      <VideoControls breakout={mediaBreakout} />
      <EmbedControls breakout={mediaBreakout} />
      <PasteMenu />
      <FilePicker />
      <ColumnControls />
      <CodeLanguageMenu />
      <TableControls />
      <FindBar />
    </>
  );
}

/** Props for `PageEditor`: `PageEditor.Root`'s, `PageEditor.Controls`' and the rest for the text (`PageEditor.Content`). */
export interface PageEditorProps
  extends Pick<PageEditorRootProps, "defaultContent" | "setup" | "extension" | "onDocChange" | "mode">,
    PageEditorControlsProps,
    Omit<ComponentProps<typeof Editor.Content>, "children" | "onDocChange"> {
  /**
   * What the `@` menu offers after the days: people and pages, each a section listed or searched
   * for (`MentionSection`). Only days when unset.
   */
  mentions?: MentionSection[] | undefined;
  /**
   * Comment, in the toolbar and in each block's menu (the block's text selected first), opens a box
   * under the text (`CommentPopover`), and sending calls this with the text still selected in `view`.
   * Anchor a thread to it (`comments.add` from `@editor-components/comments`).
   */
  onCommentSend?: CommentHandler | undefined;
  /**
   * Comment, in the toolbar and in each block's menu, calls this with the text selected in `view`,
   * to open a composer of your own (a thread in the margin, say) in place of the box under the text.
   * No Comment when neither this nor `onCommentSend` is set.
   */
  onComment?: ((view: EditorView) => void) | undefined;
  /** The colors the toolbar's and the block menu's Color offer. Default `palette` from color-palette. */
  palette?: Palette | undefined;
  /** More parts inside the editor: an `EmojiPickerButton`, a page outline. */
  children?: ReactNode | undefined;
}

/**
 * A page, its parts arranged as most pages have them: the text, the `/`, `@` and `:` menus, a
 * toolbar after the selection, a handle beside each block (⌘/ for its menu) and the page's
 * `Controls`. For a header, a title of your own, or menus of your own, arrange the parts:
 *
 * ```tsx
 * const setup = pageSetup({ title: "Untitled" });
 *
 * <PageEditor.Root setup={setup}>
 *   <PageHeader />
 *   <PageEditor.Content />
 *   <MyMenus />
 *   <BlockHandle />
 *   <BubbleToolbar />
 *   <PageEditor.Controls />
 * </PageEditor.Root>
 * ```
 */
function Page({
  defaultContent,
  setup,
  extension,
  onDocChange,
  mode,
  className,
  "aria-label": label,
  mentions,
  onComment,
  onCommentSend,
  palette,
  linkSuggestions,
  mediaBreakout,
  children,
  ...props
}: PageEditorProps) {
  const [commenting, setCommenting] = useState(false);
  const comment = onComment ?? (onCommentSend && (() => setCommenting(true)));
  return (
    <Root setup={setup} extension={extension} defaultContent={defaultContent} onDocChange={onDocChange} mode={mode}>
      <Content className={className} aria-label={label} {...props} />
      <SlashMenu actions palette={palette} />
      {/* Days first, then the people and pages given. */}
      <MentionMenu sections={mentions} dates />
      <BlockHandle palette={palette} onComment={comment && commentOnBlock(comment)} />
      <EmojiMenu />
      <BubbleToolbar onLink={openLink} onComment={comment} palette={palette} />
      {!onComment && onCommentSend && <CommentPopover open={commenting} onOpenChange={setCommenting} onSend={onCommentSend} />}
      <Controls linkSuggestions={linkSuggestions} mediaBreakout={mediaBreakout} />
      {children}
    </Root>
  );
}

/** The page editor, ready-made (`<PageEditor defaultContent={…} />`), and its parts. */
export const PageEditor = Object.assign(Page, { Root, Content, Controls });
