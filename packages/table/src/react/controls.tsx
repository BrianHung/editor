import type { TableAxis } from "@editor-components/table";
import { type ComponentPropsWithoutRef, createContext, type ReactNode, useContext } from "react";
import { mergeProps } from "react-aria";
import type { UseTableControls } from "./use-table-controls";

const Context = createContext<UseTableControls | null>(null);

function useControls(part: string) {
  const context = useContext(Context);
  if (!context) throw new Error(`<TableControls.${part}> must be inside <TableControls.Root>.`);
  return context;
}

/**
 * Controls over the editor's tables, from `useTableControls()`: a grip for the hovered row and
 * column, which selects the line and opens its menu, and "+" bars that add a row or column at the
 * end. The parts are buttons with their behaviour and labels, not placed: put each where
 * `tableAnchor(controls.hovered, part, axis, controls.dragging)` says (Base UI's `Positioner anchor`), shown while
 * `controls.hovered` is. The menu is yours too: open while `controls.menuOpen` (Base UI's `open`,
 * with `controls.setMenuOpen` its `onOpenChange`), anchored to `controls.menu.anchor`, its items
 * calling `controls.act`.
 */
export function Root({ value, children }: { value: UseTableControls; children?: ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/**
 * The grip of the hovered row (axis "row") or column (axis "column"): clicked, it opens its menu;
 * dragged, it moves its line. `data-dragging` while it's dragged.
 */
export function Grip({ axis, onClick, ...props }: { axis: TableAxis } & ComponentPropsWithoutRef<"button">) {
  const { hovered: h, menu, setMenuOpen, dragging, moving, getMoveProps } = useControls("Grip");
  if (!h || dragging) return null;
  const line = axis === "row" ? h.row : h.column;
  return (
    <button
      type="button"
      aria-haspopup="menu"
      aria-expanded={menu?.line.axis === axis}
      aria-label={`${axis === "row" ? "Row" : "Column"} ${line.index + 1} options`}
      {...mergeProps(props, getMoveProps(axis))}
      data-slot="table-grip"
      data-axis={axis}
      data-active={menu?.line.axis === axis ? "" : undefined}
      data-dragging={moving?.axis === axis ? "" : undefined}
      // Clicking keeps the text's focus, so the line it selects shows as selected.
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) setMenuOpen(true, { axis, trigger: e.currentTarget });
      }}
    />
  );
}

/**
 * The "+" bar that adds a row under the hovered table (axis "row") or a column at its right
 * ("column"); dragged, it adds several, or back in removes the empty ones at the end. `data-near`
 * while the pointer is in the last column (or the last row, outside the last column); `data-dragging` while it's dragged.
 */
export function Add({ axis, onClick, ...props }: { axis: TableAxis } & ComponentPropsWithoutRef<"button">) {
  const { hovered: h, append, dragging, getDragProps } = useControls("Add");
  if (!h) return null;
  const lastColumn = h.column.index === h.column.count - 1;
  const near = axis === "column" ? lastColumn : h.row.index === h.row.count - 1 && !lastColumn;
  return (
    <button
      type="button"
      aria-label={axis === "row" ? "Add a row" : "Add a column"}
      {...mergeProps(props, getDragProps([axis]))}
      data-slot="table-add"
      data-axis={axis}
      data-near={near ? "" : undefined}
      data-dragging={dragging?.includes(axis) ? "" : undefined}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) append(axis);
      }}
    />
  );
}

/**
 * The line between rows (or columns) a grip's drag would drop its line on, while one is dragged. Put it
 * at `controls.moving.anchor`; hidden from assistive technology, as the drag is a pointer's.
 */
export function Drop(props: ComponentPropsWithoutRef<"div">) {
  const { moving } = useControls("Drop");
  if (!moving || moving.to === moving.from) return null;
  return <div aria-hidden {...props} data-slot="table-drop" data-axis={moving.axis} />;
}

const BOTH: readonly TableAxis[] = ["row", "column"];

/**
 * The hovered table's bottom-right corner, to drag out rows and columns at once (or back in, to
 * remove the empty ones). Put it at `tableAnchor(controls.hovered, "corner", "row", controls.dragging)`. Only a pointer's: the
 * keyboard adds and deletes lines from the grips' menus, so it's hidden from assistive technology.
 */
export function Corner(props: ComponentPropsWithoutRef<"div">) {
  const { hovered, dragging, getDragProps } = useControls("Corner");
  if (!hovered) return null;
  return <div aria-hidden {...mergeProps(props, getDragProps(BOTH))} data-slot="table-corner" data-dragging={dragging?.length === 2 ? "" : undefined} />;
}
