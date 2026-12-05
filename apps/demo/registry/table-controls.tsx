"use client";

import { usePortalContainer } from "@editor-components/react";
import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import type { TableAxis, TableLineAction } from "@editor-components/table";
import { TableControls as Parts, tableAnchor, type UseTableControls, useTableControls } from "@editor-components/table/react";
import type { ReactNode } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, Eraser, GripHorizontal, GripVertical, type LucideIcon, Plus, Trash2 } from "lucide-react";

const grip =
  "z-40 flex items-center justify-center rounded-editor-menu-item border border-editor-menu-border bg-editor-menu-background text-editor-menu-muted shadow-editor-menu outline-none hover:text-editor-menu-foreground focus-visible:ring-2 focus-visible:ring-ring data-active:bg-editor-accent data-active:text-white";
const add =
  "z-40 flex items-center justify-center rounded-editor-menu-item text-editor-menu-muted opacity-0 outline-none transition-opacity duration-150 hover:bg-editor-menu-highlight hover:opacity-100 focus-visible:opacity-100";
const item =
  "flex cursor-default select-none items-center gap-2 rounded-editor-menu-item px-2 py-1 text-(length:--editor-menu-font-size) outline-none data-highlighted:bg-editor-menu-highlight data-highlighted:text-editor-menu-highlight-foreground";

/**
 * One of the controls, placed on its edge of the hovered table by Base UI: across the edge for a
 * grip, beside it for a "+" bar. It stays on that edge rather than flipping.
 */
function Placed({ controls, part, axis, children }: { controls: UseTableControls; part: "grip" | "add"; axis: TableAxis; children: ReactNode }) {
  const container = usePortalContainer();
  const { hovered } = controls;
  const side = part === "grip" ? (axis === "row" ? "left" : "top") : axis === "row" ? "bottom" : "right";
  return (
    <Popover.Root open={!!hovered}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={hovered ? tableAnchor(hovered, part, axis) : undefined}
          side={side}
          align={part === "grip" ? "center" : "start"}
          // A grip is 16px across the edge: half of it outside the table.
          sideOffset={part === "grip" ? -8 : 4}
          collisionAvoidance={{ side: "none", align: "none" }}
          className="z-40"
        >
          <Popover.Popup initialFocus={false} finalFocus={false} role="presentation" className="outline-none">
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * Grips on the hovered table's row and column, each opening a Base UI menu of what to do to that
 * line, and "+" bars to add a row or column at the end. Needs `defineTable()`. Styled by the
 * --editor-menu-* tokens.
 */
export function TableControls() {
  const controls = useTableControls();
  const container = usePortalContainer();
  const { menu } = controls;
  const row = menu?.line.axis === "row";
  const actions: { action: TableLineAction; label: string; icon: LucideIcon }[] = [
    { action: "before", label: row ? "Insert above" : "Insert left", icon: row ? ArrowUp : ArrowLeft },
    { action: "after", label: row ? "Insert below" : "Insert right", icon: row ? ArrowDown : ArrowRight },
    { action: "duplicate", label: "Duplicate", icon: Copy },
    { action: "clear", label: "Clear contents", icon: Eraser },
    // The only row or column can't go: delete the table instead.
    ...(menu && menu.count > 1 ? [{ action: "delete" as const, label: "Delete", icon: Trash2 }] : []),
  ];
  return (
    <>
      <Parts.Root controls={controls}>
        <Placed controls={controls} part="grip" axis="row">
          <Parts.Grip axis="row" className={`${grip} h-6 w-4`}>
            <GripVertical aria-hidden className="size-3.5" />
          </Parts.Grip>
        </Placed>
        <Placed controls={controls} part="grip" axis="column">
          <Parts.Grip axis="column" className={`${grip} h-4 w-6`}>
            <GripHorizontal aria-hidden className="size-3.5" />
          </Parts.Grip>
        </Placed>
        <Placed controls={controls} part="add" axis="row">
          <Parts.Add axis="row" className={`${add} h-4 w-(--anchor-width)`}>
            <Plus aria-hidden className="size-3.5" />
          </Parts.Add>
        </Placed>
        <Placed controls={controls} part="add" axis="column">
          <Parts.Add axis="column" className={`${add} h-(--anchor-height) w-4`}>
            <Plus aria-hidden className="size-3.5" />
          </Parts.Add>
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
                  <Icon aria-hidden className="size-4 text-editor-menu-muted" />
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
