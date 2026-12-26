import { blockActions } from "@editor-components/extensions/block-actions";
import { keepFocus, type PartDataAttributes, type PartProps, type PartState, useEditorView, usePhrase } from "@editor-components/react";
import { defaultAction, slotAttribute, usePart } from "@editor-components/react/utils";
import { createContext, forwardRef, type MouseEvent, type ReactNode, useContext, useRef } from "react";
import type { UseBlockHandle } from "./use-block-handle";
import { editorError } from "@editor-components/core";

const HandleContext = createContext<UseBlockHandle | null>(null);

function useHandle(part: string): UseBlockHandle {
  const value = useContext(HandleContext);
  if (!value) throw editorError("block-handle/outside-root", `<BlockHandle.${part}> must be inside <BlockHandle.Root>.`);
  return value;
}

/** Props for `BlockHandle.Root`. */
export interface RootProps {
  /** What `useBlockHandle()` returns, for the parts inside. */
  value: UseBlockHandle;
  /** The parts. */
  children?: ReactNode | undefined;
}

/**
 * Gives the parts the handle from `useBlockHandle`. It renders nothing of its own and positions
 * nothing: put the parts in a popover of yours, open while `open` and anchored to `anchor`, with
 * `popupProps` on its popup.
 */
export function Root({ value, children }: RootProps) {
  return <HandleContext.Provider value={value}>{children}</HandleContext.Provider>;
}

/** Props for `BlockHandle.Add`. */
export interface AddProps extends PartProps<"button"> {
  /**
   * Text typed into the new block, as a person would type it: `"/"` opens a slash menu on it.
   * Nothing by default.
   */
  insertText?: string | undefined;
}

/**
 * The + beside the block: a click adds an empty block below it (⌥-click, above), another item of
 * its kind beside a list item, and puts the cursor in it. A press keeps the text's focus.
 * `data-slot="block-handle-add"`.
 */
export const Add = forwardRef<HTMLButtonElement, AddProps>(function Add({ insertText, onMouseDown, onClick, render, ...props }, ref) {
  const handle = useHandle("Add");
  const say = usePhrase();
  const view = useEditorView();
  return usePart({
    render,
    ref,
    defaultTagName: "button",
    props: {
      type: "button",
      "aria-label": say("Add a block below"),
      "data-slot": "block-handle-add",
      ...props,
      onMouseDown: keepFocus(onMouseDown),
      onClick: defaultAction(onClick, (e) => {
        const { block } = handle;
        if (!view || !block) return;
        if (!blockActions.insertAt(block.from, { above: e.altKey })(view.state, view.dispatch)) return;
        // Typed in a transaction of its own: autocomplete opens a list only on text typed at the cursor.
        if (insertText) view.dispatch(view.state.tr.insertText(insertText));
        view.focus();
      }),
    },
  });
});

export const AddDataAttributes = slotAttribute satisfies PartDataAttributes;

/** The drag handle's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface DragState extends PartState {
  /** A block is being dragged. */
  dragging: boolean;
}

/**
 * Props for `BlockHandle.Drag`. Its `render` takes the trigger of the block's menu
 * (`<Menu.Trigger />`), so the same button drags and opens it.
 */
export type DragProps = PartProps<"button", DragState>;

/**
 * The ⋮⋮ beside the block: dragging it moves the block, and a click (not the press, which may
 * start a drag) selects the block and opens its menu (`setMenuOpen(true)`), or leaves it closed
 * when the press found it open. `data-slot="block-handle-drag"`, `data-dragging` while a block is
 * dragged.
 */
export const Drag = forwardRef<HTMLButtonElement, DragProps>(function Drag({ onMouseDown, onDragStart, onClick, render, ...props }, ref) {
  const handle = useHandle("Drag");
  const say = usePhrase();
  // Whether the menu was open when the handle was pressed, so the click that ends the press toggles it.
  const openAtPress = useRef(false);
  return usePart({
    render,
    ref,
    state: { dragging: handle.dragging } satisfies DragState,
    defaultTagName: "button",
    props: {
      type: "button",
      "aria-label": say("Block options"),
      "data-slot": "block-handle-drag",
      ...props,
      draggable: true,
      onMouseDown(e: MouseEvent<HTMLButtonElement>) {
        openAtPress.current = handle.menuOpen;
        onMouseDown?.(e);
      },
      onDragStart: defaultAction(onDragStart, handle.dragProps.onDragStart),
      onClick: defaultAction(onClick, (e) => {
        // A pointer's click (a key's has no detail, and the menu handles it); a drag ends in none.
        if (e.detail === 0 || openAtPress.current) return;
        handle.setMenuOpen(true);
      }),
    },
  });
});

export const DragDataAttributes = {
  ...slotAttribute,
  /** Present while a block is being dragged. */
  dragging: "data-dragging",
} as const satisfies PartDataAttributes<DragState>;
