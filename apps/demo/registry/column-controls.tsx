"use client";

import { useColumnResize } from "@editor-components/columns/react";
import { usePortalContainer } from "@editor-components/react";
import type { ComponentProps } from "react";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type ColumnControlsProps = Omit<ComponentProps<typeof PopoverContent>, "children">;

/**
 * The handle between two columns: a line down the gap while the pointer is in it, which drags to
 * share the row between them. Needs `columns()`. Its style is the --editor-column-resize-*
 * tokens; dropping a block beside another, which makes the columns, needs only a block handle.
 * Your `PopoverContent`, made clear, places it over the gap.
 */
export function ColumnControls({ className, ...props }: ColumnControlsProps) {
  const resize = useColumnResize();
  const container = usePortalContainer();
  return (
    <Popover open={resize.open}>
      <PopoverContent
        anchor={resize.anchor}
        side="bottom"
        // Over the gap, not under it: as tall as the row and as wide as the gap.
        sideOffset={({ anchor }) => -anchor.height}
        collisionAvoidance={{ side: "none", align: "none" }}
        container={container}
        {...resize.handleProps}
        initialFocus={false}
        finalFocus={false}
        role="presentation"
        className={cn(
          "flex h-(--anchor-height) w-(--anchor-width) min-w-0 cursor-col-resize flex-row justify-center gap-0 rounded-none bg-transparent p-0 shadow-none ring-0 outline-none animate-none! transition-opacity duration-200 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
          className,
        )}
        {...props}
      >
        <span data-slot="column-controls-line" className="h-full w-[var(--editor-column-resize-width,4px)] bg-[var(--editor-column-resize-color)]" />
      </PopoverContent>
    </Popover>
  );
}
