"use client";

import { usePhrase } from "@editor-components/react";
import { clearTableLine, deleteTableLine, duplicateTableLine, insertTableLine, type TableAxis } from "@editor-components/table";
import { TableControls as Parts, type TableLineCommand, tableAnchor, type UseTableControls, useTableControls } from "@editor-components/table/react";
import type { ReactNode } from "react";
import { type EditorIcon, EditorIcons } from "@/lib/editor-icons";
import { EditorMenu, EditorMenuCheckboxItem, EditorMenuContent, EditorMenuItem, EditorMenuSeparator } from "@/components/ui/editor-menu";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { EditorPopoverContent } from "@/components/ui/editor-popover";
import { Popover } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const grip =
  "z-40 flex items-center justify-center rounded-editor-menu-item border border-editor-menu-border bg-editor-menu-background text-editor-menu-muted shadow-editor-menu outline-none hover:text-editor-menu-foreground focus-visible:editor-focus-ring data-active:bg-editor-accent data-active:text-white";
// A "+" bar shows while the pointer is in the table's last column (or row), and stays lit while dragged.
// Its style is the --editor-table-add-* tokens, falling back to the menus'.
const add =
  "z-40 flex items-center justify-center rounded-[var(--editor-table-add-radius,var(--editor-menu-item-radius))] border border-[var(--editor-table-add-border,transparent)] text-[var(--editor-table-add-foreground,var(--editor-menu-muted))] opacity-0 outline-none transition-opacity delay-50 duration-150 hover:bg-[var(--editor-table-add-hover,var(--editor-menu-highlight,var(--editor-hover)))] hover:opacity-100 focus-visible:opacity-100 data-dragging:bg-[var(--editor-table-add-hover,var(--editor-menu-highlight,var(--editor-hover)))] data-dragging:opacity-100 data-near:opacity-100 [&_svg]:size-[var(--editor-table-add-icon-size,var(--editor-icon-size-sm))]";

/*
 * The grips and "+" bars stay plain elements rather than your Button: they are drag handles, measured
 * against Notion's, and Button's press nudge and focus ring would move them. Each is placed by your
 * `EditorPopoverContent`, made clear (`placed`), on its edge of the table.
 */

/** An `EditorPopoverContent` with none of its own look, for a control drawn inside it. */
const placed = "block w-auto min-w-0 gap-0 rounded-none bg-transparent p-0 text-inherit text-[length:inherit] shadow-none ring-0 outline-none animate-none!";

/** The line a dragged grip would drop its row or column on, in the accent color, across the table's edge between two lines. */
function DropLine({ controls }: { controls: UseTableControls }) {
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
        finalFocus={false}
        role="presentation"
        className={cn(placed, "pointer-events-none")}
      >
        <Parts.Drop className="bg-editor-accent data-[axis=column]:h-(--anchor-height) data-[axis=column]:w-0.5 data-[axis=row]:h-0.5 data-[axis=row]:w-(--anchor-width)" />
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
        finalFocus={false}
        role="presentation"
        className={cn(placed, part === "add" && (axis === "row" ? "pt-[var(--editor-table-add-offset,4px)]" : "pl-[var(--editor-table-add-offset,4px)]"))}
      >
        {children}
      </EditorPopoverContent>
    </Popover>
  );
}

const insertBefore: TableLineCommand = (pos, line) => insertTableLine(pos, line, "before");
const insertAfter: TableLineCommand = (pos, line) => insertTableLine(pos, line, "after");

/** The menu of the row or column whose grip was clicked: its header switch, then what can be done to it. */
function LineMenu({ controls }: { controls: UseTableControls }) {
  const { menu, header } = controls;
  const row = menu?.line.axis === "row";
  const say = usePhrase();
  const actions: { command: TableLineCommand; label: string; icon: EditorIcon }[] = [
    { command: insertBefore, label: row ? "Insert above" : "Insert left", icon: row ? EditorIcons.moveUp : EditorIcons.moveLeft },
    { command: insertAfter, label: row ? "Insert below" : "Insert right", icon: row ? EditorIcons.moveDown : EditorIcons.moveRight },
    { command: duplicateTableLine, label: "Duplicate", icon: EditorIcons.copy },
    { command: clearTableLine, label: "Clear contents", icon: EditorIcons.clearFormatting },
    { command: deleteTableLine, label: "Delete", icon: EditorIcons.trash },
  ];
  return (
    <EditorMenu open={controls.menuOpen} onOpenChange={controls.setMenuOpen}>
      <EditorMenuContent anchor={menu?.anchor} aria-label={menu ? say(row ? "Row $1" : "Column $1", menu.line.index + 1) : undefined}>
        <EditorMenuCheckboxItem
          indicator="switch"
          icon={<EditorIcons.table className="size-(--editor-icon-size)" />}
          checked={!!header?.row}
          closeOnClick={false}
          onCheckedChange={() => controls.toggleHeader("row")}
        >
          {say("Header row")}
        </EditorMenuCheckboxItem>
        <EditorMenuCheckboxItem
          indicator="switch"
          icon={<EditorIcons.table className="size-(--editor-icon-size)" />}
          checked={!!header?.column}
          closeOnClick={false}
          onCheckedChange={() => controls.toggleHeader("column")}
        >
          {say("Header column")}
        </EditorMenuCheckboxItem>
        <EditorMenuSeparator />
        {actions
          .filter(({ command }) => controls.can(command))
          .map(({ command, label, icon: Icon }) => (
            <EditorMenuItem key={label} icon={<Icon className="size-(--editor-icon-size)" />} onClick={() => controls.run(command)}>
              {say(label)}
            </EditorMenuItem>
          ))}
      </EditorMenuContent>
    </EditorMenu>
  );
}

/**
 * Grips on the hovered table's row and column, each opening a menu with the table's "Header row" and
 * "Header column" switches and what to do to that line, or dragged to move it, and "+" bars to add a row or column at the
 * end: click for one, drag out for several or back in to remove the empty ones; the corner drags rows
 * and columns at once. Needs `table()`. Styled by the --editor-menu-* tokens, the bars by
 * --editor-table-add-*.
 */
export function TableControls() {
  const controls = useTableControls();
  const say = usePhrase();
  return (
    <>
      <Parts.Root value={controls}>
        <Placed controls={controls} part="grip" axis="row">
          <Parts.Grip axis="row" className={`${grip} h-6 w-4 cursor-grab data-dragging:cursor-grabbing`}>
            <EditorIcons.gripVertical className="size-(--editor-icon-size-sm)" />
          </Parts.Grip>
        </Placed>
        <Placed controls={controls} part="grip" axis="column">
          <Parts.Grip axis="column" className={`${grip} h-4 w-6 cursor-grab data-dragging:cursor-grabbing`}>
            <EditorIcons.gripHorizontal className="size-(--editor-icon-size-sm)" />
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
            <Parts.Add axis="row" className={`${add} h-[var(--editor-table-add-size,16px)] w-(--anchor-width) cursor-row-resize`}>
              <EditorIcons.plus className="size-(--editor-icon-size-sm)" />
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
            <Parts.Add axis="column" className={`${add} h-(--anchor-height) w-[var(--editor-table-add-size,16px)] cursor-col-resize`}>
              <EditorIcons.plus className="size-(--editor-icon-size-sm)" />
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
