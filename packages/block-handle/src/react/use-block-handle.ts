import { Priority, defineKeymap, definePlugin, withPriority } from "@editor-components/core";
import { type BlockRange, blockRange, blockRangeAt } from "@editor-components/extensions/block-actions";
import { NodeSelection, Plugin, Selection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type DragEvent, type MouseEvent as ReactMouseEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEditable, useEditorState, useEditorView, useExtension, type VirtualAnchor } from "@editor-components/react";

/** Options for `useBlockHandle`. */
export interface UseBlockHandleOptions {
  /** The key that opens the block's menu from the text, as ProseMirror names it. Default `Mod-/`. */
  menuKey?: string;
}

/** Marks the handle and its menu, so the pointer moving onto them from the text keeps the handle. */
export const BLOCK_HANDLE_PART = "data-block-handle";
const inHandle = (target: EventTarget | null) => target instanceof Element && !!target.closest(`[${BLOCK_HANDLE_PART}]`);

/** The block under the pointer: a list item rather than its paragraph, and one block of several selected. */
function blockAtPoint(view: EditorView, x: number, y: number): number | null {
  const box = view.dom.getBoundingClientRect();
  // The handle sits in the margin, so a point there counts as the line beside it.
  const hit = view.posAtCoords({ left: Math.min(Math.max(x, box.left + 1), box.right - 1), top: y });
  if (!hit) return null;
  const { doc } = view.state;
  const inside = hit.inside >= 0 ? doc.nodeAt(hit.inside) : null;
  // An atom (a divider, an image, an equation) is its own block.
  const range = inside?.isBlock && inside.isAtom ? blockRangeAt(view.state, hit.inside) : blockRange(view.state, Selection.near(doc.resolve(hit.pos)));
  return range ? range.from : null;
}

/**
 * The screen box of the block at `pos`'s first line, so a handle centred on it lines up with the
 * text however much padding the block has above it (a heading's space). An atom (a divider, an
 * image) is its whole box.
 */
function blockAnchor(view: EditorView, pos: number): VirtualAnchor {
  return {
    getBoundingClientRect: () => {
      if (view.isDestroyed) return new DOMRect();
      const dom = view.nodeDOM(pos);
      if (!(dom instanceof HTMLElement)) return new DOMRect();
      const rect = dom.getBoundingClientRect();
      if (view.state.doc.nodeAt(pos)?.isAtom) return rect;
      const style = getComputedStyle(dom);
      const top = rect.top + (Number.parseFloat(style.borderTopWidth) || 0) + (Number.parseFloat(style.paddingTop) || 0);
      const line = Number.parseFloat(style.lineHeight) || (Number.parseFloat(style.fontSize) || 16) * 1.2;
      return new DOMRect(rect.left, top, rect.width, Math.min(line, rect.bottom - top));
    },
    contextElement: view.dom,
  };
}

/**
 * The handle beside a block (`⋮⋮`): which block the pointer is on, a way to drag it, and its menu.
 *
 * The handle shows for the block under the pointer and hides while you type; a collaborator's edit
 * (one with `addToHistory: false`) moves it with its block. Put it in a popover
 * of your own, open while `open` and anchored to `anchor` (to the block's left), and spread
 * `partProps` on it and on every popup it opens, so moving onto them doesn't count as leaving.
 * Spread `dragProps` on the button that drags. Dragging moves the block where it's dropped; add
 * `prosemirror-dropcursor` to show where.
 *
 * Its menu acts on the selection: opening it from the handle selects the block (`select()`), and
 * ⌘/ (`menuKey`) opens it from the text for the block with the cursor, so a keyboard reaches every
 * action the handle has. `menuOpen` and `setMenuOpen` are Base UI's `open` and `onOpenChange`.
 * `openedFromKeyboard` says to put focus back in the text when it closes.
 */
