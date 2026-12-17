import type { TableAxis } from "@editor-components/table";
import { keepFocus, Part, type PartProps } from "@editor-components/react";
import { createContext, forwardRef, type ReactNode, useContext } from "react";
import { mergeProps } from "react-aria";
import { useTableControlsLabels } from "./labels";
import type { UseTableControls } from "./use-table-controls";
import { editorError } from "@editor-components/core/internal";

const Context = createContext<UseTableControls | null>(null);

function useControls(part: string) {
  const context = useContext(Context);
  if (!context) throw editorError("table/outside-root", `<TableControls.${part}> must be inside <TableControls.Root>.`);
  return context;
}

/** Props for `TableControls.Root`. */
export interface RootProps {
  /** What `useTableControls()` returns, for the parts inside. */
  value: UseTableControls;
  /** The parts. */
  children?: ReactNode | undefined;
}

/**
 * Controls over the editor's tables, from `useTableControls()`: grips for the hovered row and
 * column and "+" bars, placed where `tableAnchor` says.
 */
export function Root({ value, children }: RootProps) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Props for `TableControls.Grip`. */
export interface GripProps extends PartProps<"button"> {
  /** Whether it is the hovered row's grip or the hovered column's. */
  axis: TableAxis;
}

/**
 * The grip of the hovered row (axis "row") or column (axis "column"): clicked, it opens its menu;
 * dragged, it moves its line. `data-dragging` while it's dragged.
 */
export const Grip = forwardRef<HTMLButtonElement, GripProps>(function Grip({ axis, onClick, onMouseDown, render, ...props }, ref) {
  const { hovered: h, menu, setMenuOpen, dragging, moving, getMoveProps } = useControls("Grip");
  const labels = useTableControlsLabels();
  if (!h || dragging) return null;
  const line = axis === "row" ? h.row : h.column;
  return (
    <Part render={render}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={menu?.line.axis === axis}
        aria-label={labels.grip(axis, line.index)}
        {...mergeProps(props, getMoveProps(axis))}
        ref={ref}
        data-slot="table-grip"
        data-axis={axis}
        data-active={menu?.line.axis === axis ? "" : undefined}
        data-dragging={moving?.axis === axis ? "" : undefined}
        // Clicking keeps the text's focus, so the line it selects shows as selected.
        onMouseDown={keepFocus(onMouseDown)}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) setMenuOpen(true, { axis, trigger: e.currentTarget });
        }}
      />
    </Part>
  );
});

/** Props for `TableControls.Add`. */
export interface AddProps extends PartProps<"button"> {
  /** Whether it adds rows under the table (`row`) or columns at its right (`column`). */
  axis: TableAxis;
}

/**
 * The "+" bar that adds a row under the hovered table (axis "row") or a column at its right
 * ("column"); dragged, it adds several, or back in removes the empty ones at the end. `data-near`
 * while the pointer is in the last column (or the last row, outside the last column); `data-dragging` while it's dragged.
 */
export const Add = forwardRef<HTMLButtonElement, AddProps>(function Add({ axis, onClick, onMouseDown, render, ...props }, ref) {
  const { hovered: h, append, dragging, getDragProps } = useControls("Add");
  const labels = useTableControlsLabels();
  if (!h) return null;
  const lastColumn = h.column.index === h.column.count - 1;
  const near = axis === "column" ? lastColumn : h.row.index === h.row.count - 1 && !lastColumn;
  return (
    <Part render={render}>
      <button
        type="button"
        aria-label={axis === "row" ? labels.addRow : labels.addColumn}
        {...mergeProps(props, getDragProps([axis]))}
        ref={ref}
        data-slot="table-add"
        data-axis={axis}
        data-near={near ? "" : undefined}
        data-dragging={dragging?.includes(axis) ? "" : undefined}
        onMouseDown={keepFocus(onMouseDown)}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) append(axis);
        }}
      />
    </Part>
  );
});

/**
 * The line between rows (or columns) a grip's drag would drop its line on, while one is dragged. Put it
 * at `controls.moving.anchor`; hidden from assistive technology, as the drag is a pointer's.
 */
export const Drop = forwardRef<HTMLDivElement, PartProps<"div">>(function Drop({ render, ...props }, ref) {
  const { moving } = useControls("Drop");
  if (!moving || moving.to === moving.from) return null;
  return (
    <Part render={render}>
      <div aria-hidden {...props} ref={ref} data-slot="table-drop" data-axis={moving.axis} />
    </Part>
  );
});

const BOTH: readonly TableAxis[] = ["row", "column"];

/**
 * The hovered table's bottom-right corner, to drag out rows and columns at once (or back in, to
 * remove the empty ones). Put it at `tableAnchor(controls.hovered, "corner", "row", controls.dragging)`. Only a pointer's: the
 * keyboard adds and deletes lines from the grips' menus, so it's hidden from assistive technology.
 */
export const Corner = forwardRef<HTMLDivElement, PartProps<"div">>(function Corner({ render, ...props }, ref) {
  const { hovered, dragging, getDragProps } = useControls("Corner");
  if (!hovered) return null;
  return (
    <Part render={render}>
      <div aria-hidden {...mergeProps(props, getDragProps(BOTH))} ref={ref} data-slot="table-corner" data-dragging={dragging?.length === 2 ? "" : undefined} />
    </Part>
  );
});
