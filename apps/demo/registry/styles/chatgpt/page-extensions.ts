// chatgpt's copy of registry/page-extensions.ts, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
import { blockIds } from "@editor-components/block-ids";
import { blockSelection } from "@editor-components/block-selection";
import type { CodeBlockOptions } from "@editor-components/code-block";
import { codeBlock } from "@editor-components/code-block/react";
import { cssVariablesTheme, codeHighlights } from "@editor-components/code-highlights";
import { columns } from "@editor-components/columns";
import { loadLanguage } from "@editor-components/code-highlights/languages";
import { phrase, union } from "@editor-components/core";
import { baseKeymap } from "@editor-components/extensions/base-keymap";
import { blockActions } from "@editor-components/extensions/block-actions";
import { type BlockKeysOptions, blockKeys } from "@editor-components/extensions/block-keys";
import { type BlockquoteOptions, blockquote } from "@editor-components/extensions/blockquote";
import { bold } from "@editor-components/extensions/bold";
import { callout } from "@editor-components/extensions/callout";
import { checklist } from "@editor-components/extensions/checklist";
import { clickBelow } from "@editor-components/extensions/click-below";
import { clipboard } from "@editor-components/extensions/clipboard";
import { code } from "@editor-components/extensions/code";
import { color } from "@editor-components/extensions/color";
import { compositionSpan } from "@editor-components/extensions/composition-span";
import { doc } from "@editor-components/extensions/doc";
import { dropIndicator } from "@editor-components/extensions/drop-indicator";
import { gapCursor } from "@editor-components/extensions/gap-cursor";
import { hardBreak } from "@editor-components/extensions/hard-break";
import { heading } from "@editor-components/extensions/heading";
import { history, type HistoryOptions } from "@editor-components/extensions/history";
import { horizontalRule } from "@editor-components/extensions/horizontal-rule";
import { inactiveSelection } from "@editor-components/extensions/inactive-selection";
import { italic } from "@editor-components/extensions/italic";
import { link } from "@editor-components/extensions/link";
import { list } from "@editor-components/extensions/list";
import { paragraph } from "@editor-components/extensions/paragraph";
import { placeholder } from "@editor-components/extensions/placeholder";
import { selectionSync } from "@editor-components/extensions/selection-sync";
import { strike } from "@editor-components/extensions/strike";
import { subscript } from "@editor-components/extensions/subscript";
import { superscript } from "@editor-components/extensions/superscript";
import { collapsibleHeading } from "@editor-components/extensions/collapsible-heading";
import { collapsibleList } from "@editor-components/extensions/collapsible-list";
import { typography } from "@editor-components/extensions/typography";
import { underline } from "@editor-components/extensions/underline";
import { markdownCopy, markdownPaste } from "@editor-components/markdown";
import type { Palette } from "@editor-components/extensions/color";
import type { EmbedOptions } from "@editor-components/embed";
import { embed } from "@editor-components/embed/react";
import { emoji } from "@editor-components/emoji";
import { mentions, type MentionsOptions } from "@editor-components/mentions";
import { mermaid } from "@editor-components/mermaid";
import { MermaidPreview } from "@editor-components/mermaid/react";
import { dateMentions } from "@editor-components/mentions/react";
import { find } from "@editor-components/find";
import { file, type MediaFileOptions } from "@editor-components/media";
import { image, video } from "@editor-components/media/react";
import type { MathOptions } from "@editor-components/math";
import { pageAttrs, pageTitle } from "@editor-components/page";
import { math } from "@editor-components/math/react";
import { table } from "@editor-components/table";
import { tableOfContents } from "@editor-components/table-of-contents";
import type { EditorState } from "prosemirror-state";
import { lastCodeLanguage } from "@/registry/styles/chatgpt/code-language-menu";
import { lastColorKey } from "@/registry/styles/chatgpt/color-menu";
import { palette as defaultPalette } from "@/components/ui/color-palette";
import { fileBlock } from "@/registry/styles/chatgpt/file-block";
import { tableOfContentsBlock } from "@/registry/styles/chatgpt/table-of-contents";
import { flatList } from "@editor-components/extensions/flat-list";
import { CodeHeader } from "@/registry/styles/chatgpt/page-code-header";
import { editorText } from "@/registry/styles/chatgpt/editor-text";

