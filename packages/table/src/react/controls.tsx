import type { TableAxis } from "@editor-components/table";
import { keepFocus, type PartDataAttributes, type PartProps, type PartState, usePhrase } from "@editor-components/react";
import { defaultAction, mergePartProps, slotAttribute, usePart } from "@editor-components/react/utils";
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

/** A grip's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface GripState extends PartState {
  /** Whether it is the row's grip or the column's. */
  axis: TableAxis;
  /** Its line's menu is open. */
  active: boolean;
  /** It is being dragged. */
  dragging: boolean;
}

/** Props for `TableControls.Grip`. */
export interface GripProps extends PartProps<"button", GripState> {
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
  return usePart({
    render,
    ref,
    enabled: !!line && !dragging,
    state: { axis, active, dragging: moving?.axis === axis } satisfies GripState,
    defaultTagName: "button",
    props: {
      // The caller's handlers run before the drag's, as mergePartProps runs the given props' first.
      ...mergePartProps(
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

export const GripDataAttributes = {
  ...slotAttribute,
  /** Whether it is the row's grip or the column's. */
  axis: "data-axis",
  /** Present while its line's menu is open. */
  active: "data-active",
  /** Present while it is being dragged. */
  dragging: "data-dragging",
} as const satisfies PartDataAttributes<GripState>;

/** An add bar's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface AddState extends PartState {
  /** Whether it adds rows or columns. */
  axis: TableAxis;
  /** The pointer is in the last line it adds after. */
  near: boolean;
  /** It is being dragged. */
  dragging: boolean;
}

/** Props for `TableControls.Add`. */
export interface AddProps extends PartProps<"button", AddState> {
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
  return usePart({
    render,
    ref,
    enabled: !!h,
    state: { axis, near, dragging: !!dragging?.includes(axis) } satisfies AddState,
    defaultTagName: "button",
    props: {
      ...mergePartProps({ type: "button", "aria-label": axis === "row" ? say("Add a row") : say("Add a column"), ...getDragProps([axis]) }, props),
      "data-slot": "table-add",
      onMouseDown: keepFocus(onMouseDown),
      onClick: defaultAction(onClick, () => append(axis)),
    },
  });
});

export const AddDataAttributes = {
  ...slotAttribute,
  /** Whether it adds rows or columns. */
  axis: "data-axis",
  /** Present while the pointer is in the last column (or the last row, outside the last column). */
  near: "data-near",
  /** Present while it is being dragged. */
  dragging: "data-dragging",
} as const satisfies PartDataAttributes<AddState>;

/** The drop line's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface DropState extends PartState {
  /** Whether a row or a column is dragged. */
  axis: TableAxis | undefined;
}

/**
 * The line between rows (or columns) a grip's drag would drop its line on, while one is dragged. Put it
 * at `controls.moving.anchor`; hidden from assistive technology, as the drag is a pointer's.
 */
export const Drop = forwardRef<HTMLDivElement, PartProps<"div", DropState>>(function Drop({ render, ...props }, ref) {
  const { moving } = useControls("Drop");
  return usePart({
    render,
    ref,
    enabled: !!moving && moving.to !== moving.from,
    state: { axis: moving?.axis } satisfies DropState,
    props: { "aria-hidden": true, ...props, "data-slot": "table-drop" },
  });
});

export const DropDataAttributes = {
  ...slotAttribute,
  /** Whether a row or a column is dragged. */
  axis: "data-axis",
} as const satisfies PartDataAttributes<DropState>;

const BOTH: readonly TableAxis[] = ["row", "column"];

/** The corner's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface CornerState extends PartState {
  /** It is being dragged. */
  dragging: boolean;
}

/**
 * The hovered table's bottom-right corner, to drag out rows and columns at once (or back in, to
 * remove the empty ones). Put it at `tableAnchor(controls.hovered, "corner", "row", controls.dragging)`. Only a pointer's: the
 * keyboard adds and deletes lines from the grips' menus, so it's hidden from assistive technology.
 */
export const Corner = forwardRef<HTMLDivElement, PartProps<"div", CornerState>>(function Corner({ render, ...props }, ref) {
  const { hovered, dragging, getDragProps } = useControls("Corner");
  return usePart({
    render,
    ref,
    enabled: !!hovered,
    state: { dragging: dragging?.length === 2 } satisfies CornerState,
    props: { ...mergePartProps({ "aria-hidden": true, ...getDragProps(BOTH) }, props), "data-slot": "table-corner" },
  });
});

export const CornerDataAttributes = {
  ...slotAttribute,
  /** Present while it is being dragged. */
  dragging: "data-dragging",
} as const satisfies PartDataAttributes<CornerState>;
