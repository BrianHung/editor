"use client";

import {
  insertHorizontalRule,
  setChecklist,
  setCodeBlock,
  setHeading,
  setParagraph,
  setToggleHeading,
  toggleBlockquote,
  toggleBulletList,
  toggleOrderedList,
  turnInto,
  wrapInCallout,
} from "@editor-components/extensions";
import { type CompletionResult, type CompletionSource, completionSources, type Option } from "@editor-components/autocomplete";
import { useExtension } from "@editor-components/react";
import { insertEmbed } from "@editor-components/embed";
import { insertColumns } from "@editor-components/columns";
import { insertImage } from "@editor-components/image";
import { insertVideo } from "@editor-components/video";
import { insertFile } from "@editor-components/file";
import { insertMathBlock, insertMathInline } from "@editor-components/math";
import { insertTable } from "@editor-components/table";
import { insertTableOfContents } from "@editor-components/toc";
import type { Command } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, useMemo } from "react";
import { type EditorIcon, EditorIcons } from "@/components/ui/editor-icons";
import { AutocompleteMenu, type MenuCompletion, MenuLabel } from "@/components/ui/autocomplete-menu";

export interface SlashItem {
  label: string;
  /** The heading it is listed under: "Headings", "Lists". Groups show in the order their first item comes. */
  group: string;
  description?: string;
  /** The keys that do the same, as ProseMirror writes them (`Mod-Alt-1`); shown as ⌘⌥1 where a style shows shortcuts. */
  shortcut?: string;
  /** An icon from `EditorIcons`, or any component that takes a `className`. */
  icon: EditorIcon;
  /** Other words it is found by. */
  keywords?: string;
  /** What it does: any ProseMirror command. A block's goes through `turnInto`, so it works from a list item or quote too. */
  command: Command;
  /** The node it makes; the item shows only when the editor's schema has it. */
  node?: string;
}