export interface PageOptions {
  /** Shown in an empty paragraph; a heading shows "Heading 1" and so on. Default `"Write, or type '/' for commands…"`. */
  placeholder?: string | undefined;
  /** Options for `mentions`: whether a mention can be selected, what Backspace after one does. */
  mentions?: MentionsOptions | undefined;
  /** Options for `image`: where pasted, dropped and chosen image files are uploaded. */
  images?: MediaFileOptions | undefined;
  /** Options for `video`: where pasted, dropped and chosen video files are uploaded. */
  videos?: MediaFileOptions | undefined;
  /**
   * Options for `embed`: the sites whose links embed (`providers`, such as Embed Providers'
   * list), and `fetchBookmark` for a bookmark's card. No site embeds when unset: a pasted link offers a bookmark.
   */
  embeds?: EmbedOptions | undefined;
  /** Ids on every block, for links to a block (Copy link); false gives only headings ids, for the table of contents. Default true. */
  blockIds?: boolean | undefined;
  /** Blocks selected as blocks: Escape, Shift-↑ and ↓, and a box dragged from the margin. Default true. */
  blockSelection?: boolean | undefined;
  /** A title as the page's first node (`pageTitle`), with this placeholder; none when unset. */
  title?: string | undefined;
  /**
   * Options for quotes (`blockquote`): `trigger`, `" ` (the default, `> ` making a toggle list)
   * or `> `; `enter`, the next block after the quote (`"exit"`, the default, a quote being one
   * block) or a new line in it until an empty one (`"continue"`).
   */
  blockquote?: BlockquoteOptions | undefined;
  /** Which lists the page has: `"nested"` (the default), lists of list items, or `"flat"`, one node per item, of any kind. */
  lists?: "nested" | "flat" | undefined;
  /** Options for code blocks (`codeBlock`); a key out of one is an extension beside the page's: `exitCodeOnTripleEnter()`. */
  codeBlock?: CodeBlockOptions | undefined;
  /** Options for equations (`math`): `edit` for where their TeX is edited, `inline: false` for block equations only. */
  math?: MathOptions | undefined;
  /** Options for the page's keys (`blockKeys`): `keepFirstHeading` for Backspace to leave the first block's heading one, `tabNests: false` for Tab not to nest a block in the one above (on by default). */
  blockKeys?: BlockKeysOptions | undefined;
  /** Options for undo (`history`): `split: history.split.typing` for every edit but typing to undo on its own. */
  history?: HistoryOptions | undefined;
  /** The colors pasted ones become the nearest of, and copied ones are written as. Default `palette` from color-palette. */
  palette?: Palette | undefined;
}

/**
 * A page's extensions: copy and paste with other apps, a page's layout and settings (full width, cover, icon, font), a title with `title`, every block, blocks selected as blocks, highlighted code with a language menu and Mermaid diagrams, Markdown pasted in and copied out, arrows as you type, tables, equations, callouts,
 * images, videos, files, embeds (a pasted link offers one, or a mention of its page with `mentions.resolveLink`), columns, a table of contents, find and replace, `:shortcode:` emoji, mentions and a placeholder;
 * ⌘⇧H applies the color picked last. The `/`, `@` and `:` menus add their own completions.
 */
