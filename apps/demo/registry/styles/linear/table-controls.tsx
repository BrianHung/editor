// linear's copy of registry/table-controls.tsx, written by `npm run build:styles` from it and registry/styles/linear.ts: edit those.
"use client";

import { useMenuItems, usePhrase } from "@editor-components/react";
import { type TableAxis, table } from "@editor-components/table";
import { TableControls as Parts, type TableLineItem, tableAnchor, type UseTableControls, useTableControls } from "@editor-components/table/react";
import { type ReactNode, useMemo } from "react";
import { type EditorIcon, EditorIcons } from "@/lib/editor-icons";
import { EditorMenu, EditorMenuCheckboxItem, EditorMenuContent, EditorMenuItem, EditorMenuSeparator } from "@/registry/styles/linear/editor-menu";
import { EditorTooltip } from "@/registry/styles/linear/editor-tooltip";
import { EditorPopoverContent, useFinalFocus } from "@/components/ui/editor-popover";
import { Popover } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const grip =
  "z-40 flex items-center justify-center border bg-popover outline-none hover:text-popover-foreground focus-visible:editor-focus-ring data-active:bg-primary data-active:text-white rounded-[6px] border-popover-foreground/12 text-foreground/77.5 dark:text-foreground/62 shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px] cn-table-controls-grip";
// A "+" bar shows while the pointer is in the table's last column (or row), and stays lit while dragged.
// In `--muted-foreground`, filled `--accent`, as the menus' quiet parts are.
const add =
  "z-40 flex items-center justify-center border border-transparent opacity-0 outline-none transition-opacity delay-50 duration-150 hover:opacity-100 focus-visible:opacity-100 data-dragging:opacity-100 data-near:opacity-100 [&_svg]:size-3.5 rounded-[6px] text-foreground/77.5 dark:text-foreground/62 hover:bg-muted-foreground/16 data-dragging:bg-muted-foreground/16 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px] cn-table-controls-add";

/*
 * The grips and "+" bars stay plain elements rather than your Button: they are drag handles, sized
 * to the pixel, and Button's press nudge and focus ring would move them. Each is placed by your
 * `EditorPopoverContent`, made clear (`placed`), on its edge of the table.
 */

/** An `EditorPopoverContent` with none of its own look, for a control drawn inside it. */
const placed =
  "block w-auto min-w-0 gap-0 rounded-none bg-transparent p-0 text-inherit text-[length:inherit] shadow-none ring-0 outline-none data-open:animate-none data-closed:animate-none";

/** The line a dragged grip would drop its row or column on, in the accent color, across the table's edge between two lines. */
function DropLine({ controls }: { controls: UseTableControls }) {
  const finalFocus = useFinalFocus();
  const { moving } = controls;
  return (
    <Popover open={!!moving && moving.to !== moving.from}>
      <EditorPopoverContent
        data-slot="table-controls-drop-line"
        anchor={moving?.anchor}
        side={moving?.axis === "row" ? "bottom" : "right"}
        align="start"
        // Centred on the edge: half of its 2px each side.
        sideOffset={-1}
        collisionAvoidance={{ side: "none", align: "none" }}
        initialFocus={false}
        finalFocus={finalFocus}
        role="presentation"
        className={cn(placed, "pointer-events-none")}
      >
        <Parts.Drop className="cn-table-controls-drop bg-primary data-[axis=column]:h-(--anchor-height) data-[axis=column]:w-0.5 data-[axis=row]:h-0.5 data-[axis=row]:w-(--anchor-width)" />
      </EditorPopoverContent>
    </Popover>
  );
}

/**
 * One of the controls, placed on its edge of the hovered table by `EditorPopoverContent`: across the edge for a
 * grip, beside it for a "+" bar. It stays on that edge rather than flipping, and goes while its edge
 * is scrolled out of the table's scroll area.
 */
function Placed({ controls, part, axis, children }: { controls: UseTableControls; part: "grip" | "add" | "corner"; axis: TableAxis; children: ReactNode }) {
  const finalFocus = useFinalFocus();
  const { hovered, dragging } = controls;
  const anchor = hovered ? tableAnchor(hovered, part, axis, dragging) : null;
  const side = part === "grip" ? (axis === "row" ? "left" : "top") : axis === "row" ? "bottom" : "right";
  return (
    <Popover open={!!anchor}>
      <EditorPopoverContent
        data-slot={`table-controls-${part}`}
        anchor={anchor ?? undefined}
        side={side}
        align={part === "add" ? "start" : "center"}
        // A grip is 16px across the edge, half of it outside the table, and the corner 16px square
        // on it. A "+" bar's gap to the table is its own padding, so the pointer crossing it stays on the bar.
        sideOffset={part === "add" ? 0 : -8}
        collisionAvoidance={{ side: "none", align: "none" }}
        initialFocus={false}
        finalFocus={finalFocus}
        role="presentation"
        className={cn(
          placed,
          part === "add" && (axis === "row" ? "cn-table-controls-editor-popover-content pt-1" : "cn-table-controls-editor-popover-content-add-offset pl-1"),
        )}
      >
        {children}
      </EditorPopoverContent>
    </Popover>
  );
}