export function useBlockHandle({ menuKey = "Mod-/" }: UseBlockHandleOptions = {}): UseBlockHandle {
  const view = useEditorView();
  const editable = useEditable();
  const [hovered, setHovered] = useState<number | null>(null);
  const [menuOpen, setMenuOpenState] = useState(false);
  const [openedFromKeyboard, setOpenedFromKeyboard] = useState(false);
  const [dragging, setDragging] = useState(false);
  // While the handle is pressed it stays on its block: the pointer leaves it before a drag begins,
  // and a handle that followed it to another block would take the drag's source away with it.
  const pressed = useRef(false);
  const doc = useEditorState((state) => state.doc);
  // While the menu is open it acts on the selection, so the handle stays on the selection's block.
  const selected = useEditorState((state) => (menuOpen ? (blockRange(state)?.from ?? null) : null));
  // Blocks selected whole (a block selection, a selected node): the handle of any of them is for all of them.
  const whole = useEditorState(
    (state) => (state.selection instanceof TextSelection ? null : blockRange(state)),
    (a, b) => a?.from === b?.from && a?.to === b?.to && a?.parent === b?.parent,
  );

  // Typing hides the handle, as the pointer hasn't moved to a block since. An edit kept out of
  // history (a collaborator's, a sync's) only moves the block, so the handle follows it there.
  const draggingRef = useRef(false);
  draggingRef.current = dragging;
  useExtension(
    useMemo(
      () =>
        definePlugin(
          new Plugin({
            appendTransaction(trs) {
              if (!trs.some((tr) => tr.docChanged)) return null;
              setHovered((pos) => {
                for (const tr of trs) {
                  if (pos === null || !tr.docChanged) continue;
                  if (tr.getMeta("addToHistory") !== false) {
                    if (!draggingRef.current) pos = null;
                    continue;
                  }
                  const mapped = tr.mapping.mapResult(pos, 1);
                  pos = mapped.deletedAfter ? null : mapped.pos;
                }
                return pos;
              });
              return null;
            },
          }),
        ),
      [],
    ),
  );

  useEffect(() => {
    const dom = view?.dom;
    if (!dom) return;
    let frame = 0;
    const move = (e: MouseEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!view.isDestroyed && !pressed.current) setHovered(blockAtPoint(view, e.clientX, e.clientY));
      });
    };
    const leave = (e: MouseEvent) => {
      cancelAnimationFrame(frame);
      if (!pressed.current && !inHandle(e.relatedTarget)) setHovered(null);
    };
    dom.addEventListener("mousemove", move);
    dom.addEventListener("mouseleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      dom.removeEventListener("mousemove", move);
      dom.removeEventListener("mouseleave", leave);
    };
  }, [view]);

  const setMenuOpen = useCallback((open: boolean) => {
    setOpenedFromKeyboard(false);
    setMenuOpenState(open);
  }, []);

  useExtension(
    useMemo(
      () =>
        withPriority(
          defineKeymap({
            [menuKey]: (state) => {
              if (!blockRange(state)) return false;
              setMenuOpenState(true);
              setOpenedFromKeyboard(true);
              return true;
            },
          }),
          Priority.high,
        ),
      [menuKey],
    ),
  );

  const pos = menuOpen ? selected : hovered;
  // The block where it is in this document; a hovered one is forgotten when you type and mapped through a collaborator's edit, a selected one follows the selection.
  const block: BlockRange | null = useMemo(() => {
    if (pos === null || !view || pos > doc.content.size) return null;
    const one = blockRangeAt(view.state, pos);
    return one && whole && whole.from <= one.from && one.to <= whole.to ? whole : one;
  }, [pos, view, doc, whole]);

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

  // The press ends at the button's release, or when it becomes a drag, which holds the block from then on.
  const release = useCallback(() => {
    pressed.current = false;
    window.removeEventListener("mouseup", release, true);
  }, []);
  const onMouseDown = useCallback(
    (e: ReactMouseEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      pressed.current = true;
      window.addEventListener("mouseup", release, true);
    },
    [release],
  );
  useEffect(() => release, [release]);

  const onDragStart = useCallback(
    (e: DragEvent<HTMLElement>) => {
      release();
      if (!view || !block || !select()) return e.preventDefault();
      const slice = view.state.selection.content();
      const { dom, text } = view.serializeForClipboard(slice);
      e.dataTransfer.clearData();
      e.dataTransfer.setData("text/html", dom.innerHTML);
      e.dataTransfer.setData("text/plain", text);
      e.dataTransfer.effectAllowed = "copyMove";
      const image = dragImage(view, block);
      if (image) e.dataTransfer.setDragImage(image, 0, 0);
      // ProseMirror's own drop moves what `dragging` holds: the selected block.
      view.dragging = { slice, move: true };
      // A menu that opens on press opened with the press that started the drag; a drag is not a click.
      setMenuOpen(false);
      setDragging(true);
    },
    [view, block, select, setMenuOpen, release],
  );
  const onDragEnd = useCallback(() => {
    if (view) view.dragging = null;
    setDragging(false);
    setHovered(null);
  }, [view]);
  // The handle hides while a block is dragged, so the button that started the drag may be gone when
  // it ends, and its dragend with it. End it after the drop has been handled (bubbling, so ProseMirror
  // still sees what was dragged), or at the first mouse move after a drag that dropped nowhere.
  // A drop just above the first block, below the last, or in the gutter beside them lands outside the
  // editor's element, where ProseMirror never sees it. While a block is dragged, such an event is
  // passed on to the editor at the nearest point inside its first or last block, so the drop cursor
  // shows there and the block moves to the start or the end. It listens last (bubbling, on the
  // window) and leaves alone what something nearer took first: a drop beside a block, which the
  // columns plugin takes past a block's edge, would otherwise be pulled inside and land between blocks.
  useEffect(() => {
    if (!dragging || !view) return;
    const forward = (e: globalThis.DragEvent) => {
      if (typeof DragEvent === "undefined" || view.isDestroyed || e.defaultPrevented) return;
      if (e.target instanceof Node && view.dom.contains(e.target)) return;
      const point = nearestInside(view.dom, e.clientX, e.clientY);
      if (!point) return;
      e.preventDefault();
      e.stopPropagation();
      view.dom.dispatchEvent(new DragEvent(e.type, { bubbles: true, cancelable: true, clientX: point.x, clientY: point.y, dataTransfer: e.dataTransfer }));
    };
    window.addEventListener("dragover", forward);
    window.addEventListener("drop", forward);
    return () => {
      window.removeEventListener("dragover", forward);
      window.removeEventListener("drop", forward);
    };
  }, [dragging, view]);
  useEffect(() => {
    if (!dragging) return;
    const end = () => onDragEnd();
    window.addEventListener("drop", end);
    window.addEventListener("dragend", end);
    window.addEventListener("mousemove", end);
    return () => {
      window.removeEventListener("drop", end);
      window.removeEventListener("dragend", end);
      window.removeEventListener("mousemove", end);
    };
  }, [dragging, onDragEnd]);

  const onMouseLeave = useCallback(
    (e: ReactMouseEvent<HTMLElement>) => {
      const to = e.relatedTarget;
      if (!menuOpen && !pressed.current && !(to instanceof Node && view?.dom.contains(to)) && !inHandle(to)) setHovered(null);
    },
    [menuOpen, view],
  );

  return {
    open: !!view && editable && block !== null && !dragging,
    block,
    anchor: useMemo(() => (view && block ? blockAnchor(view, block.from) : null), [view, block]),
    menuOpen,
    setMenuOpen,
    openedFromKeyboard,
    select,
    dragging,
    partProps: { [BLOCK_HANDLE_PART]: "", onMouseLeave },
    dragProps: { draggable: true as const, onMouseDown, onDragStart, onDragEnd },
  };
}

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
  /** The menu was opened from the keyboard (`menuKey`): put focus back in the text when it closes. */
  openedFromKeyboard: boolean;
  /** Select the handle's blocks, as the menu acts on the selection. Returns whether it could. */
  select: () => boolean;
  dragging: boolean;
  /** Spread on the handle's popup and every popup it opens (its menu, a submenu). */
  partProps: { [BLOCK_HANDLE_PART]: ""; onMouseLeave: (e: ReactMouseEvent<HTMLElement>) => void };
  /** Spread on the button that drags. */
  dragProps: {
    draggable: true;
    onMouseDown: (e: ReactMouseEvent<HTMLElement>) => void;
    onDragStart: (e: DragEvent<HTMLElement>) => void;
    onDragEnd: () => void;
  };
}

