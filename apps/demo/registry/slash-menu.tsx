"use client";

import { insertHorizontalRule } from "@editor-components/extensions/horizontal-rule";
import { type CompletionResult, type CompletionSource, completionSources, type Option } from "@editor-components/autocomplete";
import { useExtension } from "@editor-components/react";
import { insertEmbed } from "@editor-components/embed";
import { insertColumns } from "@editor-components/columns";
import { insertMedia } from "@editor-components/media";
import { insertMathBlock, insertMathInline } from "@editor-components/math";
import { insertDateMention } from "@editor-components/mentions/dates";
import { insertTable } from "@editor-components/table";
import { insertTableOfContents } from "@editor-components/toc";
import type { Command } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, useMemo } from "react";
import { type EditorIcon, EditorIcons } from "@/components/ui/editor-icons";
import { AutocompleteMenu, type MenuCompletion, MenuLabel } from "@/components/ui/autocomplete-menu";
import { BLOCKS } from "@/components/ui/block-types";

export interface SlashItem {
  label: string;
  /** The heading it is listed under: "Headings", "Lists". Groups show in the order their first item comes. */
  group: string;
  description?: string;
  /** The keys that do the same, as ProseMirror writes them (`Mod-Alt-1`); shown as ⌘⌥1 where a style shows shortcuts. */
  shortcut?: string;
  /** What typed at a line's start makes it (`##`, `-`, `[]`), shown at the row's end as Notion does, to teach it. */
  markdown?: string;
  /** An icon from `EditorIcons`, or any component that takes a `className`. */
  icon: EditorIcon;
  /** Other words it is found by. */
  keywords?: string;
  /** What it does: any ProseMirror command. A block's goes through `turnInto`, so it works from a list item or quote too. */
  command: Command;
  /** The node it makes; the item shows only when the editor's schema has it. */
  node?: string;
}

/**
 * A kind of block from `BLOCKS`, as / menu items: its command, icon and node, with how the menu lists
 * it. One item for each block of the label (a list's nested and flat kinds), the schema's showing.
 */
export const blockItems = (label: string, item: Pick<SlashItem, "group" | "shortcut" | "markdown" | "description" | "keywords">): SlashItem[] => {
  const blocks = BLOCKS.filter((c) => c.label === label);
  if (!blocks.length) throw new Error(`"${label}" isn't a block in BLOCKS.`);
  return blocks.map(({ icon, command, node }) => {
    if (!icon) throw new Error(`"${label}" has no icon in BLOCKS.`);
    return { label, icon, command, node, ...item };
  });
};

/**
 * The basic blocks, as Notion's `/` menu has them: text, headings and toggle headings, lists, to-dos and
 * toggle lists, quote, code, callout, divider, equations, a date, a table, an image, a video, a file, an
 * embed, columns and a table of contents. Each block Markdown makes shows that Markdown, for a page
 * whose quotes are typed `" ` (the default) and toggle lists `> `.
 */
