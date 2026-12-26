import { blockHandleOf, blockHandle } from "@editor-components/block-handle";
import { type ChangeSource, Command, editorError, isDOMElement, isDOMNode, markSource, mode } from "@editor-components/core";

import { type BlockRange, blockActions } from "@editor-components/extensions/block-actions";
import { useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { type EditorState, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useEditorEventListener } from "@handlewithcare/react-prosemirror";
import { type DragEvent, type MouseEvent as ReactMouseEvent, useCallback, useMemo, useSyncExternalStore } from "react";

/**
 * The screen box of the block at `pos`'s first line, so a handle centred on it lines up with the
 * text however much padding the block has above it (a heading's space). A block of blocks (a list
 * item, a quote) has its first line in its first text block; a list item starts at its marker. An
 * atom (a divider, an image) is its whole box.
 */
function blockAnchor(view: EditorView, pos: number): VirtualAnchor {
  return {
    getBoundingClientRect: () => {
      if (view.isDestroyed) return new DOMRect();
      const block = view.nodeDOM(pos);
      if (!isDOMElement(block)) return new DOMRect();
      const box = block.getBoundingClientRect();
      // A list item's marker is outside its box, in its list's padding: the handle goes before the marker.
      const left = block.matches("li") && block.parentElement ? Math.min(box.left, block.parentElement.getBoundingClientRect().left) : box.left;
      const outer = new DOMRect(left, box.top, box.right - left, box.height);
      let at = pos;
      let node = view.state.doc.nodeAt(pos);
      if (node?.isAtom) return outer;
      while (node && !node.isTextblock && node.firstChild?.isBlock && !node.firstChild.isAtom) {
        at += 1;
        node = node.firstChild;
      }
      const dom = view.nodeDOM(at);
      const first = isDOMElement(dom) ? dom : block;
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
const wholeOf = (state: EditorState) => (state.selection instanceof TextSelection ? null : blockActions.rangeOf(state));
/** Whether two ranges cover the same blocks at the same places, whatever their text now holds. */
const sameRange = (a: BlockRange | null, b: BlockRange | null) =>
  a?.from === b?.from && a?.to === b?.to && a?.startIndex === b?.startIndex && a?.endIndex === b?.endIndex;

/** The handle's blocks at `pos`: the block there, or all the blocks selected whole (`whole`) when it is one of them. */
function blockFor(state: EditorState, pos: number, whole = wholeOf(state)): BlockRange | null {
  const one = blockActions.rangeAt(state, pos);
  return one && whole && whole.from <= one.from && one.to <= whole.to ? whole : one;
}

/** Select `block` as a node (`blockActions.selectAt`), so the menu's actions and a drag act on it; blocks already selected whole stay so. */
const selectHandleBlock =
  (block: BlockRange): Command =>
  (state, dispatch, view) =>
    sameRange(block, wholeOf(state)) || blockActions.selectAt(block.from)(state, dispatch, view);

/** Whether `target` is the handle or a popup it opened (`popupProps`, `partProps`). */
const isPart = (target: EventTarget | null) => isDOMElement(target) && !!target.closest("[data-block-handle-part]");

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
  /**
   * The handle was shown by a finger's tap. A finger's next tap goes where it looks, so put the
   * handle beside the line or above it (`side="top"`), never over its text, which it would cover
   * and whose tap it would take.
   */
  touch: boolean;
  /** Whether the block's menu is open. */
  menuOpen: boolean;
  /**
   * Open or close the menu: a menu's `onOpenChange`, whose details are the `source`, which says why.
   * Opening selects the handle's blocks too, as the menu acts on the selection, in one transaction.
   */
  setMenuOpen: (open: boolean, source?: ChangeSource) => void;
  /** The menu was opened from the keyboard (`blockHandle.openMenu`): put focus back in the text when it closes. */
  openedFromKeyboard: boolean;
  /** Select the handle's blocks, as the menu and a drag act on the selection. Returns whether it could. */
  select: () => boolean;
  /** Whether its blocks are being dragged. */
  dragging: boolean;
  /**
   * Spread on the handle's popup: its `data-slot`, `data-touch` while a finger showed it (`touch`),
   * for a look to give its buttons a finger's target, and what keeps the handle while the pointer is on it.
   */
  popupProps: { "data-slot": "block-handle"; "data-touch": "" | undefined; "data-block-handle-part": ""; onPointerLeave: (e: ReactMouseEvent) => void };
  /** Spread on every popup the handle opens in its own portal (its menu, a submenu), so moving onto them keeps the handle. */
  partProps: { "data-block-handle-part": ""; onPointerLeave: (e: ReactMouseEvent) => void };
  /** Spread on the button that drags. */
  dragProps: {
    draggable: true;
    onDragStart: (e: DragEvent<HTMLElement>) => void;
  };
}

/**
 * The handle beside the block under the pointer (`⋮⋮`), with props for its popover, its popups and
 * its drag button, and its menu, for `blockHandle`.
 */
export function useBlockHandle(): UseBlockHandle {
  const view = useEditorView();
  const editable = useEditorState(mode.isEditable);
  // The hovered block is kept outside the state, so a pointer crossing blocks renders this alone.
  const hover = view ? blockHandle.hoverOf(view) : null;
  const hovered = useSyncExternalStore(hover?.subscribe ?? noStore, hover?.get ?? nothing, nothing);
  const { menu, dragging } = useEditorState((state) => {
    const value = blockHandleOf(state);
    if (!value) throw editorError("block-handle/missing-extension", "useBlockHandle needs blockHandle() in the editor's extension.");
    return value;
  });
  const menuOpen = menu !== null;
  // While the menu is open it acts on the selection, so the handle stays on the selection's block.
  const pos = useEditorState((state) => (menuOpen ? (blockActions.rangeOf(state)?.from ?? null) : hovered));
  // The handle's blocks, a new value only when they move or become others, not on each keystroke in them.
  const block = useEditorState((state) => (pos !== null && pos < state.doc.content.size ? blockFor(state, pos) : null), sameRange);
  // Text selected in its block has the formatting toolbar over it: the handle steps aside until it is a cursor again.
  const selecting = useEditorState((state) => {
    const { selection } = state;
    return selection instanceof TextSelection && !selection.empty && !!block && block.from < selection.to && block.to > selection.from;
  });

  const setMenuOpen = useCallback(
    (open: boolean, source?: ChangeSource) => {
      if (!view) return;
      const command = !open
        ? blockHandle.closeMenu
        : block
          ? Command.sequence(selectHandleBlock(block), blockHandle.openMenuAtPointer)
          : blockHandle.openMenuAtPointer;
      command(view.state, source ? (tr) => view.dispatch(markSource(tr, source)) : view.dispatch);
    },
    [view, block],
  );

  const select = useCallback(() => !!view && !!block && selectHandleBlock(block)(view.state, view.dispatch), [view, block]);

  const onDragStart = useCallback(
    (e: DragEvent<HTMLElement>) => {
      if (!view || !block || !selectHandleBlock(block)(view.state, view.dispatch)) return e.preventDefault();
      blockHandle.drag(view, e.dataTransfer, blockFor(view.state, block.from) ?? block);
    },
    [view, block],
  );

  // Leaving the text, the handle or a popup of it for another of them keeps the handle; leaving for
  // anywhere else hides it, unless a button is down (a press on the handle may be starting a drag)
  // or the menu is open (it acts on the selection, not on the pointer). A finger "leaves" as it lifts,
  // which is a tap, not the pointer moving away.
  const leave = useCallback(
    (e: { relatedTarget: EventTarget | null; buttons: number; pointerType?: string }) => {
      const to = e.relatedTarget;
      if (!view || view.isDestroyed || e.buttons || e.pointerType === "touch" || isPart(to) || (isDOMNode(to) && view.dom.contains(to))) return;
      if (!blockHandleOf(view.state)?.menu) blockHandle.hide(view);
    },
    [view],
  );
  useEditorEventListener("mouseleave", (_view, event) => void leave(event));

  const partProps = useMemo(() => ({ "data-block-handle-part": "" as const, onPointerLeave: leave }), [leave]);
  const touch = !!hover?.byTouch;
  return {
    open: !!view && editable && block !== null && !dragging && (menuOpen || !selecting),
    block,
    anchor: useMemo(() => (view && block ? blockAnchor(view, block.from) : null), [view, block]),
    touch,
    menuOpen,
    setMenuOpen,
    openedFromKeyboard: menu === "keyboard",
    select,
    dragging,
    popupProps: useMemo(() => ({ "data-slot": "block-handle" as const, "data-touch": touch ? ("" as const) : undefined, ...partProps }), [partProps, touch]),
    partProps,
    dragProps: { draggable: true as const, onDragStart },
  };
}