/**
 * What a drag shows under the pointer: the block, or for several a copy of them all, put in the page
 * for the moment the browser takes its picture.
 */
function dragImage(view: EditorView, block: BlockRange): Element | null {
  const first = view.nodeDOM(block.from);
  if (!(first instanceof HTMLElement) || block.endIndex - block.startIndex < 2) return first instanceof Element ? first : null;
  const stack = document.createElement("div");
  stack.style.cssText = `position:fixed;top:-10000px;left:0;width:${first.offsetWidth}px;pointer-events:none`;
  stack.className = view.dom.className;
  stack.setAttribute("data-slot", view.dom.getAttribute("data-slot") ?? "");
  for (let i = block.startIndex, pos = block.from; i < block.endIndex; i++) {
    const dom = view.nodeDOM(pos);
    if (dom instanceof HTMLElement) stack.append(dom.cloneNode(true));
    pos += block.parent.child(i).nodeSize;
  }
  // Inside the editor's parent, so its tokens and styles apply to the copy.
  (view.dom.parentElement ?? document.body).append(stack);
  setTimeout(() => stack.remove());
  return stack;
}

/** How far outside the editor a drop still counts as near it: beside it (the handle's gutter), above and below. */
const NEAR = { side: 64, above: 120, below: 240 };

/**
 * A point inside `dom`'s first or last block for a point near `dom` but outside it: above the first
 * block, below the last, or beside them. Null when the point is too far away to mean the editor.
 */
function nearestInside(dom: HTMLElement, x: number, y: number): { x: number; y: number } | null {
  const rect = dom.getBoundingClientRect();
  if (x < rect.left - NEAR.side || x > rect.right + NEAR.side || y < rect.top - NEAR.above || y > rect.bottom + NEAR.below) return null;
  const first = dom.firstElementChild?.getBoundingClientRect();
  const last = dom.lastElementChild?.getBoundingClientRect();
  if (!first || !last) return null;
  const inside = Math.min(Math.max(x, rect.left + 8), rect.right - 8);
  if (y <= first.top) return { x: inside, y: first.top + 2 };
  if (y >= last.bottom) return { x: inside, y: last.bottom - 2 };
  return { x: inside, y };
}