/** The basic blocks: text, headings and toggle headings, lists, to-dos, quote, code, callout, divider, equations, a table, an image, a video, a file, an embed, columns and a table of contents. */
export const basicBlocks: SlashItem[] = [
  {
    label: "Text",
    group: "Headings",
    shortcut: "Mod-Alt-0",
    description: "Just start writing with plain text.",
    icon: EditorIcons.text,
    keywords: "paragraph",
    command: turnInto(setParagraph()),
    node: "paragraph",
  },
  {
    label: "Heading 1",
    group: "Headings",
    shortcut: "Mod-Alt-1",
    description: "Big section heading.",
    icon: EditorIcons.heading1,
    keywords: "h1 title",
    command: turnInto(setHeading({ level: 1 })),
    node: "heading",
  },
  {
    label: "Heading 2",
    group: "Headings",
    shortcut: "Mod-Alt-2",
    description: "Medium section heading.",
    icon: EditorIcons.heading2,
    keywords: "h2 subtitle",
    command: turnInto(setHeading({ level: 2 })),
    node: "heading",
  },
  {
    label: "Heading 3",
    group: "Headings",
    shortcut: "Mod-Alt-3",
    description: "Small section heading.",
    icon: EditorIcons.heading3,
    keywords: "h3",
    command: turnInto(setHeading({ level: 3 })),
    node: "heading",
  },
  {
    label: "Toggle heading 1",
    group: "Headings",
    description: "Hide content inside a large heading.",
    icon: EditorIcons.toggleHeading1,
    keywords: "h1 collapse expand fold",
    command: turnInto(setToggleHeading({ level: 1 }), { into: "toggle_heading", children: true }),
    node: "toggle_heading",
  },
  {
    label: "Toggle heading 2",
    group: "Headings",
    description: "Hide content inside a medium heading.",
    icon: EditorIcons.toggleHeading2,
    keywords: "h2 collapse expand fold",
    command: turnInto(setToggleHeading({ level: 2 }), { into: "toggle_heading", children: true }),
    node: "toggle_heading",
  },
  {
    label: "Toggle heading 3",
    group: "Headings",
    description: "Hide content inside a small heading.",
    icon: EditorIcons.toggleHeading3,
    keywords: "h3 collapse expand fold",
    command: turnInto(setToggleHeading({ level: 3 }), { into: "toggle_heading", children: true }),
    node: "toggle_heading",
  },
  {
    label: "Bulleted list",
    group: "Lists",
    shortcut: "Mod-Shift-8",
    description: "Create a simple bulleted list.",
    icon: EditorIcons.bulletList,
    keywords: "ul unordered",
    command: turnInto(toggleBulletList(), { into: "bullet_list", children: true }),
    node: "bullet_list",
  },
  {
    label: "Numbered list",
    group: "Lists",
    shortcut: "Mod-Shift-7",
    description: "Create a list with numbering.",
    icon: EditorIcons.orderedList,
    keywords: "ol ordered",
    command: turnInto(toggleOrderedList(), { into: "ordered_list", children: true }),
    node: "ordered_list",
  },
  {
    label: "To-do list",
    group: "Lists",
    description: "Track tasks with a to-do list.",
    icon: EditorIcons.todoList,
    keywords: "todo checkbox task",
    command: turnInto(setChecklist()),
    node: "checklist_item",
  },
  {
    label: "Quote",
    group: "Blocks",
    shortcut: "Mod-Shift-9",
    description: "Capture a quote.",
    icon: EditorIcons.quote,
    keywords: "blockquote",
    command: turnInto(toggleBlockquote(), { into: "blockquote", children: true }),
    node: "blockquote",
  },
  {
    label: "Code",
    group: "Blocks",
    shortcut: "Mod-Alt-c",
    description: "Capture a code snippet.",
    icon: EditorIcons.codeBlock,
    keywords: "codeblock pre",
    command: turnInto(setCodeBlock()),
    node: "code_block",
  },
  {
    label: "Callout",
    group: "Blocks",
    description: "Make writing stand out.",
    icon: EditorIcons.callout,
    keywords: "note aside",
    command: turnInto(wrapInCallout(), { into: "callout", children: true }),
    node: "callout",
  },
  {
    label: "Divider",
    group: "Blocks",
    description: "Visually divide blocks.",
    icon: EditorIcons.divider,
    keywords: "hr rule line",
    command: insertHorizontalRule(),
    node: "horizontal_rule",
  },
  {
    label: "Block equation",
    group: "Math",
    description: "Display a standalone equation.",
    icon: EditorIcons.mathBlock,
    keywords: "math tex latex katex",
    command: insertMathBlock(),
    node: "math_block",
  },
  {
    label: "Inline equation",
    group: "Math",
    shortcut: "Mod-Shift-e",
    description: "Insert an equation in a line.",
    icon: EditorIcons.mathInline,
    keywords: "math tex latex katex",
    command: insertMathInline(),
    node: "math_inline",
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
    command: insertImage(),
    node: "image_block",
  },
  {
    label: "Video",
    group: "Media",
    description: "Upload, or embed from YouTube or Vimeo.",
    icon: EditorIcons.videoEmbed,
    keywords: "movie film clip mp4 player",
    command: insertVideo(),
    node: "video",
  },
  {
    label: "File",
    group: "Media",
    description: "Upload or embed with a link.",
    icon: EditorIcons.file,
    keywords: "attachment upload pdf document download",
    command: insertFile(),
    node: "file",
  },
  {
    label: "Embed",
    group: "Media",
    description: "Embed a video, design, map or song from a link.",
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
  /** Keep the list up when nothing matches, for the menu's `empty`. */
  keepEmpty?: boolean;
  /** Shown after `/` while nothing is typed: "Type to search". */
  placeholder?: string;
}

/**
 * The `/` completions: the blocks the editor's schema has, so a message box without tables never
 * offers "Table". Picking one removes the `/query` and runs its command.
 */
export function slashCompletions(
  items: SlashItem[],
  { toCompletion = (item) => blockCompletion(item), suggested = [], keepEmpty, placeholder }: SlashCompletionsOptions = {},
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
      placeholder,
    } satisfies CompletionResult<BlockCompletion>;
  };
}

/** A block's row: its icon on a tile, its label and description, and its keys. */
function BlockRow({ option }: { option: Option<BlockCompletion> }) {
  const { icon, description, shortcut } = option.completion;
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
      {shortcut && (
        <kbd
          data-slot="shortcut"
          className="ml-auto flex-none font-(--editor-menu-shortcut-weight) font-sans text-(length:--editor-menu-shortcut-size) text-editor-menu-muted tracking-[0.2em] [display:var(--editor-menu-shortcut-display)]"
        >
          {typeof shortcut === "string" ? shortcut : shortcut.join("")}
        </kbd>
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
  /** What shows when nothing matches; Enter then closes the menu and keeps the text. */
  empty?: ReactNode;
  className?: string;
}) {
  useExtension(useMemo(() => completionSources.of(slashCompletions(items, { keepEmpty: true })), [items]));
  return (
    <AutocompleteMenu<BlockCompletion> aria-label="Blocks" trigger="/" menu="blocks" empty={empty} className={className}>
      {(option) => <BlockRow option={option} />}
    </AutocompleteMenu>
  );
}
