"use client";

import { setCodeBlock } from "@editor-components/code-block";
import { isActive } from "@editor-components/core";
import { toggleBlockquote } from "@editor-components/extensions/blockquote";
import { toggleCallout } from "@editor-components/extensions/callout";
import { setChecklist } from "@editor-components/extensions/checklist";
import { type ListKind, listKindOf, toggleList } from "@editor-components/extensions/flat-list";
import { setHeading } from "@editor-components/extensions/heading";
import { toggleBulletList, toggleOrderedList } from "@editor-components/extensions/list";
import { setParagraph } from "@editor-components/extensions/paragraph";
import { isToggleHeading, setToggleHeading } from "@editor-components/extensions/toggle-heading";
import { toggleToggleList } from "@editor-components/extensions/toggle-list";
import { turnInto } from "@editor-components/extensions/turn-into";
import type { Command, EditorState } from "prosemirror-state";
import type { ReactNode } from "react";
import { type EditorIcon, EditorIcons } from "@/components/ui/editor-icons";

/*
 * The kinds of block text can be, each with its command and how to tell the selection is one: what
 * the toolbar's block menu, a block's "Turn into" and the / menu offer.
 */

export interface Choice {
  label: string;
  /** Shown instead of the label: the label in its heading's size. */
  content?: ReactNode;
  /** The keys that do the same, as shown: ⌘⌥1. */
  shortcut?: string;
  icon?: EditorIcon;
  /** The node it makes; offered only when the schema has it. */
  node: string;
  attrs?: Record<string, unknown>;
  /** Whether the selection is this kind of block, when `node` and `attrs` can't tell; it wins over the others then. */
  active?: (state: EditorState) => boolean;
  command: Command;
}

/**
 * Choices in a style's own words: each override, by position, replaces what it names (a label, a
 * shortcut, an icon) or adds a field of the style's own, and the commands stay these.
 */
export const restyle = <C extends object, X extends object>(choices: readonly C[], overrides: readonly X[]): (Omit<C, keyof X> & X)[] =>
  choices.map((choice, i): Omit<C, keyof X> & X => ({ ...choice, ...(overrides[i] as X) }));

/** Whether a choice describes the selection. */
export const isChoiceActive = (state: EditorState, c: Choice) => (c.active ? c.active(state) : isActive(state, c.node, c.attrs));

/** The choice that says the most about the selection: its own test, then a block that wraps text (a list, a quote), then the rest. */
export const currentChoice = <C extends Choice>(state: EditorState, choices: C[]) => {
  const on = choices.filter((c) => isChoiceActive(state, c));
  return on.find((c) => c.active) ?? on.find((c) => c.node !== "paragraph") ?? on[0];
};

/*
 * Each choice's command goes through `turnInto`, so it works from any block: a list item, quote,
 * callout or toggle heading leaves its wrapper and becomes the kind picked, in one undoable step.
 * A choice that wraps (a list, a quote) takes the block's children in with it.
 */
const wraps = (node: string, command: Command) => turnInto(command, { into: node, children: true });

/** "Turn into" choices for toggle headings of levels 1 to 3. */
export const TOGGLE_HEADINGS: Choice[] = [1, 2, 3].map((level) => ({
  label: `Toggle heading ${level}`,
  icon: [EditorIcons.toggleHeading1, EditorIcons.toggleHeading2, EditorIcons.toggleHeading3][level - 1],
  node: "toggle_heading",
  active: (state: EditorState) => isToggleHeading(state, level),
  command: wraps("toggle_heading", setToggleHeading({ level })),
}));

/** Text and headings of levels 1 to 4, as Notion offers. */
export const TEXT_BLOCKS: Choice[] = [
  { label: "Text", icon: EditorIcons.text, node: "paragraph", command: turnInto(setParagraph()) },
  ...[1, 2, 3, 4].map((level) => ({
    label: `Heading ${level}`,
    icon: [EditorIcons.heading1, EditorIcons.heading2, EditorIcons.heading3, EditorIcons.heading4][level - 1],
    node: "heading",
    attrs: { level },
    command: turnInto(setHeading({ level })),
  })),
];

/** Whether the selection starts in the title of an item of this list: a block further down an item is its child. */
const itemOf = (list: string) => (state: EditorState) => {
  const { $from } = state.selection;
  return $from.depth >= 2 && $from.index(-1) === 0 && $from.node(-2).type.name === list;
};

/** A flat list's kind of item, for a schema with flat lists: the selection starts in an item of the kind. */
const flat = (label: string, icon: EditorIcon, kind: ListKind): Choice => ({
  label,
  icon,
  node: "list",
  active: (state) => listKindOf(state) === kind,
  command: wraps("list", toggleList({ kind })),
});

/** Bulleted, numbered and to-do lists: nested lists' three, then flat lists' (a schema has one or the other). */
export const LISTS: Choice[] = [
  {
    label: "Bulleted list",
    icon: EditorIcons.bulletList,
    node: "bullet_list",
    active: itemOf("bullet_list"),
    command: wraps("bullet_list", toggleBulletList()),
  },
  {
    label: "Numbered list",
    icon: EditorIcons.orderedList,
    node: "ordered_list",
    active: itemOf("ordered_list"),
    command: wraps("ordered_list", toggleOrderedList()),
  },
  { label: "To-do list", icon: EditorIcons.todoList, node: "checklist_item", command: turnInto(setChecklist()) },
  flat("Bulleted list", EditorIcons.bulletList, "bullet"),
  flat("Numbered list", EditorIcons.orderedList, "ordered"),
  flat("To-do list", EditorIcons.todoList, "task"),
];

/** A toggle list, for "Turn into", in either kind of list; the toolbar's list menu leaves it out. */
export const TOGGLE_LISTS: Choice[] = [
  { label: "Toggle list", icon: EditorIcons.toggleList, node: "toggle_list", active: itemOf("toggle_list"), command: wraps("toggle_list", toggleToggleList()) },
  flat("Toggle list", EditorIcons.toggleList, "toggle"),
];

/** Code, quote and callout. */
export const OTHER_BLOCKS: Choice[] = [
  { label: "Code", icon: EditorIcons.codeBlock, node: "code_block", command: turnInto(setCodeBlock()) },
  { label: "Quote", icon: EditorIcons.quote, node: "blockquote", command: wraps("blockquote", toggleBlockquote()) },
  { label: "Callout", icon: EditorIcons.callout, node: "callout", command: wraps("callout", toggleCallout()) },
];

/** What "Turn into" offers, in this order, where the schema has it: text, headings, lists, code, quote, callout, toggle headings. */
export const BLOCKS: Choice[] = [...TEXT_BLOCKS, ...LISTS, ...TOGGLE_LISTS, ...OTHER_BLOCKS, ...TOGGLE_HEADINGS];
