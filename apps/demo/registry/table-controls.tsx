"use client";

import { usePortalContainer } from "@editor-components/react";
import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import type { TableAxis, TableLineAction } from "@editor-components/table";
import { TableControls as Parts, tableAnchor, type UseTableControls, useTableControls } from "@editor-components/table/react";
import type { ReactNode } from "react";
import { SFArrowDown } from "sf-symbols-lib/monochrome/SFArrowDown";
import { SFArrowLeft } from "sf-symbols-lib/monochrome/SFArrowLeft";
import { SFArrowRight } from "sf-symbols-lib/monochrome/SFArrowRight";
import { SFArrowUp } from "sf-symbols-lib/monochrome/SFArrowUp";
import { SFDocumentOnDocument } from "sf-symbols-lib/monochrome/SFDocumentOnDocument";
import { SFEllipsis } from "sf-symbols-lib/monochrome/SFEllipsis";
import { SFEraser } from "sf-symbols-lib/monochrome/SFEraser";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFTrash } from "sf-symbols-lib/monochrome/SFTrash";
import { EditorTooltip } from "@/components/ui/editor-tooltip";

const grip =
  "z-40 flex items-center justify-center rounded-editor-menu-item border border-editor-menu-border bg-editor-menu-background text-editor-menu-muted shadow-editor-menu outline-none hover:text-editor-menu-foreground focus-visible:ring-2 focus-visible:ring-ring data-active:bg-editor-accent data-active:text-white";
// A "+" bar shows while the pointer is in the table's last column (or row), and stays lit while dragged.
// Its look is the --editor-table-add-* tokens, falling back to the menus'.
const add =
  "z-40 flex items-center justify-center rounded-[var(--editor-table-add-radius,var(--editor-menu-item-radius))] border border-[var(--editor-table-add-border,transparent)] text-[var(--editor-table-add-foreground,var(--editor-menu-muted))] opacity-0 outline-none transition-opacity delay-50 duration-150 hover:bg-[var(--editor-table-add-hover,var(--editor-menu-highlight))] hover:opacity-100 focus-visible:opacity-100 data-dragging:bg-[var(--editor-table-add-hover,var(--editor-menu-highlight))] data-dragging:opacity-100 data-near:opacity-100 [&_svg]:size-[var(--editor-table-add-icon-size,14px)]";
const size = "var(--editor-table-add-size,16px)";
const item =
  "flex cursor-default select-none items-center gap-2 rounded-editor-menu-item px-2 py-1 text-(length:--editor-menu-font-size) outline-none data-highlighted:bg-editor-menu-highlight data-highlighted:text-editor-menu-highlight-foreground";

/**
 * One of the controls, placed on its edge of the hovered table by Base UI: across the edge for a
 * grip, beside it for a "+" bar. It stays on that edge rather than flipping.
 */
