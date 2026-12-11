import { blockHandleOf, blockHoverOf, closeBlockMenu, dragBlock, hideBlockHandle, openBlockMenu } from "@editor-components/block-handle";
import { sequence } from "@editor-components/core";
import { type BlockRange, blockRangeAt, blockRangeOf } from "@editor-components/extensions/block-actions";
import { shallowEqual, useEditable, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { type Command, type EditorState, NodeSelection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type DragEvent, type MouseEvent as ReactMouseEvent, useCallback, useEffect, useMemo, useSyncExternalStore } from "react";

// By node type, as `instanceof` can't tell a node of another window (an editor in an iframe).
const isNode = (target: EventTarget | null): target is Node => !!target && "nodeType" in target;
const isElement = (node: Node | null): node is Element => node?.nodeType === 1;

/**
 * The screen box of the block at `pos`'s first line, so a handle centred on it lines up with the
 * text however much padding the block has above it (a heading's space). A block of blocks (a list
 * item, a quote) has its first line in its first text block. An atom (a divider, an image) is its
 * whole box.
 */
function blockAnchor(view: EditorView, pos: number): VirtualAnchor {
  return {
    getBoundingClientRect: () => {
      if (view.isDestroyed) return new DOMRect();
      const block = view.nodeDOM(pos);
      if (!isElement(block)) return new DOMRect();
      const outer = block.getBoundingClientRect();
      let at = pos;
      let node = view.state.doc.nodeAt(pos);
      if (node?.isAtom) return outer;
      while (node && !node.isTextblock && node.firstChild?.isBlock && !node.firstChild.isAtom) {
        at += 1;
        node = node.firstChild;
      }
      const dom = view.nodeDOM(at);
      const first = isElement(dom) ? dom : block;
      const rect = first.getBoundingClientRect();
      const style = first.ownerDocument.defaultView?.getComputedStyle(first);
      if (!style) return outer;
      const top = rect.top + (Number.parseFloat(style.borderTopWidth) || 0) + (Number.parseFloat(style.paddingTop) || 0);
      const line = Number.parseFloat(style.lineHeight) || (Number.parseFloat(style.fontSize) || 16) * 1.2;
      return new DOMRect(outer.left, top, outer.width, Math.min(line, rect.bottom - top));
    },
    contextElement: view.dom,
  };
}

/** Blocks selected whole (a block selection, a selected node): the handle of any of them is for all of them. */
const wholeOf = (state: EditorState) => (state.selection instanceof TextSelection ? null : blockRangeOf(state));
const sameRange = (a: BlockRange | null, b: BlockRange | null) => a?.from === b?.from && a?.to === b?.to && a?.parent === b?.parent;

/** The handle's blocks at `pos`: the block there, or all the blocks selected whole (`whole`) when it is one of them. */
function blockFor(state: EditorState, pos: number, whole = wholeOf(state)): BlockRange | null {
  const one = blockRangeAt(state, pos);
  return one && whole && whole.from <= one.from && one.to <= whole.to ? whole : one;
}

/** Select `block` as a node, so the menu's actions and a drag act on it; blocks already selected whole stay so. */
const selectBlock =
  (block: BlockRange): Command =>
  (state, dispatch) => {
    if (sameRange(block, wholeOf(state))) return true;
    const node = state.doc.nodeAt(block.from);
    if (!node || !NodeSelection.isSelectable(node)) return false;
    dispatch?.(state.tr.setSelection(NodeSelection.create(state.doc, block.from)));
    return true;
  };

/** Whether `target` is the handle or a popup it opened (`popupProps`, `partProps`). */
const isPart = (target: EventTarget | null) => isNode(target) && isElement(target) && !!target.closest("[data-block-handle-part]");

const noStore = () => () => {};
const nothing = () => null;

/** What `useBlockHandle` returns. */
export interface UseBlockHandle {
  /** Whether to show the handle. */
  open: boolean;
  /** The blocks the handle is for. */
  block: BlockRange | null;
  /** The block's first line, a new object for each block, so a positioner re-anchors when it changes. */
  anchor: VirtualAnchor | null;
  menuOpen: boolean;
  /**
   * Open or close the menu: Base UI's `onOpenChange`. Opening selects the handle's blocks too, as
   * the menu acts on the selection, in one transaction.
   */
  setMenuOpen: (open: boolean) => void;
  /** The menu was opened from the keyboard (`showBlockMenu`): put focus back in the text when it closes. */
  openedFromKeyboard: boolean;
  /** Select the handle's blocks, as the menu and a drag act on the selection. Returns whether it could. */
  select: () => boolean;
  dragging: boolean;
  /** Spread on the handle's popup: its `data-slot`, and what keeps the handle while the pointer is on it. */
  popupProps: { "data-slot": "block-handle"; "data-block-handle-part": ""; onPointerLeave: (e: ReactMouseEvent) => void };
  /** Spread on every popup the handle opens in its own portal (its menu, a submenu), so moving onto them keeps the handle. */
  partProps: { "data-block-handle-part": ""; onPointerLeave: (e: ReactMouseEvent) => void };
  /** Spread on the button that drags. */
  dragProps: {
    draggable: true;
    onDragStart: (e: DragEvent<HTMLElement>) => void;
  };
}

/**
 * The handle beside a block (`⋮⋮`): which block the pointer is on, a way to drag it, and its menu.
 * Needs `defineBlockHandle`.
 *
 * The handle shows for the block under the pointer and hides while you type; another peer's edit
 * moves it with its block. Put it in a popover of your own, open while `open` and anchored to
 * `anchor` (to the block's left), spread `popupProps` on it and `partProps` on every popup it
 * opens: the pointer leaving the text, the handle or a popup for another of them keeps the handle,
 * and leaving for anywhere else, with no button down, hides it. Spread `dragProps` on the button
 * that drags. Dragging moves the block where it's dropped; `defineDropIndicator` (in
 * `defineBasicExtension`) shows where.
 *
 * Its menu acts on the selection: opening it from the handle (`setMenuOpen(true)`) selects the
 * block, and ⌘/ opens it from the text for the block with the cursor, so a keyboard reaches every
 * action the handle has. `menuOpen` and `setMenuOpen` are Base UI's `open` and `onOpenChange`.
 * `openedFromKeyboard` says to put focus back in the text when it closes.
 */
export function useBlockHandle(): UseBlockHandle {
  const view = useEditorView();
  const editable = useEditable();
  // The hovered block is kept outside the state, so a pointer crossing blocks renders this alone.
  const hover = view ? blockHoverOf(view) : null;
  const hovered = useSyncExternalStore(hover?.subscribe ?? noStore, hover?.get ?? nothing, nothing);
  const { menu, dragging } = useEditorState((state) => {
    const value = blockHandleOf(state);
    if (!value) throw new Error("useBlockHandle needs defineBlockHandle() in the editor's extension.");
    return value;
  }, shallowEqual);
  const menuOpen = menu !== null;
  // While the menu is open it acts on the selection, so the handle stays on the selection's block.
  const pos = useEditorState((state) => (menuOpen ? (blockRangeOf(state)?.from ?? null) : hovered));
  // The handle's blocks are found again when the document's size or the selected blocks change, not
  // on every keystroke: typing hides the handle anyway.
  const size = useEditorState((state) => state.doc.content.size);
  const whole = useEditorState(wholeOf, sameRange);
  const block = useMemo(() => (view && pos !== null && pos <= size ? blockFor(view.state, pos, whole) : null), [view, pos, size, whole]);

  const setMenuOpen = useCallback(
    (open: boolean) => {
      if (!view) return;
      const command = !open ? closeBlockMenu : block ? sequence(selectBlock(block), openBlockMenu) : openBlockMenu;
      command(view.state, view.dispatch);
    },
    [view, block],
  );

  const select = useCallback(() => !!view && !!block && selectBlock(block)(view.state, view.dispatch), [view, block]);

  const onDragStart = useCallback(
    (e: DragEvent<HTMLElement>) => {
      if (!view || !block || !selectBlock(block)(view.state, view.dispatch)) return e.preventDefault();
      dragBlock(view, e.dataTransfer, blockFor(view.state, block.from) ?? block);
    },
    [view, block],
  );

  // Leaving the text, the handle or a popup of it for another of them keeps the handle; leaving for
  // anywhere else hides it, unless a button is down (a press on the handle may be starting a drag)
  // or the menu is open (it acts on the selection, not on the pointer).
  const leave = useCallback(
    (e: { relatedTarget: EventTarget | null; buttons: number }) => {
      const to = e.relatedTarget;
      if (!view || view.isDestroyed || e.buttons || isPart(to) || (isNode(to) && view.dom.contains(to))) return;
      if (!blockHandleOf(view.state)?.menu) hideBlockHandle(view.state, view.dispatch);
    },
    [view],
  );
  useEffect(() => {
    const dom = view?.dom;
    if (!dom) return;
    dom.addEventListener("mouseleave", leave);
    return () => dom.removeEventListener("mouseleave", leave);
  }, [view, leave]);

  const partProps = useMemo(() => ({ "data-block-handle-part": "" as const, onPointerLeave: leave }), [leave]);
  return {
    open: !!view && editable && block !== null && !dragging,
    block,
    anchor: useMemo(() => (view && block ? blockAnchor(view, block.from) : null), [view, block]),
    menuOpen,
    setMenuOpen,
    openedFromKeyboard: menu === "keyboard",
    select,
    dragging,
    popupProps: useMemo(() => ({ "data-slot": "block-handle" as const, ...partProps }), [partProps]),
    partProps,
    dragProps: { draggable: true as const, onDragStart },
  };
}
