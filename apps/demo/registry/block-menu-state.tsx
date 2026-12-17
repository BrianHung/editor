"use client";

import { blockIdOf, findBlock } from "@editor-components/block-ids";
import { codeBlockAttrsOf } from "@editor-components/code-block";
import { Command, keymap, modeOf, setMode } from "@editor-components/core";
import type { BlockRange } from "@editor-components/extensions/block-actions";
import { backgroundOf, blockColorOf, colorOf } from "@editor-components/extensions/color";
import { BlockSelection, isBlockSelection, keepBlockSelection } from "@editor-components/block-selection";
import { shallowEqual, useEditorState, useEditorView, useExtension, useLatest } from "@editor-components/react";
import { type EditorState, NodeSelection, Selection, TextSelection } from "prosemirror-state";
import type { Node } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { useMenuFilter, useMenuFocus } from "@/components/ui/editor-menu";
import { currentChoice, useBlockChoices } from "@/components/ui/block-types";

/** An element, in this window or another's, where `instanceof` would miss it. */
const isElement = (node: globalThis.Node | null): node is Element => node?.nodeType === 1;

/** A transaction selecting the block's text. */
const selectedText = (state: EditorState, block: BlockRange) =>
  state.tr.setSelection(TextSelection.between(state.doc.resolve(block.from), state.doc.resolve(block.to)));

/** The state with the block's text selected, to read its kind and colors. */
const withBlockSelected = (state: EditorState, block: BlockRange) => state.apply(selectedText(state, block));

/** The block's text selected, so a command for the selection acts on all of it. */
const selectText =
  (block: BlockRange): Command =>
  (state, dispatch) => {
    dispatch?.(selectedText(state, block));
    return true;
  };

/** The blocks selected as blocks. */
export const selectBlocks =
  (block: BlockRange): Command =>
  (state, dispatch) => {
    dispatch?.(state.tr.setSelection(BlockSelection.fromRange(state.doc, block)));
    return true;
  };

/** Whether the block at the selection's start takes colors of its own (`color({ blocks })`). */
const takesBlockColor = (state: EditorState) => {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) if ("background" in $from.node(depth).attrs) return true;
  return false;
};

/** The cursor in the block, for a command on the block at the cursor: at its start, unless it is there already. */
const cursorIn =
  (block: BlockRange): Command =>
  (state, dispatch) => {
    const { selection } = state;
    if (selection.from < block.from || selection.to > block.to) dispatch?.(state.tr.setSelection(Selection.near(state.doc.resolve(block.from))));
    return true;
  };

/** Whether the block is selected whole: as blocks, or as the node a click on its handle selects. */
const selectedWhole = ({ selection }: EditorState, block: BlockRange) =>
  (isBlockSelection(selection) || selection instanceof NodeSelection) && selection.from === block.from && selection.to === block.to;

/**
 * A command for the selection, run on the whole block. A block selected whole stays so, as blocks,
 * whatever the command does to it (Turn into, Color, Move, Duplicate), as Notion's do. On a cursor or
 * text, one that acts on the text (`text`) runs on all of the block's text; on one block, one that
 * acts on the block runs with the cursor in it, so the cursor someone had there stays.
 */
export const onBlock =
  (block: BlockRange, command: Command, { text = false } = {}): Command =>
  (state, dispatch, view) => {
    if (selectedWhole(state, block)) {
      const run = text ? keepBlockSelection(command) : command;
      return isBlockSelection(state.selection) ? run(state, dispatch, view) : Command.sequence(selectBlocks(block), run)(state, dispatch, view);
    }
    const one = block.endIndex - block.startIndex === 1;
    return Command.sequence(text || !one ? selectText(block) : cursorIn(block), command)(state, dispatch, view);
  };