export const basicBlocks: SlashItem[] = [
  ...blockItems("Text", { group: "Headings", shortcut: "Mod-Alt-0", description: "Just start writing with plain text.", keywords: "paragraph" }),
  ...blockItems("Heading 1", { group: "Headings", shortcut: "Mod-Alt-1", markdown: "#", description: "Big section heading.", keywords: "h1 title" }),
  ...blockItems("Heading 2", { group: "Headings", shortcut: "Mod-Alt-2", markdown: "##", description: "Medium section heading.", keywords: "h2 subtitle" }),
  ...blockItems("Heading 3", { group: "Headings", shortcut: "Mod-Alt-3", markdown: "###", description: "Small section heading.", keywords: "h3" }),
  ...blockItems("Heading 4", { group: "Headings", shortcut: "Mod-Alt-4", markdown: "####", description: "The smallest section heading.", keywords: "h4" }),
  ...blockItems("Toggle heading 1", {
    group: "Headings",
    markdown: "# >",
    description: "Hide content inside a large heading.",
    keywords: "h1 collapse expand fold",
  }),
  ...blockItems("Toggle heading 2", {
    group: "Headings",
    markdown: "## >",
    description: "Hide content inside a medium heading.",
    keywords: "h2 collapse expand fold",
  }),
  ...blockItems("Toggle heading 3", {
    group: "Headings",
    markdown: "### >",
    description: "Hide content inside a small heading.",
    keywords: "h3 collapse expand fold",
  }),
  ...blockItems("Bulleted list", {
    group: "Lists",
    shortcut: "Mod-Shift-8",
    markdown: "-",
    description: "Create a simple bulleted list.",
    keywords: "ul unordered",
  }),
  ...blockItems("Numbered list", {
    group: "Lists",
    shortcut: "Mod-Shift-7",
    markdown: "1.",
    description: "Create a list with numbering.",
    keywords: "ol ordered",
  }),
  ...blockItems("To-do list", { group: "Lists", markdown: "[]", description: "Track tasks with a to-do list.", keywords: "todo checkbox task" }),
  ...blockItems("Toggle list", { group: "Lists", markdown: ">", description: "Toggles can hide and show content inside.", keywords: "collapse expand fold" }),
  ...blockItems("Quote", { group: "Blocks", shortcut: "Mod-Shift-9", markdown: '"', description: "Capture a quote.", keywords: "blockquote" }),
  ...blockItems("Code", { group: "Blocks", shortcut: "Mod-Alt-c", markdown: "```", description: "Capture a code snippet.", keywords: "codeblock pre" }),
  ...blockItems("Callout", { group: "Blocks", description: "Make writing stand out.", keywords: "note aside" }),
  {
    label: "Divider",
    group: "Blocks",
    markdown: "---",
    description: "Visually divide blocks.",
    icon: EditorIcons.divider,
    keywords: "hr rule line",
    command: insertHorizontalRule(),
    node: "horizontal_rule",
  },
  {
    label: "Block equation",
    group: "Math",
    markdown: "$$",
    description: "Display a standalone equation.",
    icon: EditorIcons.mathBlock,
    keywords: "math tex latex katex",
    command: insertMathBlock(),
    node: "math_block",
  },
  {
    label: "Inline equation",
    group: "Math",
    shortcut: "Mod-Alt-e",
    description: "Insert an equation in a line.",
    icon: EditorIcons.mathInline,
    keywords: "math tex latex katex",
    command: insertMathInline(),
    node: "math_inline",
  },
  {
    label: "Date",
    group: "Inline",
    description: "Insert today's date, then pick another.",
    icon: EditorIcons.date,
    keywords: "today calendar day mention reminder",
    command: insertDateMention({ open: true }),
    node: "mention",
  },
  {
    label: "Table",
    group: "Blocks",
    description: "Add a simple table.",
    icon: EditorIcons.table,
    keywords: "grid",
    command: insertTable({ rows: 3, columns: 3 }),
    node: "table",
  },
  {
    label: "Image",
    group: "Media",
    description: "Upload or embed with a link.",
    icon: EditorIcons.image,
    keywords: "picture photo img figure",
    command: insertMedia("image"),
    node: "image",
  },
  {
    label: "Video",
    group: "Media",
    description: "Upload, or embed from YouTube or Vimeo.",
    icon: EditorIcons.videoEmbed,
    keywords: "movie film clip mp4 player",
    command: insertMedia("video"),
    node: "video",
  },
  {
    label: "File",
    group: "Media",
    description: "Upload or embed with a link.",
    icon: EditorIcons.file,
    keywords: "attachment upload pdf document download",
    command: insertMedia("file"),
    node: "file",
  },
  {
    label: "Embed",
    group: "Media",
    description: "Embed a page from a link.",
    icon: EditorIcons.embed,
    keywords: "iframe video youtube vimeo loom figma codepen maps spotify tweet x",
    command: insertEmbed(),
    node: "embed",
  },
  ...[2, 3, 4, 5].map(
    (count): SlashItem => ({
      label: `${count} columns`,
      group: "Layout",
      description: `Create ${count} columns of blocks.`,
      icon: count === 2 ? EditorIcons.columns2 : EditorIcons.columns3,
      keywords: "columns layout side",
      command: insertColumns(count),
      node: "column_list",
    }),
  ),
  {
    label: "Table of contents",
    group: "Blocks",
    description: "Show an outline of your page.",
    icon: EditorIcons.tableOfContents,
    keywords: "toc outline",
    command: insertTableOfContents(),
    node: "table_of_contents",
  },
];

const SYMBOLS: Record<string, string> = { Mod: "⌘", Alt: "⌥", Shift: "⇧", Ctrl: "⌃" };

/** `Mod-Alt-1` as the keys a Mac shows, one by one: ⌘ ⌥ 1. */
export const keysOf = (shortcut: string) => shortcut.split(/-(?!$)/).map((key) => SYMBOLS[key] ?? key.toUpperCase());

/** A block as a completion: the node it makes, so it's offered only where the schema has one. */
export interface BlockCompletion extends MenuCompletion {
  node?: string;
  /** What the description, under or after the label, says. */
  description?: string;
  /** The Markdown that makes the block, at the row's end. */
  markdown?: string;
}

/** Removes the `/query`, then runs the block's command. */
export const runBlock = (command: Command) => (view: EditorView, _: unknown, from: number, to: number) => {
  view.dispatch(view.state.tr.delete(from, to));
  command(view.state, view.dispatch, view);
};

