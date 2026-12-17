import { addBlock } from "@editor-components/extensions/block-actions";
import { Part, type PartProps, type RenderProp, useEditorView } from "@editor-components/react";
import { createContext, forwardRef, type ReactNode, useContext, useRef } from "react";
import { useBlockHandleLabels } from "./labels";
import type { UseBlockHandle } from "./use-block-handle";
import { editorError } from "@editor-components/core/internal";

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

/** A `<button>` with the part's props, or what `render` draws with them. */
const Button = forwardRef<HTMLButtonElement, PartProps<"button">>(function Button({ render, ...props }, ref) {
  return (
    <Part render={render}>
      <button type="button" {...props} ref={ref} />
    </Part>
  );
});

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
export const Add = forwardRef<HTMLButtonElement, AddProps>(function Add({ insertText, onMouseDown, onClick, ...props }, ref) {
  const handle = useHandle("Add");
  const labels = useBlockHandleLabels();
  const view = useEditorView();
  return (
    <Button
      aria-label={labels.add}
      data-slot="block-handle-add"
      {...props}
      ref={ref}
      onMouseDown={(e) => {
        e.preventDefault();
        onMouseDown?.(e);
      }}
      onClick={(e) => {
        onClick?.(e);
        const { block } = handle;
        if (e.defaultPrevented || !view || !block) return;
        if (!addBlock(block.from, { above: e.altKey })(view.state, view.dispatch)) return;
        // Typed in a transaction of its own: autocomplete opens a list only on text typed at the cursor.
        if (insertText) view.dispatch(view.state.tr.insertText(insertText));
        view.focus();
      }}
    />
  );
});

/** Props for `BlockHandle.Drag`. */
export interface DragProps extends PartProps<"button"> {
  /**
   * What to render instead of a `<button>`, as Base UI's `render`: the trigger of the block's menu
   * (`<Menu.Trigger />`), so the same button drags and opens it.
   */
  render?: RenderProp<"button"> | undefined;
}

/**
 * The ⋮⋮ beside the block: dragging it moves the block, and a click (not the press, which may
 * start a drag) selects the block and opens its menu (`setMenuOpen(true)`), or leaves it closed
 * when the press found it open. `data-slot="block-handle-drag"`, `data-dragging` while a block is
 * dragged.
 */
export const Drag = forwardRef<HTMLButtonElement, DragProps>(function Drag({ onMouseDown, onDragStart, onClick, ...props }, ref) {
  const handle = useHandle("Drag");
  const labels = useBlockHandleLabels();
  // Whether the menu was open when the handle was pressed, so the click that ends the press toggles it.
  const openAtPress = useRef(false);
  return (
    <Button
      aria-label={labels.drag}
      data-slot="block-handle-drag"
      data-dragging={handle.dragging || undefined}
      {...props}
      ref={ref}
      draggable
      onMouseDown={(e) => {
        openAtPress.current = handle.menuOpen;
        onMouseDown?.(e);
      }}
      onDragStart={(e) => {
        onDragStart?.(e);
        if (!e.defaultPrevented) handle.dragProps.onDragStart(e);
      }}
      onClick={(e) => {
        onClick?.(e);
        // A pointer's click (a key's has no detail, and the menu handles it); a drag ends in none.
        if (e.defaultPrevented || e.detail === 0 || openAtPress.current) return;
        handle.setMenuOpen(true);
      }}
    />
  );
});