/** What a block's menu is for, from the menu around it: `BlockHandle.Menu` or `BlockActionsButton`. */
export interface BlockMenuState {
  /** The blocks the menu acts on. */
  block: BlockRange | null;
  open: boolean;
  /** What was typed in the menu's search field. */
  query: string;
  /** Props for each submenu's popup, so the pointer moving onto one keeps the handle. */
  submenuProps?: object | undefined;
  /** Where an action wants focus once the menu closes (a new caption), for the menu's `finalFocus`. */
  focusAfter: { current: (() => HTMLElement | null) | null };
}

const BlockMenuContext = createContext<BlockMenuState | null>(null);

/** The block the menu around it is for, and its search: for items of your own in `BlockHandle.MenuContent`. */
export function useBlockMenu(): BlockMenuState {
  const value = useContext(BlockMenuContext);
  if (!value) throw new Error("useBlockMenu() must be inside a block's menu: BlockHandle.Menu or BlockActionsButton.");
  return value;
}

/**
 * A block's menu's state, for a menu of `EditorMenu`: spread `filter.provider` on `Menu.FilterProvider`,
 * `filter.root` on `EditorMenu`, call `focus.onOpenChange` from its `onOpenChange`, and give
 * `provider` to `BlockMenuContext` around the menu's content (`BlockMenuContent`).
 */
export function useBlockMenuState({ block, open, submenuProps }: { block: BlockRange | null; open: boolean; submenuProps?: object | undefined }) {
  const focus = useMenuFocus();
  const filter = useMenuFilter();
  const focusAfter = useRef<(() => HTMLElement | null) | null>(null);
  const { query } = filter;
  const state = useMemo((): BlockMenuState => ({ block, open, query, submenuProps, focusAfter }), [block, open, query, submenuProps]);
  return { focus, filter, state };
}

/** Gives a block's menu content what it is for: `useBlockMenuState`'s `state`. */
export const BlockMenuProvider = BlockMenuContext.Provider;

/** What ⌘⌃L, ⌘⇧M and ⌘⇧⌥X do: the block's address, the host's comment, and whether to suggest. */
export interface BlockMenuKeysOptions {
  /** The address of a block, from its id (`blockIds`): this page with `#id` by default. */
  linkTo?: ((id: string) => string) | undefined;
  /** Comment on the block (⌘⇧M): open the host's thread, say with `addComment` from @editor-components/comments. */
  onComment?: ((block: BlockRange, view: EditorView) => void) | undefined;
  /**
   * Offer Suggest edits (⌘⇧⌥X), which switches the editor between editing and suggesting: for an
   * editor with `mode` and `suggestions`. Default false.
   */
  suggestEdits?: boolean | undefined;
}

/** Whether the editor can switch between editing and suggesting: it records suggestions, and is in one of the two. */
export const canSuggest = (state: EditorState) => !!state.schema.marks.insertion && (modeOf(state) === "edit" || modeOf(state) === "suggest");

/** Switches the editor from editing to suggesting, or back. */
export const toggleSuggesting: Command = (state, dispatch) => canSuggest(state) && setMode(modeOf(state) === "suggest" ? "edit" : "suggest")(state, dispatch);

const defaultLink = (id: string) => `${location.origin}${location.pathname}${location.search}#${id}`;

/** The block's id, when the editor gives blocks ids. */
const idOf = (state: EditorState, block: BlockRange) => {
  const node = state.doc.nodeAt(block.from);
  return node && blockIdOf(node);
};

/** The range of the top-level block at the selection, for keys that act on it without the menu. */
function blockAtSelection(state: EditorState): BlockRange | null {
  const { $from } = state.selection;
  if ($from.depth < 1) return null;
  return { from: $from.before(1), to: $from.after(1), parent: state.doc, startIndex: $from.index(0), endIndex: $from.index(0) + 1 };
}

/** The range of the node at `pos`, itself rather than the item it stands for (as `blockRangeAt` reads it). */
export function nodeRangeAt(state: EditorState, pos: number): BlockRange | null {
  const node = state.doc.nodeAt(pos);
  if (!node) return null;
  const $pos = state.doc.resolve(pos);
  return { from: pos, to: pos + node.nodeSize, parent: $pos.parent, startIndex: $pos.index(), endIndex: $pos.index() + 1 };
}

