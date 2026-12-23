import type { TableAxis } from "@editor-components/table";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { keepFocus, usePhrase } from "@editor-components/react";
import { defaultAction } from "@editor-components/react/utils";
import { createContext, forwardRef, type ReactNode, useContext } from "react";
import type { UseTableControls } from "./use-table-controls";
import { editorError } from "@editor-components/core";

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
export interface GripProps extends useRender.ComponentProps<"button"> {
  /** Whether it is the hovered row's grip or the hovered column's. */
  axis: TableAxis;
}

/**
 * The grip of the hovered row (axis "row") or column (axis "column"): clicked, it opens its menu;
 * dragged, it moves its line. `data-dragging` while it's dragged.
 */
export const Grip = forwardRef<HTMLButtonElement, GripProps>(function Grip({ axis, onClick, onMouseDown, render, ...props }, ref) {
  const { hovered: h, menu, setMenuOpen, dragging, moving, getMoveProps } = useControls("Grip");
  const say = usePhrase();
  const line = h && (axis === "row" ? h.row : h.column);
  const active = menu?.line.axis === axis;
  return useRender({
    render,
    ref,
    enabled: !!line && !dragging,
    state: { axis, active, dragging: moving?.axis === axis },
    defaultTagName: "button",
    props: {
      // The caller's handlers run before the drag's, as Base UI's mergeProps runs the later props' first.
      ...mergeProps<"button">(
        {
          type: "button",
          "aria-haspopup": "menu",
          "aria-expanded": active,
          "aria-label": line ? (axis === "row" ? say("Row $1 options", line.index + 1) : say("Column $1 options", line.index + 1)) : undefined,
          ...getMoveProps(axis),
        },
        props,
      ),
      "data-slot": "table-grip",
      // Clicking keeps the text's focus, so the line it selects shows as selected.
      onMouseDown: keepFocus(onMouseDown),
      onClick: defaultAction(onClick, (e) => setMenuOpen(true, { axis, trigger: e.currentTarget })),
    },
  });
});

/** Props for `TableControls.Add`. */
export interface AddProps extends useRender.ComponentProps<"button"> {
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
  const say = usePhrase();
  const lastColumn = !!h && h.column.index === h.column.count - 1;
  const near = axis === "column" ? lastColumn : !!h && h.row.index === h.row.count - 1 && !lastColumn;
  return useRender({
    render,
    ref,
    enabled: !!h,
    state: { axis, near, dragging: !!dragging?.includes(axis) },
    defaultTagName: "button",
    props: {
      ...mergeProps<"button">({ type: "button", "aria-label": axis === "row" ? say("Add a row") : say("Add a column"), ...getDragProps([axis]) }, props),
      "data-slot": "table-add",
      onMouseDown: keepFocus(onMouseDown),
      onClick: defaultAction(onClick, () => append(axis)),
    },
  });
});

/**
 * The line between rows (or columns) a grip's drag would drop its line on, while one is dragged. Put it
 * at `controls.moving.anchor`; hidden from assistive technology, as the drag is a pointer's.
 */
export const Drop = forwardRef<HTMLDivElement, useRender.ComponentProps<"div">>(function Drop({ render, ...props }, ref) {
  const { moving } = useControls("Drop");
  return useRender({
    render,
    ref,
    enabled: !!moving && moving.to !== moving.from,
    state: { axis: moving?.axis },
    props: { "aria-hidden": true, ...props, "data-slot": "table-drop" },
  });
});

const BOTH: readonly TableAxis[] = ["row", "column"];

/**
 * The hovered table's bottom-right corner, to drag out rows and columns at once (or back in, to
 * remove the empty ones). Put it at `tableAnchor(controls.hovered, "corner", "row", controls.dragging)`. Only a pointer's: the
 * keyboard adds and deletes lines from the grips' menus, so it's hidden from assistive technology.
 */
export const Corner = forwardRef<HTMLDivElement, useRender.ComponentProps<"div">>(function Corner({ render, ...props }, ref) {
  const { hovered, dragging, getDragProps } = useControls("Corner");
  return useRender({
    render,
    ref,
    enabled: !!hovered,
    state: { dragging: dragging?.length === 2 },
    props: { ...mergeProps<"div">({ "aria-hidden": true, ...getDragProps(BOTH) }, props), "data-slot": "table-corner" },
  });
});
