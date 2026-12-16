"use client";

import { defineBlockIds } from "@editor-components/block-ids";
import { defineBlockSelection } from "@editor-components/block-selection";
import type { CodeBlockOptions } from "@editor-components/code-block";
import { defineCodeBlockViews, useCodeBlock } from "@editor-components/code-block/react";
import { cssVariablesTheme, defineCodeHighlights } from "@editor-components/code-highlights";
import { defineColumns } from "@editor-components/columns";
import { loadLanguage } from "@editor-components/code-highlights/languages";
import { type Content as DocContent, type EditorMode, type Extension, union } from "@editor-components/core";
import type { BlockKeysOptions } from "@editor-components/extensions/block-keys";
import type { BlockquoteOptions } from "@editor-components/extensions/blockquote";
import type { HistoryOptions } from "@editor-components/extensions/history";
import { defineCallout } from "@editor-components/extensions/callout";
import { matchPalette } from "@editor-components/extensions/color";
import { definePlaceholder } from "@editor-components/extensions/placeholder";
import { defineTypography } from "@editor-components/extensions/typography";
import { defineBasicExtension } from "@editor-components/basic";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { defineMarkdownCopy, defineMarkdownPaste } from "@editor-components/markdown";
import { defineCodeBlockMarkdown } from "@editor-components/code-block/markdown";
import { defineEmbedMarkdown } from "@editor-components/embed/markdown";
import { defineColumnsMarkdown } from "@editor-components/columns/markdown";
import { defineMathMarkdown } from "@editor-components/math/markdown";
import { defineMediaMarkdown } from "@editor-components/media/markdown";
import { defineMentionsMarkdown } from "@editor-components/mentions/markdown";
import { definePageMarkdown } from "@editor-components/page/markdown";
import { defineTableMarkdown } from "@editor-components/table/markdown";
import { defineTableOfContentsMarkdown } from "@editor-components/toc/markdown";
import type { Palette } from "@editor-components/extensions/color";
import { defineEmbed, type EmbedOptions } from "@editor-components/embed";
import { defineEmbedViews } from "@editor-components/embed/react";
import { defineEmoji } from "@editor-components/emoji";
import { defineMentions, type MentionsOptions } from "@editor-components/mentions";
import { type CodePreview, codePreviewOf, defineMermaid, setCodePreview } from "@editor-components/mermaid";
import { MermaidPreview } from "@editor-components/mermaid/react";
import { defineDateMentions } from "@editor-components/mentions/dates";
import { defineDateMentionViews } from "@editor-components/mentions/react";
import { defineFind } from "@editor-components/find";
import { defineFile, defineImage, defineVideo, type MediaFileOptions } from "@editor-components/media";
import { defineImageViews, defineVideoViews } from "@editor-components/media/react";
import { Editor, keepFocus, useEditorView } from "@editor-components/react";
import { defineMath, type MathOptions } from "@editor-components/math";
import { definePageAttrs, definePageTitle } from "@editor-components/page";
import { defineMathViews } from "@editor-components/math/react";
import { defineTable } from "@editor-components/table";
import { defineTableOfContents, isHeading } from "@editor-components/toc";
import type { BlockRange } from "@editor-components/extensions/block-actions";
import type { Node } from "prosemirror-model";
import { type EditorState, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ComponentProps, type ComponentRef, forwardRef, type ReactNode, useState } from "react";
import { type CommentHandler, CommentPopover } from "@/components/comment-composer";
import { BlockHandle } from "@/components/ui/block-handle";
import { BlockActionsButton } from "@/components/ui/block-menu";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EditorMenu, EditorMenuContent, EditorMenuRadioGroup, EditorMenuRadioItem, EditorMenuTrigger } from "@/components/ui/editor-menu";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { CodeHeaderCopy, CodeHeaderLanguage, CodeHeaderWrap, CodeLanguageMenu, codeHeaderButton, lastCodeLanguage } from "@/components/ui/code-language-menu";
import { DiagramActions } from "@/components/ui/diagram-viewer";
import { EmbedControls } from "@/components/ui/embed-controls";
import { defineLastColorKey } from "@/components/ui/color-menu";
import { palette as defaultPalette } from "@/components/ui/color-palette";
import { ColumnControls } from "@/components/ui/column-controls";
import { DatePicker } from "@/components/ui/date-picker";
import { EmojiMenu } from "@/components/ui/emoji-menu";
import { FindBar, findHighlights } from "@/components/ui/find-bar";
import { defineFileBlock, FilePicker } from "@/components/ui/file-block";
import { ImageControls } from "@/components/ui/image-controls";
import { PasteMenu } from "@/components/ui/paste-menu";
import { cn } from "@/lib/utils";
import { BubbleToolbar } from "@/components/ui/formatting-toolbar";
import { LinkPopover, type LinkSuggestion, openLink } from "@/components/ui/link-popover";
import { LinkPreview, type LinkPreviewTarget } from "@/components/ui/link-preview";
import { MentionMenu, type MentionSection } from "@/components/ui/mention-menu";
import { MathEditor } from "@/components/ui/math-editor";
import { SlashMenu } from "@/components/ui/slash-menu";
import { defineTableOfContentsBlock } from "@/components/ui/table-of-contents";
import { TableControls } from "@/components/ui/table-controls";
import { VideoControls } from "@/components/ui/video-controls";
import { headingAttrsOf } from "@editor-components/extensions/heading";
import { flatListAttrsOf } from "@editor-components/extensions/flat-list";
import { linkAttrsOf } from "@editor-components/extensions/link";

