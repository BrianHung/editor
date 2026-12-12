"use client";

import { type CompletionResult, type CompletionSource, completionSources, type Option } from "@editor-components/autocomplete";
import { type BlockType, blockTypesOf } from "@editor-components/extensions/block-types";
import { useExtension } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, useContext, useMemo } from "react";
import { AutocompleteMenu, type MenuCompletion, MenuLabel } from "@/components/ui/autocomplete-menu";
import { BlockTypeLabels, blockIcon, inOrder } from "@/components/ui/block-types";

/**
 * The `/` menu's order, as Notion's: text, headings and toggle headings, lists, to-dos and toggle
 * lists, quote, code, callout, divider, equations, a date, a table, an image, a video, a file, an
 * embed, columns and a table of contents. Block types the editor has that it doesn't name come last.
 */
export const SLASH_ORDER = [
  "text",
  "heading-1",
  "heading-2",
  "heading-3",
  "heading-4",
  "toggle-heading-1",
  "toggle-heading-2",
  "toggle-heading-3",
  "bulleted-list",
  "numbered-list",
  "to-do-list",
  "toggle-list",
  "quote",
  "code",
  "callout",
  "divider",
  "math-block",
  "math-inline",
  "date",
  "table",
  "image",
  "video",
  "file",
  "embed",
  "columns-2",
  "columns-3",
  "columns-4",
  "columns-5",
  "table-of-contents",
];

/** The heading each group is listed under. Groups show in the order their first block comes. */
export const SLASH_GROUPS: Readonly<Record<string, string>> = {
  text: "Headings",
  list: "Lists",
  block: "Blocks",
  math: "Math",
  inline: "Inline",
  media: "Media",
  layout: "Layout",
};

const SYMBOLS: Record<string, string> = { Mod: "⌘", Alt: "⌥", Shift: "⇧", Ctrl: "⌃" };

/** `Mod-Alt-1` as the keys a Mac shows, one by one: ⌘ ⌥ 1. */
export const keysOf = (shortcut: string) => shortcut.split(/-(?!$)/).map((key) => SYMBOLS[key] ?? key.toUpperCase());

