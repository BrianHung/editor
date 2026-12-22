"use client";

import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { usePortalContainer } from "@editor-components/react";
import { cn } from "@/lib/utils";

/** Where a popup opens: Base UI's positioner props, which shadcn/ui's Content parts keep to side and align. */
export type EditorPlacementProps = Pick<
  PopoverPrimitive.Positioner.Props,
  | "anchor"
  | "side"
  | "sideOffset"
  | "align"
  | "alignOffset"
  | "collisionAvoidance"
  | "collisionBoundary"
  | "collisionPadding"
  | "sticky"
  | "positionMethod"
  | "disableAnchorTracking"
>;

export type EditorPopoverContentProps = PopoverPrimitive.Popup.Props &
  EditorPlacementProps & {
    /** Where it portals to. The editor's container (`PortalContainerProvider`) by default, so it keeps the editor's tokens. */
    container?: PopoverPrimitive.Portal.Props["container"] | undefined;
  };

/**
 * The popup of your shadcn/ui `Popover`, placed against what the editor gives it (the selection, a
 * link, a block, an equation) rather than its trigger, and portalled into the editor's container.
 * shadcn/ui's `PopoverContent` passes only side and align on to Base UI's positioner, so this is the
 * positioner and popup themselves, as shadcn/ui's own Combobox composes them for its `anchor`. It has
 * no look of its own: each part gives it the surface it draws.
 */
export function EditorPopoverContent({
  anchor,
  side = "bottom",
  sideOffset = 4,
  align = "center",
  alignOffset = 0,
  collisionAvoidance,
  collisionBoundary,
  collisionPadding = 8,
  sticky,
  positionMethod,
  disableAnchorTracking,
  container,
  className,
  ...props
}: EditorPopoverContentProps) {
  const editorContainer = usePortalContainer();
  return (
    <PopoverPrimitive.Portal container={container ?? editorContainer}>
      <PopoverPrimitive.Positioner
        anchor={anchor}
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        collisionAvoidance={collisionAvoidance}
        collisionBoundary={collisionBoundary}
        collisionPadding={collisionPadding}
        sticky={sticky}
        positionMethod={positionMethod}
        disableAnchorTracking={disableAnchorTracking}
        className="isolate z-50"
      >
        <PopoverPrimitive.Popup data-slot="editor-popover-content" className={cn("z-50 origin-(--transform-origin) outline-none", className)} {...props} />
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}