export function pageSetup({
  placeholder: placeholderText = "Write, or type '/' for commands…",
  mentions: mentionOptions,
  images,
  videos,
  embeds,
  blockIds: idsOnEveryBlock = true,
  blockSelection: selectsBlocks = true,
  title,
  blockquote: quoteOptions,
  lists = "nested",
  codeBlock: codeBlockOptions,
  blockKeys: blockKeysOptions,
  math: mathOptions,
  history: historyOptions,
  palette = defaultPalette,
}: PageOptions = {}) {
  const quote = { trigger: '"', enter: "exit", ...quoteOptions } satisfies BlockquoteOptions;
  // `> ` makes a toggle list, unless it makes a quote.
  const toggleTrigger = quote.trigger === ">" ? null : ">";
  return union(
    // The text's classes (editor-text.ts), then basicSetup's features, in its order, with the page's options.
    editorText,
    union(doc(), paragraph(), heading()),
    lists === "flat" ? flatList({ toggleTrigger }) : union(list(), collapsibleList({ trigger: toggleTrigger }), checklist()),
    collapsibleHeading(),
    blockquote(quote),
    // A new code block starts in the language picked last. Line numbers are hidden
    // unless a style shows them.
    codeBlock({ defaultLanguage: lastCodeLanguage, ...codeBlockOptions, header: CodeHeader, preview: MermaidPreview, lineNumbers: true }),
    union(horizontalRule(), hardBreak()),
    union(bold(), italic(), underline(), strike(), code(), subscript(), superscript()),
    // Colors pasted from other apps become the palette's nearest; copied, they're written out for apps without its CSS.
    color({ paste: color.matchPalette(palette), types: ["paragraph", "heading"] }),
    link(),
    clipboard({ colors: { palette, scheme: "light" } }),
    history(historyOptions),
    selectionSync(),
    // Tab nests a block in the one above it, a toggle, quote or list.
    blockKeys({ tabNests: true, ...blockKeysOptions }),
    union(blockActions(), inactiveSelection(), compositionSpan(), gapCursor(), dropIndicator(), clickBelow(), baseKeymap()),
    // The page's grid, which --editor-page-content-width, -wide-width and -gutter size, and its settings on the doc.
    pageAttrs(),
    callout(),
    title === undefined ? union() : pageTitle({ placeholder: title }),
    lastColorKey(),
    selectsBlocks ? blockSelection() : union(),
    // Pasted Markdown becomes blocks, by each block's own rules, and what is copied is Markdown as plain text.
    markdownPaste(),
    markdownCopy(),
    // -> becomes →.
    typography(),
    // A Mermaid code block draws its diagram; Mermaid loads with the first one.
    mermaid(),
    // Code colors are `--editor-code-<token>` variables, so a style restyles code with CSS.
    codeHighlights({ highlighter: () => import("@pierre/highlights"), loadLanguage, theme: cssVariablesTheme }),
    table(),
    find(),
    math(mathOptions),
    image(images),
    video(videos),
    // Any other file pasted or dropped is a file block, after images.
    file(),
    fileBlock(),
    // A link given to a video's picker, or pasted on its own line, can become an embed, from the sites `embeds.providers` names.
    embed(embeds),
    columns(),
    emoji(),
    mentions(mentionOptions),
    // Dates: the @ list's days, /date, and the picker a date mention opens.
    dateMentions(),
    // Each block's id, for links to it; at least each heading's, for the table of contents' links.
    blockIds(idsOnEveryBlock ? {} : { types: tableOfContents.isHeading }),
    tableOfContents(),
    tableOfContentsBlock(),
    pagePlaceholder(placeholderText),
  );
}

/** `text` in an empty paragraph, in the editor's words; the title shows its own, a table's cells none. */
const pagePlaceholder = (text: string) =>
  placeholder({
    text: (block, state) => {
      if (block.type === "title" || state.schema.nodes[block.type]?.spec.tableRole) return null;
      if (block.type === "heading") return phrase(state, `Heading ${heading.attrsOf(block).level}`);
      return phrase(state, itemPlaceholder(block.type, state) ?? text);
    },
  });

const ITEM_PLACEHOLDERS: Record<string, string> = {
  bullet: "List",
  ordered: "List",
  bullet_list: "List",
  ordered_list: "List",
  task: "To-do",
  toggle: "Toggle",
  toggle_list: "Toggle",
};

/** An empty item's own line says what it is: "List", "To-do", "Toggle". Null for any other line. */
function itemPlaceholder(type: string, state: EditorState): string | null {
  if (type === "checklist_item") return "To-do";
  const { $from } = state.selection;
  if ($from.depth < 2 || $from.index(-1) !== 0) return null;
  const item = $from.node(-1);
  const kind = item.type.name === "list" ? flatList.attrsOf(item).kind : item.type.name === "list_item" ? $from.node(-2).type.name : "";
  return ITEM_PLACEHOLDERS[kind] ?? null;
}
