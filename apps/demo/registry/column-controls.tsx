"use client";

import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { useColumnResize } from "@editor-components/columns/react";
import { usePortalContainer } from "@editor-components/react";
import { Popover } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface ColumnControlsProps {
  className?: string | undefined;
}

/**
 * The handle between two columns: a line down the gap while the pointer is in it, which drags to
 * share the row between them. Needs `defineColumns()`. Its style is the --editor-column-resize-*
 * tokens; dropping a block beside another, which makes the columns, needs only a block handle.
 */
export function ColumnControls({ className }: ColumnControlsProps) {
  const resize = useColumnResize();
  const container = usePortalContainer();
  return (
    <Popover open={resize.open}>
      <PopoverPrimitive.Portal container={container}>
        <PopoverPrimitive.Positioner
          anchor={resize.anchor}
          side="bottom"
          // Over the gap, not under it: as tall as the row and as wide as the gap.
          sideOffset={({ anchor }) => -anchor.height}
          collisionAvoidance={{ side: "none", align: "none" }}
          className="z-20"
        >
          <PopoverPrimitive.Popup
            {...resize.handleProps}
            initialFocus={false}
            finalFocus={false}
            role="presentation"
            className={cn(
              "flex h-(--anchor-height) w-(--anchor-width) cursor-col-resize justify-center outline-none transition-opacity duration-200 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
              className,
            )}
          >
            <span data-slot="column-resize-line" className="h-full w-[var(--editor-column-resize-width,4px)] bg-[var(--editor-column-resize-color)]" />
          </PopoverPrimitive.Popup>
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </Popover>
  );
}
