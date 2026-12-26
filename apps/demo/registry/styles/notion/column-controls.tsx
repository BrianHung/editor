// notion's copy of registry/column-controls.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
"use client";

import { useColumnResize } from "@editor-components/columns/react";
import { EditorPopoverContent, type EditorPopoverContentProps, useFinalFocus } from "@/components/ui/editor-popover";
import { Popover } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type ColumnControlsProps = Omit<EditorPopoverContentProps, "children">;

/**
 * The handle between two columns: a line down the gap while the pointer is in it, which drags to
 * share the row between them. Needs `columns()`. The line is `--border`;
 * dropping a block beside another, which makes the columns, needs only a block handle.
 * `EditorPopoverContent`, made clear, places it over the gap.
 */
export function ColumnControls({ className, ...props }: ColumnControlsProps) {
  const finalFocus = useFinalFocus();
  const resize = useColumnResize();
  return (
    <Popover open={resize.open}>
      <EditorPopoverContent
        anchor={resize.anchor}
        side="bottom"
        // Over the gap, not under it: as tall as the row and as wide as the gap.
        sideOffset={({ anchor }) => -anchor.height}
        collisionAvoidance={{ side: "none", align: "none" }}
        {...resize.handleProps}
        initialFocus={false}
        finalFocus={finalFocus}
        role="presentation"
        className={cn(
          "flex h-(--anchor-height) w-(--anchor-width) min-w-0 cursor-col-resize flex-row justify-center gap-0 rounded-none bg-transparent p-0 shadow-none ring-0 outline-none data-open:animate-none data-closed:animate-none transition-opacity duration-200 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
          className,
        )}
        {...props}
      >
        <span data-slot="column-controls-line" className="h-full w-1 bg-destructive/13 dark:bg-yellow-50/10" />
      </EditorPopoverContent>
    </Popover>
  );
}