/** A block type as a completion. */
export interface BlockCompletion extends MenuCompletion {
  /** Its block type's id. */
  id: string;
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

/** A block type as a row of the `/` list, under its group: it runs `insert`, or `turnInto`. `completion` overrides any of it (the icon's size, a section of its own). */
export function blockCompletion(type: BlockType, completion: Partial<BlockCompletion> = {}): BlockCompletion {
  const Icon = blockIcon(type);
  const command = type.insert ?? type.turnInto;
  return {
    id: type.id,
    label: type.title,
    keywords: type.keywords && [...type.keywords],
    section: SLASH_GROUPS[type.group] ?? type.group,
    icon: Icon && <Icon className="size-(--editor-menu-icon-glyph-size)" />,
    shortcut: type.keys && keysOf(type.keys),
    description: type.description,
    markdown: type.markdown,
    apply: command ? runBlock(command) : () => {},
    ...completion,
  };
}

export interface SlashCompletionsOptions {
  /** Which block types it offers; every one the editor has by default. */
  filter?: (type: BlockType) => boolean;
  /** Their order, by id: `SLASH_ORDER` by default. */
  order?: readonly string[];
  /** Words for some block types, by id (`BlockTypeLabels`). */
  labels?: BlockTypeLabels;
  /** Each block type as a row; `blockCompletion` by default. */
  toCompletion?: (type: BlockType) => BlockCompletion;
  /** Rows before the blocks while nothing is typed after `/`, from the block types offered: a Suggested section. */
  suggested?: (types: readonly BlockType[]) => BlockCompletion[];
  /** Keep the list up when nothing matches, for the menu's `empty`: always, or for this many characters past the last match. */
  keepEmpty?: boolean | number;
  /** End the list with an option that closes it, for the menu's `closeOption` row. */
  closeOption?: boolean;
  /** Shown after `/` while nothing is typed: "Type to search". */
  placeholder?: string;
}

/**
 * The `/` completions: the block types the editor's extensions add (`blockTypesOf`), so a message
 * box without tables never offers "Table". Picking one removes the `/query` and runs its command.
 */
export function slashCompletions({
  filter = () => true,
  order = SLASH_ORDER,
  labels = {},
  toCompletion = (type) => blockCompletion(type),
  suggested,
  keepEmpty,
  closeOption,
  placeholder,
}: SlashCompletionsOptions = {}): CompletionSource<BlockCompletion> {
  // The rows for each editor's block types, made once.
  const rows = new WeakMap<readonly BlockType[], { blocks: BlockCompletion[]; suggested: BlockCompletion[] }>();
  const rowsFor = (all: readonly BlockType[]) => {
    let made = rows.get(all);
    if (!made) {
      const types = inOrder(all, order)
        .filter(filter)
        .map((type) => {
          const words = labels[type.id];
          return words ? { ...type, title: words.title ?? type.title, description: words.description ?? type.description } : type;
        });
      made = { blocks: types.map(toCompletion), suggested: suggested?.(types) ?? [] };
      rows.set(all, made);
    }
    return made;
  };
  return (ctx) => {
    const at = ctx.trigger("/");
    if (!at) return null;
    const { blocks, suggested: first } = rowsFor(blockTypesOf(ctx.state));
    return {
      from: at.from,
      queryFrom: at.queryFrom,
      options: at.query ? blocks : [...first, ...blocks],
      // Asked again when the query starts or empties, for the suggested rows to come and go.
      validFor: first.length ? (query: string) => !query === !at.query : /^\S*$/,
      keepEmpty,
      closeOption,
      placeholder,
    } satisfies CompletionResult<BlockCompletion>;
  };
}

/** A block's row: its icon on a tile, its label and description, and its Markdown and keys. */
export function BlockRow({ option }: { option: Option<BlockCompletion> }) {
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
 * Adds `slashCompletions()` to the editor while the component that calls it is mounted, in the words
 * of the nearest `BlockTypeLabels`, for a `/` menu of your own. With nothing matching, the list stays
 * open for two more characters, then closes and the text stays, as in Notion.
 */
export function useSlashCompletions({ filter }: { filter?: (type: BlockType) => boolean } = {}) {
  const labels = useContext(BlockTypeLabels);
  useExtension(useMemo(() => completionSources.of(slashCompletions({ filter, labels, keepEmpty: 2 })), [filter, labels]));
}

/**
 * The `/` menu of the editor's block types, on `AutocompleteMenu`'s parts: `useSlashCompletions()`,
 * and "No results" while nothing matches. Styled by the --editor-menu-* tokens.
 */
export function SlashMenu({
  filter,
  empty = "No results",
  className,
}: {
  /** Which block types it offers; every one the editor has by default. Keep it the same between renders. */
  filter?: (type: BlockType) => boolean;
  /** What shows when nothing matches, for two characters past the last match; Enter then closes the menu and keeps the text. */
  empty?: ReactNode;
  className?: string;
}) {
  useSlashCompletions({ filter });
  return (
    <AutocompleteMenu.Root trigger="/" openWhenEmpty>
      <AutocompleteMenu.Positioner>
        <AutocompleteMenu.Popup menu="blocks" className={className}>
          <AutocompleteMenu.List<BlockCompletion> aria-label="Blocks">
            {(option) => (
              <AutocompleteMenu.Item>
                <BlockRow option={option} />
              </AutocompleteMenu.Item>
            )}
          </AutocompleteMenu.List>
          <AutocompleteMenu.Empty>{empty}</AutocompleteMenu.Empty>
        </AutocompleteMenu.Popup>
        <AutocompleteMenu.Preview />
      </AutocompleteMenu.Positioner>
    </AutocompleteMenu.Root>
  );
}