/** Copies the address of the block, from its id, to the clipboard: false when it has none. */
export const copyLink = (state: EditorState, block: BlockRange, linkTo: (id: string) => string = defaultLink) => {
  const id = idOf(state, block);
  if (!id) return false;
  navigator.clipboard?.writeText(linkTo(id)).catch(() => {});
  return true;
};

/**
 * The block menu's keys, without the menu: ⌘⌃L copies a link to the block at the cursor, ⌘⇧M
 * comments when the host does, ⌘⇧⌥X switches to suggesting and back with `suggestEdits`, and a page
 * opened at `#id` scrolls to that block and puts the cursor in it. `BlockHandle` binds them; call it beside a handle of your own.
 */
export function useBlockMenuKeys(options: BlockMenuKeysOptions = {}) {
  const view = useEditorView();
  const latest = useLatest(options);
  const keys = useMemo(
    () =>
      keymap.of({
        "Mod-Ctrl-l": (state) => {
          const block = blockAtSelection(state);
          return !!block && copyLink(state, block, latest.current.linkTo ?? defaultLink);
        },
        // Text selected is commented on as it is, by the toolbar's Comment.
        "Mod-Shift-m": (state, _, view) => {
          if (!state.selection.empty && !isBlockSelection(state.selection)) return false;
          const block = blockAtSelection(state);
          if (!block || !view || !latest.current.onComment) return false;
          latest.current.onComment(block, view);
          return true;
        },
        "Mod-Shift-Alt-x": (state, dispatch) => !!latest.current.suggestEdits && toggleSuggesting(state, dispatch),
      }),
    [],
  );
  useExtension(keys);
  useEffect(() => {
    if (!view) return;
    const go = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      const found = id ? findBlock(view.state, id) : null;
      if (!found) return;
      const tr = view.state.tr.setSelection(Selection.near(view.state.doc.resolve(found.pos + 1)));
      view.dispatch(tr.scrollIntoView());
      const dom = view.nodeDOM(found.pos);
      if (isElement(dom)) dom.scrollIntoView({ block: "center" });
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [view]);
}

/** The code in a block: the block itself, or the code of a captioned one's figure. */
export const codeOf = (node: Node | null | undefined) => (node?.type.name === "code_figure" ? node.firstChild : node);

/** What the menu says of its block: whether it is code (and its settings), its link id, and its length. */
export function useBlockInfo(block: BlockRange) {
  return useEditorState((state) => {
    // A code block with a caption is in a figure, which is the block.
    const top = state.doc.nodeAt(block.from);
    const node = codeOf(top);
    const text = state.doc.textBetween(block.from, Math.min(block.to, state.doc.content.size), " ", " ");
    const attrs = node?.type.name === "code_block" ? codeBlockAttrsOf(node) : null;
    return {
      code: !!node?.type.spec.code,
      wrap: attrs?.wrap ?? false,
      captioned: top?.type.name === "code_figure",
      language: attrs?.language ?? "",
      id: idOf(state, block),
      words: text.split(/\s+/).filter(Boolean).length,
      characters: text.length,
    };
  }, shallowEqual);
}

/** The kinds a block can be turned into, and which it is, for a menu on `block`. */
export function useBlockKinds(block: BlockRange, open: boolean) {
  const kinds = useBlockChoices();
  const current = useEditorState((state) => {
    if (!open) return { kind: null, label: null, text: null, background: null, whole: false };
    const selected = withBlockSelected(state, block);
    const choice = currentChoice(selected, kinds);
    // A block that takes colors is colored whole, as Notion's are; one that doesn't, through its text.
    const whole = takesBlockColor(selected);
    const colors = whole ? blockColorOf(selected) : { color: colorOf(selected), background: backgroundOf(selected) };
    return { kind: choice?.type.id ?? null, label: choice?.label ?? null, text: colors.color, background: colors.background, whole };
  }, shallowEqual);
  return { kinds, current };
}
