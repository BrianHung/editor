import { blockHandleOf, blockHoverOf, closeBlockMenu, dragBlock, hideBlockHandle, openBlockMenu } from "@editor-components/block-handle";
import { type BlockRange, blockRangeOf, blockRangeAt } from "@editor-components/extensions/block-actions";
import { NodeSelection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type DragEvent, type MouseEvent as ReactMouseEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { shallowEqual, useEditable, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";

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
      if (!(block instanceof HTMLElement)) return new DOMRect();
      const outer = block.getBoundingClientRect();
      let at = pos;
      let node = view.state.doc.nodeAt(pos);
      if (node?.isAtom) return outer;
      while (node && !node.isTextblock && node.firstChild?.isBlock && !node.firstChild.isAtom) {
        at += 1;
        node = node.firstChild;
      }
      const dom = view.nodeDOM(at);
      const first = dom instanceof HTMLElement ? dom : block;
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
  /** Open or close the menu: Base UI's `onOpenChange`. */
  setMenuOpen: (open: boolean) => void;
  /** The menu was opened from the keyboard (the `key` option): put focus back in the text when it closes. */
  openedFromKeyboard: boolean;
  /** Select the handle's blocks, as the menu acts on the selection. Returns whether it could. */
  select: () => boolean;
  dragging: boolean;
  /** Spread on the handle's popup: its `data-slot`, and what keeps the handle while the pointer is on it. */
  popupProps: { "data-slot": "block-handle"; onPointerEnter: () => void; onPointerLeave: () => void };
  /** Spread on every popup the handle opens in its own portal (its menu, a submenu), so moving onto them keeps the handle. */
  partProps: { onPointerEnter: () => void; onPointerLeave: () => void };
  /** Spread on the button that drags. */
  dragProps: {
    draggable: true;
    onMouseDown: (e: ReactMouseEvent<HTMLElement>) => void;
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
 * opens, so moving onto them doesn't count as leaving. Spread `dragProps` on the button that drags. Dragging
 * moves the block where it's dropped; `defineDropIndicator` (in `defineBasicExtension`) shows where.
 *
 * Its menu acts on the selection: opening it from the handle selects the block (`select()`), and
 * ⌘/ opens it from the text for the block with the cursor, so a keyboard reaches every action the
 * handle has. `menuOpen` and `setMenuOpen` are Base UI's `open` and `onOpenChange`.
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
  const doc = useEditorState((state) => state.doc);
  // While the menu is open it acts on the selection, so the handle stays on the selection's block.
  const selected = useEditorState((state) => (menuOpen ? (blockRangeOf(state)?.from ?? null) : null));
  // Blocks selected whole (a block selection, a selected node): the handle of any of them is for all of them.
  const whole = useEditorState(
    (state) => (state.selection instanceof TextSelection ? null : blockRangeOf(state)),
    (a, b) => a?.from === b?.from && a?.to === b?.to && a?.parent === b?.parent,
  );

  const pos = menuOpen ? selected : hovered;
  // The block where it is in this document.
  const block: BlockRange | null = useMemo(() => {
    if (pos === null || !view || pos > doc.content.size) return null;
    const one = blockRangeAt(view.state, pos);
    return one && whole && whole.from <= one.from && one.to <= whole.to ? whole : one;
  }, [pos, view, doc, whole]);

  const setMenuOpen = useCallback(
    (open: boolean) => {
      if (view) (open ? openBlockMenu : closeBlockMenu)(view.state, view.dispatch);
    },
    [view],
  );

  /** Select the block as a node, so the menu's actions and a drag act on it. */
  const select = useCallback(() => {
    if (!view || block === null) return false;
    // Blocks already selected whole stay selected, so the menu and a drag act on all of them.
    if (block === whole) return true;
    const node = view.state.doc.nodeAt(block.from);
    if (!node || !NodeSelection.isSelectable(node)) return false;
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, block.from)));
    return true;
  }, [view, block, whole]);

  // While the handle is pressed it stays on its block: the pointer leaves it before a drag begins,
  // and a handle that followed it away would take the drag's source with it.
  const pressed = useRef(false);
  /** The window the press is in, listened to for its release. */
  const pressedIn = useRef<Window | null>(null);
  const release = useCallback(() => {
    pressed.current = false;
    pressedIn.current?.removeEventListener("mouseup", release, true);
    pressedIn.current = null;
  }, []);
  const onMouseDown = useCallback(
    (e: ReactMouseEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      pressed.current = true;
      pressedIn.current = e.currentTarget.ownerDocument.defaultView;
      pressedIn.current?.addEventListener("mouseup", release, true);
    },
    [release],
  );
  useEffect(() => release, [release]);

  const onDragStart = useCallback(
    (e: DragEvent<HTMLElement>) => {
      release();
      if (!view || !block || !select()) return e.preventDefault();
      dragBlock(view, e.dataTransfer, block);
    },
    [view, block, select, release],
  );

  // Leaving the text for the handle or its menu, or the other way, leaves one and enters the next in
  // the same task, so leaving waits a moment for the entering that follows it.
  const onPart = useRef(false);
  const inText = useRef(false);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef({ menuOpen });
  useLayoutEffect(() => {
    latest.current = { menuOpen };
  });
  const leave = useCallback(() => {
    clearTimeout(leaving.current);
    leaving.current = setTimeout(() => {
      if (!view || view.isDestroyed || onPart.current || inText.current || pressed.current || latest.current.menuOpen) return;
      hideBlockHandle(view.state, view.dispatch, view);
    });
  }, [view]);
  useEffect(() => {
    const dom = view?.dom;
    if (!dom) return;
    const enter = () => {
      inText.current = true;
      // A part that unmounted under the pointer (a menu closing) never said it was left.
      onPart.current = false;
    };
    const exit = () => {
      inText.current = false;
      leave();
    };
    dom.addEventListener("mouseenter", enter);
    dom.addEventListener("mouseleave", exit);
    return () => {
      dom.removeEventListener("mouseenter", enter);
      dom.removeEventListener("mouseleave", exit);
      clearTimeout(leaving.current);
    };
  }, [view, leave]);
  const partProps = useMemo(
    () => ({
      onPointerEnter: () => {
        onPart.current = true;
      },
      onPointerLeave: () => {
        onPart.current = false;
        leave();
      },
    }),
    [leave],
  );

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
    dragProps: { draggable: true as const, onMouseDown, onDragStart },
  };
}