const ACTIONS: { row: TableLineItem[]; column: TableLineItem[] } = {
  row: [
    { name: "insert-above", label: "Insert above", command: (pos, line) => table.insertLineAt(pos, line, "before") },
    { name: "insert-below", label: "Insert below", command: (pos, line) => table.insertLineAt(pos, line, "after") },
  ],
  column: [
    { name: "insert-left", label: "Insert left", command: (pos, line) => table.insertLineAt(pos, line, "before") },
    { name: "insert-right", label: "Insert right", command: (pos, line) => table.insertLineAt(pos, line, "after") },
  ],
};
/** Each line item's icon, by its name. */
const ICONS: Record<string, EditorIcon> = {
  "insert-above": EditorIcons.moveUp,
  "insert-below": EditorIcons.moveDown,
  "insert-left": EditorIcons.moveLeft,
  "insert-right": EditorIcons.moveRight,
  duplicate: EditorIcons.copy,
  clear: EditorIcons.clearFormatting,
  delete: EditorIcons.trash,
};
const LINE: TableLineItem[] = [
  { name: "duplicate", label: "Duplicate", command: table.duplicateLineAt },
  { name: "clear", label: "Clear contents", command: table.clearLineAt },
  { name: "delete", label: "Delete", command: table.removeLineAt },
];

/** The menu of the row or column whose grip was clicked: its header switch, then what can be done to it. */
function LineMenu({ controls }: { controls: UseTableControls }) {
  const { menu, header } = controls;
  const row = menu?.line.axis === "row";
  const say = usePhrase();
  const { lineItems } = controls;
  const items = useMenuItems(useMemo(() => lineItems([...ACTIONS[row ? "row" : "column"], ...LINE]), [lineItems, row]));
  return (
    <EditorMenu open={controls.menuOpen} onOpenChange={controls.setMenuOpen}>
      <EditorMenuContent anchor={menu?.anchor} aria-label={menu ? say(row ? "Row $1" : "Column $1", menu.line.index + 1) : undefined}>
        <EditorMenuCheckboxItem
          indicator="switch"
          icon={<EditorIcons.table className="size-4" />}
          checked={!!header?.row}
          closeOnClick={false}
          onCheckedChange={() => controls.toggleHeader("row")}
        >
          {say("Header row")}
        </EditorMenuCheckboxItem>
        <EditorMenuCheckboxItem
          indicator="switch"
          icon={<EditorIcons.table className="size-4" />}
          checked={!!header?.column}
          closeOnClick={false}
          onCheckedChange={() => controls.toggleHeader("column")}
        >
          {say("Header column")}
        </EditorMenuCheckboxItem>
        <EditorMenuSeparator />
        {items
          .filter(({ shown }) => shown)
          .map(({ item, run }) => {
            const Icon = ICONS[item.name];
            return (
              <EditorMenuItem
                key={item.name}
                icon={Icon && <Icon className="size-4" />}
                onClick={(event) => void run({ reason: "pointer", event: event.nativeEvent })}
              >
                {say(item.label)}
              </EditorMenuItem>
            );
          })}
      </EditorMenuContent>
    </EditorMenu>
  );
}

/**
 * Grips on the hovered table's row and column, each opening a menu with the table's "Header row" and
 * "Header column" switches and what to do to that line, or dragged to move it, and "+" bars to add a row or column at the
 * end: click for one, drag out for several or back in to remove the empty ones; the corner drags rows
 * and columns at once. Needs `table()`. Its menus are the editor's menus, its bars
 * `--muted-foreground`, filled `--accent` under the pointer.
 */
export function TableControls() {
  const controls = useTableControls();
  const say = usePhrase();
  return (
    <>
      <Parts.Root value={controls}>
        <Placed controls={controls} part="grip" axis="row">
          <Parts.Grip axis="row" className={`${grip} h-6 w-4 cursor-grab data-dragging:cursor-grabbing`}>
            <EditorIcons.gripVertical className="size-3.5" />
          </Parts.Grip>
        </Placed>
        <Placed controls={controls} part="grip" axis="column">
          <Parts.Grip axis="column" className={`${grip} h-4 w-6 cursor-grab data-dragging:cursor-grabbing`}>
            <EditorIcons.gripHorizontal className="size-3.5" />
          </Parts.Grip>
        </Placed>
        <Placed controls={controls} part="add" axis="row">
          <EditorTooltip
            side="bottom"
            label={
              <>
                <b>{say("Click")}</b> {say("to add a new row")}
                {"\n"}
                <b>{say("Drag")}</b> {say("to add or remove rows")}
              </>
            }
          >
            <Parts.Add axis="row" className={`${add} h-4 w-(--anchor-width) cursor-row-resize cn-table-controls-add-add-size`}>
              <EditorIcons.plus className="size-3.5" />
            </Parts.Add>
          </EditorTooltip>
        </Placed>
        <Placed controls={controls} part="add" axis="column">
          <EditorTooltip
            side="right"
            label={
              <>
                <b>{say("Click")}</b> {say("to add a new column")}
                {"\n"}
                <b>{say("Drag")}</b> {say("to add or remove columns")}
              </>
            }
          >
            <Parts.Add axis="column" className={`${add} h-(--anchor-height) w-4 cursor-col-resize cn-table-controls-add-2`}>
              <EditorIcons.plus className="size-3.5" />
            </Parts.Add>
          </EditorTooltip>
        </Placed>
        <Placed controls={controls} part="corner" axis="row">
          <EditorTooltip
            side="bottom"
            label={
              <>
                <b>{say("Drag")}</b> {say("to add or remove rows/columns")}
              </>
            }
          >
            <Parts.Corner className="z-40 size-4 cursor-nwse-resize" />
          </EditorTooltip>
        </Placed>
        <DropLine controls={controls} />
      </Parts.Root>
      <LineMenu controls={controls} />
    </>
  );
}