function Placed({ controls, part, axis, children }: { controls: UseTableControls; part: "grip" | "add" | "corner"; axis: TableAxis; children: ReactNode }) {
  const container = usePortalContainer();
  const { hovered } = controls;
  const side = part === "grip" ? (axis === "row" ? "left" : "top") : axis === "row" ? "bottom" : "right";
  return (
    <Popover.Root open={!!hovered}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={hovered ? tableAnchor(hovered, part, axis) : undefined}
          side={side}
          align={part === "add" ? "start" : "center"}
          // A grip is 16px across the edge, half of it outside the table, and the corner 16px square
          // on it. A "+" bar's gap to the table is its own padding, so the pointer crossing it stays on the bar.
          sideOffset={part === "add" ? 0 : -8}
          collisionAvoidance={{ side: "none", align: "none" }}
          className="z-40"
        >
          <Popover.Popup
            initialFocus={false}
            finalFocus={false}
            role="presentation"
            className={
              part !== "add"
                ? "outline-none"
                : axis === "row"
                  ? "pt-[var(--editor-table-add-offset,4px)] outline-none"
                  : "pl-[var(--editor-table-add-offset,4px)] outline-none"
            }
          >
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * Grips on the hovered table's row and column, each opening a Base UI menu of what to do to that
 * line, and "+" bars to add a row or column at the end: click for one, drag out for several or back
 * in to remove the empty ones, as Notion's do; the corner drags rows and columns at once. Needs
 * `defineTable()`. Styled by the --editor-menu-* tokens, the bars by --editor-table-add-*.
 */
export function TableControls() {
  const controls = useTableControls();
  const container = usePortalContainer();
  const { menu } = controls;
  const row = menu?.line.axis === "row";
  const actions: { action: TableLineAction; label: string; icon: typeof SFPlus }[] = [
    { action: "before", label: row ? "Insert above" : "Insert left", icon: row ? SFArrowUp : SFArrowLeft },
    { action: "after", label: row ? "Insert below" : "Insert right", icon: row ? SFArrowDown : SFArrowRight },
    { action: "duplicate", label: "Duplicate", icon: SFDocumentOnDocument },
    { action: "clear", label: "Clear contents", icon: SFEraser },
    // The only row or column can't go: delete the table instead.
    ...(menu && menu.count > 1 ? [{ action: "delete" as const, label: "Delete", icon: SFTrash }] : []),
  ];
  return (
    <>
      <Parts.Root controls={controls}>
        <Placed controls={controls} part="grip" axis="row">
          <Parts.Grip axis="row" className={`${grip} h-6 w-4`}>
            <SFEllipsis aria-hidden size={14} className="rotate-90" />
          </Parts.Grip>
        </Placed>
        <Placed controls={controls} part="grip" axis="column">
          <Parts.Grip axis="column" className={`${grip} h-4 w-6`}>
            <SFEllipsis aria-hidden size={14} />
          </Parts.Grip>
        </Placed>
        <Placed controls={controls} part="add" axis="row">
          <EditorTooltip
            side="bottom"
            label={
              <>
                <b>Click</b> to add a new row{"\n"}
                <b>Drag</b> to add or remove rows
              </>
            }
          >
            <Parts.Add axis="row" className={`${add} w-(--anchor-width) cursor-row-resize`} style={{ height: size }}>
              <SFPlus aria-hidden size={14} />
            </Parts.Add>
          </EditorTooltip>
        </Placed>
        <Placed controls={controls} part="add" axis="column">
          <EditorTooltip
            side="right"
            label={
              <>
                <b>Click</b> to add a new column{"\n"}
                <b>Drag</b> to add or remove columns
              </>
            }
          >
            <Parts.Add axis="column" className={`${add} h-(--anchor-height) cursor-col-resize`} style={{ width: size }}>
              <SFPlus aria-hidden size={14} />
            </Parts.Add>
          </EditorTooltip>
        </Placed>
        <Placed controls={controls} part="corner" axis="row">
          <EditorTooltip
            side="bottom"
            label={
              <>
                <b>Drag</b> to add or remove rows/columns
              </>
            }
          >
            <Parts.Corner className="z-40 size-4 cursor-nwse-resize" />
          </EditorTooltip>
        </Placed>
      </Parts.Root>
      <Menu.Root
        open={!!menu}
        onOpenChange={(next, { reason }) => {
          // A click elsewhere leaves focus where it went; Escape gives it back to the text.
          if (!next && menu) controls.closeMenu(reason === "escape-key");
        }}
      >
        <Menu.Portal container={container}>
          <Menu.Positioner anchor={menu?.anchor} side="bottom" align="start" sideOffset={4} collisionPadding={8} className="z-50">
            <Menu.Popup
              aria-label={menu ? `${row ? "Row" : "Column"} ${menu.line.index + 1}` : undefined}
              className="min-w-44 rounded-editor-menu border border-editor-menu-border bg-editor-menu-background p-(--editor-menu-padding) text-editor-menu-foreground shadow-editor-menu outline-none"
            >
              {actions.map(({ action, label, icon: Icon }) => (
                <Menu.Item key={action} className={item} onClick={() => controls.act(action)}>
                  <Icon aria-hidden size={16} className="text-editor-menu-muted" />
                  {label}
                </Menu.Item>
              ))}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </>
  );
}