/** A block as a row of the `/` list, under its group; `completion` overrides any of it (the icon's size, a section of its own). */
export function blockCompletion(item: SlashItem, completion: Partial<BlockCompletion> = {}): BlockCompletion {
  return {
    label: item.label,
    keywords: item.keywords?.split(" "),
    section: item.group,
    icon: <item.icon className="size-(--editor-menu-icon-glyph-size)" />,
    shortcut: item.shortcut && keysOf(item.shortcut),
    description: item.description,
    markdown: item.markdown,
    node: item.node,
    apply: runBlock(item.command),
    ...completion,
  };
}

export interface SlashCompletionsOptions {
  /** Each block as a row; `blockCompletion` by default. */
  toCompletion?: (item: SlashItem) => BlockCompletion;
  /** Rows before the blocks while nothing is typed after `/`: a Suggested section. */
  suggested?: BlockCompletion[];
  /** Keep the list up when nothing matches, for the menu's `empty`: always, or for this many characters past the last match. */
  keepEmpty?: boolean | number;
  /** End the list with an option that closes it, for the menu's `closeOption` row. */
  closeOption?: boolean;
  /** Shown after `/` while nothing is typed: "Type to search". */
  placeholder?: string;
}

/**
 * The `/` completions: the blocks the editor's schema has, so a message box without tables never
 * offers "Table". Picking one removes the `/query` and runs its command.
 */
export function slashCompletions(
  items: SlashItem[],
  { toCompletion = (item) => blockCompletion(item), suggested = [], keepEmpty, closeOption, placeholder }: SlashCompletionsOptions = {},
): CompletionSource<BlockCompletion> {
  const blocks = items.map(toCompletion);
  return (ctx) => {
    const at = ctx.trigger("/");
    if (!at) return null;
    const nodes = ctx.state.schema.nodes;
    const offered = (at.query ? blocks : [...suggested, ...blocks]).filter((b) => !b.node || b.node in nodes);
    return {
      from: at.from,
      queryFrom: at.queryFrom,
      options: offered,
      // Asked again when the query starts or empties, for the suggested rows to come and go.
      validFor: suggested.length ? (query: string) => !query === !at.query : /^\S*$/,
      keepEmpty,
      closeOption,
      placeholder,
    } satisfies CompletionResult<BlockCompletion>;
  };
}

/** A block's row: its icon on a tile, its label and description, and its Markdown and keys. */
function BlockRow({ option }: { option: Option<BlockCompletion> }) {
  const { icon, description, shortcut, markdown } = option.completion;
  return (
    <>
      <span className="flex size-(--editor-menu-icon-size) flex-none items-center justify-center rounded-editor-menu-icon border border-editor-menu-icon-border bg-editor-menu-icon-background text-editor-menu-icon-foreground">
        {icon}
      </span>
      {/* The description goes under the label (block), after it (inline) or nowhere (none), as the style says. */}
      <span className="min-w-0 flex-1 truncate">
        <MenuLabel option={option} />
        {description && (
          <>
            {" "}
            <span className="truncate text-editor-menu-muted text-xs [display:var(--editor-menu-description-display)]">{description}</span>
          </>
        )}
      </span>
      {(markdown || shortcut) && (
        <span className="ml-auto flex flex-none items-center gap-2">
          {/* The Markdown shows unless a style sets --editor-menu-markdown-display: none; the keys only where it shows shortcuts. */}
          {markdown && (
            <kbd
              aria-hidden
              data-slot="markdown"
              className="font-sans text-(length:--editor-menu-shortcut-size) text-editor-menu-muted [display:var(--editor-menu-markdown-display)]"
            >
              {markdown}
            </kbd>
          )}
          {shortcut && (
            <kbd
              aria-hidden
              data-slot="shortcut"
              className="font-(--editor-menu-shortcut-weight) font-sans text-(length:--editor-menu-shortcut-size) text-editor-menu-muted tracking-[0.2em] [display:var(--editor-menu-shortcut-display)]"
            >
              {typeof shortcut === "string" ? shortcut : shortcut.join("")}
            </kbd>
          )}
        </span>
      )}
    </>
  );
}

/**
 * The `/` menu of blocks, on `AutocompleteMenu`: it adds `slashCompletions(items)` to the editor
 * while it is mounted. Styled by the --editor-menu-* tokens.
 */
export function SlashMenu({
  items = basicBlocks,
  empty = "No results",
  className,
}: {
  items?: SlashItem[];
  /** What shows when nothing matches, for two characters past the last match; Enter then closes the menu and keeps the text. */
  empty?: ReactNode;
  className?: string;
}) {
  // With nothing matching, "No results" stays for two more characters, then the menu closes and the text stays, as in Notion.
  useExtension(useMemo(() => completionSources.of(slashCompletions(items, { keepEmpty: 2 })), [items]));
  return (
    <AutocompleteMenu<BlockCompletion> aria-label="Blocks" trigger="/" menu="blocks" empty={empty} className={className}>
      {(option) => <BlockRow option={option} />}
    </AutocompleteMenu>
  );
}
