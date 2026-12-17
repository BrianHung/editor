import { defineBlockIds } from "@editor-components/block-ids";
import { defineBlockSelection } from "@editor-components/block-selection";
import type { CodeBlockOptions } from "@editor-components/code-block";
import { defineCodeBlockViews } from "@editor-components/code-block/react";
import { cssVariablesTheme, defineCodeHighlights } from "@editor-components/code-highlights";
import { defineColumns } from "@editor-components/columns";
import { loadLanguage } from "@editor-components/code-highlights/languages";
import { union } from "@editor-components/core";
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
import { defineMermaid } from "@editor-components/mermaid";
import { MermaidPreview } from "@editor-components/mermaid/react";
import { defineDateMentions } from "@editor-components/mentions/dates";
import { defineDateMentionViews } from "@editor-components/mentions/react";
import { defineFind } from "@editor-components/find";
import { defineFile, defineImage, defineVideo, type MediaFileOptions } from "@editor-components/media";
import { defineImageViews, defineVideoViews } from "@editor-components/media/react";
import { defineMath, type MathOptions } from "@editor-components/math";
import { definePageAttrs, definePageTitle } from "@editor-components/page";
import { defineMathViews } from "@editor-components/math/react";
import { defineTable } from "@editor-components/table";
import { defineTableOfContents, isHeading } from "@editor-components/toc";
import type { EditorState } from "prosemirror-state";
import { lastCodeLanguage } from "@/components/ui/code-language-menu";
import { defineLastColorKey } from "@/components/ui/color-menu";
import { palette as defaultPalette } from "@/components/ui/color-palette";
import { defineFileBlock } from "@/components/ui/file-block";
import { defineTableOfContentsBlock } from "@/components/ui/table-of-contents";
import { headingAttrsOf } from "@editor-components/extensions/heading";
import { flatListAttrsOf } from "@editor-components/extensions/flat-list";
import { CodeHeader } from "./page-code-header";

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
