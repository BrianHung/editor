"use client";

import { type BlockType, blockTypeOf, blockTypesOf } from "@editor-components/extensions/block-types";
import { useEditorState } from "@editor-components/react";
import type { EditorState } from "prosemirror-state";
import type { Command } from "@editor-components/core";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { type EditorIcon, EditorIcons } from "@/components/ui/editor-icons";

/*
 * The kinds of block the editor offers come from its extensions (`blockType` in
 * @editor-components/extensions/block-types): each adds its own, with its words, keys and commands. This file is how
 * they look: the icon for each, and the order and rows of the toolbar's block menu and a block's
 * "Turn into".
 */

/** Words for block types, by id, in place of each type's own English: `{ "heading-1": { title: "Titre 1" } }`. */
export type BlockTypeLabels = Readonly<Record<string, { title?: string | undefined; description?: string | undefined }>>;

/** Other words for block types: wrap the editor in `<BlockTypeLabels.Provider value={…}>`. */
export const BlockTypeLabels = createContext<BlockTypeLabels>({});

/** The block types the editor offers (`blockTypesOf`), in the words of the nearest `BlockTypeLabels`. */
export function useBlockTypes(): readonly BlockType[] {
  const types = useEditorState(blockTypesOf);
  const labels = useContext(BlockTypeLabels);
  return useMemo(
    () =>
      types.map((type) => {
        const words = labels[type.id];
        return words ? { ...type, title: words.title ?? type.title, description: words.description ?? type.description } : type;
      }),
    [types, labels],
  );
}

const ICONS: Readonly<Record<string, EditorIcon>> = EditorIcons;

/** The icon a block type names, from `EditorIcons`. */
export const blockIcon = (type: BlockType): EditorIcon | undefined => (type.icon ? ICONS[type.icon] : undefined);

/** A block type as a menu's row: its type, and how the row says it. */
export interface BlockChoice {
  /** The block type the row is for. */
  type: BlockType;
  /** The row's words: the type's title, or what `looks` says. */
  label: string;
  /** Shown instead of the label: the label in its heading's size. */
  content?: ReactNode | undefined;
  /** The keys that do the same, as shown: ⌘⌥1. */
  shortcut?: string | undefined;
  /** The row's icon: the one the type names (`blockIcon`), or what `looks` says. */
  icon?: EditorIcon | undefined;
}

/** How a style says some block types, by id: each replaces what it names (a label, a shortcut, an icon). */
export type BlockLooks = Readonly<Record<string, Partial<Omit<BlockChoice, "type">>>>;

/** "Turn into"'s order: text, headings, lists, code, quote, callout, a block equation, toggle headings and columns. Others the editor has come after. */
export const turnIntoOrder = [
  "text",
  "heading-1",
  "heading-2",
  "heading-3",
  "heading-4",
  "bulleted-list",
  "numbered-list",
  "to-do-list",
  "toggle-list",
  "code",
  "quote",
  "callout",
  "math-block",
  "toggle-heading-1",
  "toggle-heading-2",
  "toggle-heading-3",
  "toggle-heading-4",
  "columns-2",
  "columns-3",
  "columns-4",
  "columns-5",
];

/** The toolbar's list menu: the lists, not toggle lists. */
export const listTypes = ["bulleted-list", "numbered-list", "to-do-list"];

/** `types` in `order` by id, those it doesn't name after, as they came. */
export const inOrder = (types: readonly BlockType[], order: readonly string[]): BlockType[] => {
  const rank = (type: BlockType) => {
    const at = order.indexOf(type.id);
    return at < 0 ? order.length : at;
  };
  return [...types].sort((a, b) => rank(a) - rank(b));
};

export interface BlockChoicesOptions {
  /** Only the types of these ids, in this order. By default every type that "Turn into" can make, in `turnIntoOrder`. */
  ids?: readonly string[] | undefined;
  /** How a style says some types, by id: a label, a shortcut or an icon of its own. */
  looks?: BlockLooks | undefined;
}

/** The block types the editor has, as rows: each its title and icon, or what `looks` says for it. */
export function blockChoices(types: readonly BlockType[], { ids, looks = {} }: BlockChoicesOptions = {}): BlockChoice[] {
  const offered = ids ? inOrder(types, ids).filter((type) => ids.includes(type.id)) : inOrder(types, turnIntoOrder).filter((type) => type.turnInto);
  return offered.map((type) => ({ type, label: type.title, icon: blockIcon(type), ...looks[type.id] }));
}

/** `blockChoices` for the editor's block types, kept while they stay the same. */
export function useBlockChoices(options: BlockChoicesOptions = {}): BlockChoice[] {
  const types = useBlockTypes();
  const { ids, looks } = options;
  return useMemo(() => blockChoices(types, { ids, looks }), [types, ids, looks]);
}

/** The choice the selection is in (`blockTypeOf`): a list says more than the paragraph in it. */
export const currentChoice = <C extends BlockChoice>(state: EditorState, choices: readonly C[]): C | undefined => {
  const type = blockTypeOf(
    state,
    choices.map((c) => c.type),
  );
  return choices.find((c) => c.type === type);
};

/** What picking a block type in a menu runs: its `turnInto`, or for one that only goes in, its `insert`. */
export const commandOf = (choice: BlockChoice | undefined): Command | undefined => choice && (choice.type.turnInto ?? choice.type.insert);

/** The ids of the choices whose commands can run now, by a dry run of each. */
export const useRunnable = (choices: BlockChoice[], run: (state: EditorState, command: Command) => boolean = (state, command) => command(state)) =>
  useEditorState(
    (state) =>
      choices
        .filter((c) => {
          const command = commandOf(c);
          return !!command && run(state, command);
        })
        .map((c) => c.type.id),
    (a, b) => a.length === b.length && a.every((id, i) => id === b[i]),
  );
