import { addBlock } from "@editor-components/extensions/block-actions";
import { sequence } from "@editor-components/core";
import { useEditorView } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import { type ComponentPropsWithRef, cloneElement, createContext, type ReactElement, type ReactNode, useContext, useRef } from "react";
import { BlockHandleLabels } from "./labels";
import type { UseBlockHandle } from "./use-block-handle";

const HandleContext = createContext<UseBlockHandle | null>(null);

function useHandle(part: string): UseBlockHandle {
  const value = useContext(HandleContext);
  if (!value) throw new Error(`<BlockHandle.${part}> must be inside <BlockHandle.Root>.`);
  return value;
}

/**
 * Gives the parts the handle from `useBlockHandle`. It renders nothing of its own and positions
 * nothing: put the parts in a popover of yours, open while `open` and anchored to `anchor`, with
 * `popupProps` on its popup.
 */
export function Root({ value, children }: { value: UseBlockHandle; children?: ReactNode }) {
  return <HandleContext.Provider value={value}>{children}</HandleContext.Provider>;
}

type ButtonProps = ComponentPropsWithRef<"button">;

/** A `<button>` with the part's props, or `render` with them over its own, as Base UI's `render`. */
function Button({ render, ...props }: ButtonProps & { render?: ReactElement<ButtonProps> }) {
  return render ? cloneElement(render, props) : <button type="button" {...props} />;
}

/** Type `text` at the cursor, as a person would. */
const typeText =
  (text: string): Command =>
  (state, dispatch) => {
    dispatch?.(state.tr.insertText(text));
    return true;
  };

/** Props for `BlockHandle.Add`. */
export interface AddProps extends ButtonProps {
  /**
   * Text typed into the new block, as a person would type it: `"/"` opens a slash menu on it.
   * Nothing by default.
   */
  insertText?: string;
  /**
   * What to render instead of a `<button>`, as Base UI's `render`: a button of your own, or a
   * tooltip's trigger. The part's props go on it, over its own.
   */
  render?: ReactElement<ButtonProps>;
}

/**
 * The + beside the block: a click adds an empty block below it (⌥-click, above), another item of
 * its kind beside a list item, and puts the cursor in it. A press keeps the text's focus.
 * `data-slot="block-handle-add"`.
 */
export function Add({ insertText, onMouseDown, onClick, ...props }: AddProps) {
  const handle = useHandle("Add");
  const labels = useContext(BlockHandleLabels);
  const view = useEditorView();
  return (
    <Button
      aria-label={labels.add}
      data-slot="block-handle-add"
      {...props}
      onMouseDown={(e) => {
        e.preventDefault();
        onMouseDown?.(e);
      }}
      onClick={(e) => {
        onClick?.(e);
        const { block } = handle;
        if (!view || !block) return;
        const add = addBlock(block.from, { above: e.altKey });
        if (!(insertText ? sequence(add, typeText(insertText)) : add)(view.state, view.dispatch)) return;
        view.focus();
      }}
    />
  );
}

/** Props for `BlockHandle.Drag`. */
export interface DragProps extends ButtonProps {
  /**
   * What to render instead of a `<button>`, as Base UI's `render`: the trigger of the block's menu
   * (`<Menu.Trigger />`), so the same button drags and opens it. The part's props go on it, over its own.
   */
  render?: ReactElement<ButtonProps>;
}

/**
 * The ⋮⋮ beside the block: dragging it moves the block, and a click (not the press, which may
 * start a drag) selects the block and opens its menu (`setMenuOpen(true)`), or leaves it closed
 * when the press found it open. `data-slot="block-handle-drag"`, `data-dragging` while a block is
 * dragged.
 */
export function Drag({ onMouseDown, onDragStart, onClick, ...props }: DragProps) {
  const handle = useHandle("Drag");
  const labels = useContext(BlockHandleLabels);
  // Whether the menu was open when the handle was pressed, so the click that ends the press toggles it.
  const openAtPress = useRef(false);
  return (
    <Button
      aria-label={labels.drag}
      data-slot="block-handle-drag"
      data-dragging={handle.dragging || undefined}
      {...props}
      draggable
      onMouseDown={(e) => {
        openAtPress.current = handle.menuOpen;
        onMouseDown?.(e);
      }}
      onDragStart={(e) => {
        handle.dragProps.onDragStart(e);
        onDragStart?.(e);
      }}
      onClick={(e) => {
        onClick?.(e);
        // A pointer's click (a key's has no detail, and the menu handles it); a drag ends in none.
        if (e.detail === 0 || openAtPress.current) return;
        handle.setMenuOpen(true);
      }}
    />
  );
}