export interface PageOptions {
  /** Shown in an empty paragraph; a heading shows "Heading 1" and so on. Default `"Write, or type '/' for commands…"`. */
  placeholder?: string | undefined;
  /** Options for `defineMentions`: whether a mention can be selected, what Backspace after one does. */
  mentions?: MentionsOptions | undefined;
  /** Options for `defineImage`: where pasted, dropped and chosen image files are uploaded. */
  images?: MediaFileOptions | undefined;
  /** Options for `defineVideo`: where pasted, dropped and chosen video files are uploaded. */
  videos?: MediaFileOptions | undefined;
  /**
   * Options for `defineEmbed`: the sites whose links embed (`providers`, such as Embed Providers'
   * list), and `fetchBookmark` for a bookmark's card. No site embeds when unset: a pasted link offers a bookmark.
   */
  embeds?: EmbedOptions | undefined;
  /** Ids on every block, for links to a block (Copy link); false gives only headings ids, for the table of contents. Default true. */
  blockIds?: boolean | undefined;
  /** Blocks selected as blocks: Escape, Shift-↑ and ↓, and a box dragged from the margin. Default true. */
  blockSelection?: boolean | undefined;
  /** A title as the page's first node (`definePageTitle`), with this placeholder; none when unset. */
  title?: string | undefined;
  /**
   * Options for quotes (`defineBlockquote`): `trigger`, `" ` (the default, `> ` making a toggle list)
   * or `> `; `enter`, the next block after the quote (`"leave"`, the default, a quote being one
   * block) or a new line in it until an empty one (`"continue"`).
   */
  blockquote?: BlockquoteOptions | undefined;
  /** Which lists the page has: `"nested"` (the default), lists of list items, or `"flat"`, one node per item, of any kind. */
  lists?: "nested" | "flat" | undefined;
  /** Options for code blocks (`defineCodeBlock`); a key out of one is an extension beside the page's: `leaveCodeOnTripleEnter()`. */
  codeBlock?: CodeBlockOptions | undefined;
  /** Options for equations (`defineMath`): `edit` for where their TeX is edited, `inline: false` for block equations only. */
  math?: MathOptions | undefined;
  /** Options for the page's keys (`defineBlockKeys`): `keepFirstHeading` for Backspace to leave the first block's heading one, `tabNests: false` for Tab not to nest a block in the one above (on by default). */
  blockKeys?: BlockKeysOptions | undefined;
  /** Options for undo (`defineHistory`): `group: undoGrouping.typing` for every edit but typing to undo on its own. */
  history?: HistoryOptions | undefined;
  /** The colors pasted ones become the nearest of, and copied ones are written as. Default `palette` from color-palette. */
  palette?: Palette | undefined;
}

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
  if (!current) return null;
  return (
    <EditorMenu>
      <EditorTooltip label="Code, preview or both">
        <EditorMenuTrigger aria-label={`Show: ${current.label}`} className={codeHeaderButton} onMouseDown={keepFocus()}>
          <current.icon aria-hidden className="size-4" />
        </EditorMenuTrigger>
      </EditorTooltip>
      <EditorMenuContent align="end" finalFocus={() => view?.dom ?? true}>
        <EditorMenuRadioGroup value={mode} onValueChange={(next: CodePreview) => view && setCodePreview(next, getPos())(view.state, view.dispatch)}>
          {PREVIEW_MODES.map((m) => (
            <EditorMenuRadioItem key={m.mode} value={m.mode} closeOnClick icon={<m.icon className="size-4" />}>
              {m.label}
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuContent>
    </EditorMenu>
  );
}

/**
 * A code block's header: its language, which opens the language menu, and Copy, Wrap, the
 * block's menu (⋯) and Delete where a style shows it, shown while the block is hovered or focused.
 * A diagram's block adds Code, Preview or Split, Expand and Download.
 */
function CodeHeader() {
  const { editable, remove, getPos } = useCodeBlock();
  return (
    <>
      <CodeHeaderLanguage />
      <span data-slot="code-actions" className="flex">
        {editable && <CodePreviewMenu />}
        <DiagramActions className={codeHeaderButton} />
        <CodeHeaderCopy />
        {editable && (
          <>
            <CodeHeaderWrap />
            <BlockActionsButton getPos={getPos} className={codeHeaderButton} />
            {/* Shown where a style sets --editor-code-delete-display. */}
            <span data-slot="code-delete">
              <EditorTooltip label="Delete">
                <button type="button" aria-label="Delete code block" className={codeHeaderButton} onMouseDown={keepFocus()} onClick={remove}>
                  <EditorIcons.trash aria-hidden className="size-4" />
                </button>
              </EditorTooltip>
            </span>
          </>
        )}
      </span>
    </>
  );
}

/**
 * A page's extensions: copy and paste with other apps, a page's layout and settings (full width, cover, icon, font), a title with `title`, every block, blocks selected as blocks, highlighted code with a language menu and Mermaid diagrams, Markdown pasted in and copied out, arrows as you type, tables, equations, callouts,
 * images, videos, files, embeds (a pasted link offers one, or a mention of its page with `mentions.resolveLink`), columns, a table of contents, find and replace, `:shortcode:` emoji, mentions and a placeholder;
 * ⌘⇧H applies the color picked last. The `/`, `@` and `:` menus add their own completions.
 */
export function definePage({
  placeholder = "Write, or type '/' for commands…",
  mentions,
  images,
  videos,
  embeds,
  blockIds = true,
  blockSelection = true,
  title,
  blockquote,
  codeBlock,
  blockKeys,
  math,
  palette = defaultPalette,
  // lists and history, as the basic extension takes them.
  ...basic
}: PageOptions = {}) {
  return union(
    // Colors pasted from other apps become the palette's nearest; copied, they're written out for apps without its CSS.
    defineBasicExtension({
      ...basic,
      blockquote: { ...blockquote, enter: blockquote?.enter ?? "leave" },
      // A new code block starts in the language picked last, as Notion's do.
      codeBlock: { defaultLanguage: lastCodeLanguage, ...codeBlock },
      // Tab nests a block in the one above it, a toggle, quote or list, as Notion's does.
      blockKeys: { tabNests: true, ...blockKeys },
      color: { paste: matchPalette(palette), blocks: ["paragraph", "heading"] },
      clipboard: { colors: { palette, scheme: "light" } },
    }),
    // The page's grid, which a style's --editor-page-* tokens size, and its settings on the doc.
    definePageAttrs(),
    defineCallout(),
    title === undefined ? union() : definePageTitle({ placeholder: title }),
    defineLastColorKey(),
    blockSelection ? defineBlockSelection() : union(),
    // Each block's Markdown: pasted Markdown becomes blocks, and what is copied is Markdown as plain text.
    defineExtensionsMarkdown(),
    defineCodeBlockMarkdown(),
    defineTableMarkdown(),
    defineMathMarkdown(),
    defineMediaMarkdown(),
    defineEmbedMarkdown(),
    defineColumnsMarkdown(),
    defineMentionsMarkdown({ kinds: mentions?.kinds }),
    defineTableOfContentsMarkdown(),
    definePageMarkdown(),
    defineMarkdownPaste(),
    defineMarkdownCopy(),
    // -> becomes →.
    defineTypography(),
    // Line numbers show where a style sets --editor-code-line-numbers-display.
    defineCodeBlockViews({ header: CodeHeader, preview: MermaidPreview, lineNumbers: true }),
    // A Mermaid code block draws its diagram; Mermaid loads with the first one.
    defineMermaid(),
    // Code colors are `--editor-code-*` variables, so a style restyles code with CSS.
    defineCodeHighlights({ highlights: () => import("@pierre/highlights"), loadLanguage, theme: cssVariablesTheme }),
    defineTable(),
    defineFind(),
    defineMath(math),
    defineMathViews(),
    defineImage(images),
    defineImageViews(),
    defineVideo(videos),
    defineVideoViews(),
    // Any other file pasted or dropped is a file block, after images.
    defineFile(),
    defineFileBlock(),
    // A link given to a video's picker, or pasted on its own line, can become an embed, from the sites `embeds.providers` names.
    defineEmbed(embeds),
    defineEmbedViews(),
    defineColumns(),
    defineEmoji(),
    defineMentions(mentions),
    // Dates: the @ list's days, /date, and the picker a date mention opens.
    defineDateMentions(),
    defineDateMentionViews(),
    // Each block's id, for links to it; at least each heading's, for the table of contents' links.
    defineBlockIds(blockIds ? {} : { types: isHeading }),
    defineTableOfContents(),
    defineTableOfContentsBlock(),
    // The title shows its own placeholder, and a table's cells, as in Notion, none.
    definePlaceholder({
      text: (block, state) => {
        if (block.type === "title" || state.schema.nodes[block.type]?.spec.tableRole) return null;
        return block.type === "heading" ? `Heading ${headingAttrsOf(block).level}` : (itemPlaceholder(block.type, state) ?? placeholder);
      },
    }),
  );
}

const ITEM_PLACEHOLDERS: Record<string, string> = {
  bullet: "List",
  ordered: "List",
  bullet_list: "List",
  ordered_list: "List",
  task: "To-do",
  toggle: "Toggle",
  toggle_list: "Toggle",
};

/** An empty item's own line says what it is, as Notion's: "List", "To-do", "Toggle". Null for any other line. */
function itemPlaceholder(type: string, state: EditorState): string | null {
  if (type === "checklist_item") return "To-do";
  const { $from } = state.selection;
  if ($from.depth < 2 || $from.index(-1) !== 0) return null;
  const item = $from.node(-1);
  const kind = item.type.name === "list" ? flatListAttrsOf(item).kind : item.type.name === "list_item" ? $from.node(-2).type.name : "";
  return ITEM_PLACEHOLDERS[kind] ?? null;
}

const page = definePage();

/** A block menu's Comment from a selection's: the block's text selected, then commented on. */
export const commentOnBlock = (onComment: (view: EditorView) => void) => (block: BlockRange, view: EditorView) => {
  const { doc } = view.state;
  view.dispatch(view.state.tr.setSelection(TextSelection.between(doc.resolve(block.from), doc.resolve(block.to))));
  onComment(view);
};

/** Props for `PageEditor.Root`. */
export interface PageEditorRootProps {
  /**
   * The first document, as HTML or ProseMirror JSON, read on mount. HTML is parsed in the browser, so a
   * server renders the editor empty; pass JSON to render the content on the server.
   */
  defaultContent?: DocContent | undefined;
  /** Your own extensions instead of `definePage()`. Read once. */
  extension?: Extension | undefined;
  /** Called with each new document. */
  onDocChange?: ((doc: Node) => void) | undefined;
  /**
   * What the person may do: `"edit"` (the default), `"suggest"` (needs `defineSuggestions` from
   * @editor-components/review in `extension`), `"comment"` (select and comment, through the
   * toolbar's `actions`) or `"view"`. Read-only modes hide the handle, the menus and the formatting.
   */
  mode?: EditorMode | undefined;
  /** The page's parts, in the order they render: a header, `PageEditor.Content`, the menus and `PageEditor.Controls`. */
  children?: ReactNode | undefined;
}

/**
 * The page's editor, `definePage()`'s by default. It renders only its children: lay the page out
 * with them, a `<PageHeader />` or a title of your own before `PageEditor.Content`, and the menus
 * you want after it.
 */
function Root({ extension = page, defaultContent, onDocChange, mode, children }: PageEditorRootProps) {
  return (
    <Editor.Root extension={extension} defaultContent={defaultContent} onDocChange={onDocChange} mode={mode}>
      {children}
    </Editor.Root>
  );
}

/** The page's text, "Page text" to a screen reader unless labelled, with find's matches highlighted. */
const Content = forwardRef<ComponentRef<typeof Editor.Content>, ComponentProps<typeof Editor.Content>>(function Content(
  { className, "aria-label": label = "Page text", ...props },
  ref,
) {
  return <Editor.Content ref={ref} {...props} className={cn(findHighlights, className)} aria-label={label} />;
});

/** A link's card: its address, as Notion's shows under a link the pointer rests on. */
const linkAddress = (target: LinkPreviewTarget) => target.kind === "link" && <LinkAddress href={target.href} from={target.from} />;

/** Where the link to `href` nearest `pos` starts: the card is kept per address, and the text may have moved since it was made. */
function linkNear(doc: Node, href: string, pos: number): number | null {
  let found: number | null = null;
  doc.descendants((node, at) => {
    if (
      node.isText &&
      node.marks.some((mark) => mark.type.name === "link" && linkAttrsOf(mark).href === href) &&
      (found === null || Math.abs(at - pos) < Math.abs(found - pos))
    )
      found = at;
  });
  return found;
}

/** The address, Copy and Edit, which puts the cursor in the link and opens its field (⌘K's). */
function LinkAddress({ href, from }: { href: string; from: number }) {
  const view = useEditorView();
  const [copied, setCopied] = useState(false);
  const edit = () => {
    const at = view && linkNear(view.state.doc, href, from);
    if (!view || at === null) return;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at + 1)));
    // Once this click is over: the field would take it for a press outside it, and lose its focus.
    setTimeout(() => !view.isDestroyed && openLink(view));
  };
  const button =
    "flex h-6 flex-none items-center gap-1 rounded-editor-toolbar-button px-1 text-editor-menu-muted outline-none hover:bg-editor-toolbar-hover hover:text-editor-menu-foreground focus-visible:editor-focus-ring";
  return (
    <p className="flex min-w-0 items-center gap-1 text-[var(--editor-link-preview-muted,var(--editor-menu-muted))]">
      <EditorIcons.open aria-hidden className="size-3.5 flex-none" />
      <span className="min-w-0 flex-1 truncate">{href}</span>
      <button
        type="button"
        aria-label={copied ? "Copied" : "Copy link"}
        onMouseDown={keepFocus()}
        onClick={() => void navigator.clipboard?.writeText(href).then(() => setCopied(true))}
        className={button}
      >
        {copied ? <EditorIcons.check aria-hidden className="size-3.5" /> : <EditorIcons.copy aria-hidden className="size-3.5" />}
      </button>
      <button type="button" aria-label="Edit link" onMouseDown={keepFocus()} onClick={edit} className={cn(button, "text-editor-menu-foreground")}>
        Edit
      </button>
    </p>
  );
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

export interface PageEditorProps extends Omit<PageEditorRootProps, "children">, PageEditorControlsProps {
  className?: string | undefined;
  /** The text's accessible name. "Page text" by default. */
  "aria-label"?: string | undefined;
  /**
   * What the `@` menu offers after the days: people and pages, each a section listed or searched
   * for (`MentionSection`). Only days when unset.
   */
  mentions?: MentionSection[] | undefined;
  /**
   * Comment, in the toolbar and in each block's menu (the block's text selected first), opens a box
   * under the text (`CommentPopover`), and sending calls this with the text still selected in `view`.
   * Anchor a thread to it (`addComment` from `@editor-components/comments`).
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
 * <PageEditor.Root extension={page}>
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
}: PageEditorProps) {
  const [commenting, setCommenting] = useState(false);
  const comment = onComment ?? (onCommentSend && (() => setCommenting(true)));
  return (
    <Root extension={extension} defaultContent={defaultContent} onDocChange={onDocChange} mode={mode}>
      <Content className={className} aria-label={label} />
      <SlashMenu actions palette={palette} />
      {/* Days first, then the people and pages given, as Notion's @ offers. */}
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
