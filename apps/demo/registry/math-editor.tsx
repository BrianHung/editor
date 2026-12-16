"use client";

import { usePortalContainer } from "@editor-components/react";
import { Popover } from "@base-ui/react/popover";
import { MathEditor as Parts, useMathEditor } from "@editor-components/math/react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";

/**
 * The popover for an equation's TeX, under the equation while it is open. The equation previews in
 * place as you type, and says so while the TeX doesn't parse. A Base UI popover anchored to the
 * equation, styled by the --editor-menu-* tokens. With `defineMath({ edit: "in-place" })` the source
 * is edited in the line instead, and this never opens.
 */
export function MathEditor({ className }: { className?: string | undefined }) {
  const { open, block, anchor, close } = useMathEditor();
  const container = usePortalContainer();
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next, { reason }) => {
        // A click elsewhere leaves focus where it went; Escape gives it back to the text.
        if (!next) close({ focus: reason === "escape-key" });
      }}
    >
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={anchor}
          side="bottom"
          align="start"
          sideOffset={block ? 0 : 8}
          collisionPadding={8}
          collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
          className="z-50"
        >
          <Popover.Popup
            aria-label={block ? "Block equation" : "Inline equation"}
            initialFocus={false}
            finalFocus={false}
            className={cn(
              "flex w-[min(var(--available-width),25rem)] origin-(--transform-origin) flex-col overflow-hidden outline-none",
              "rounded-editor-menu border border-editor-menu-border bg-editor-menu-background text-editor-menu-foreground shadow-editor-menu",
              "transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
              className,
            )}
          >
            <div className="flex items-start bg-editor-menu-highlight/40 px-2.5 py-2">
              <Parts.Input className="field-sizing-content me-2 max-h-[50vh] min-w-0 flex-1 resize-none bg-transparent font-mono text-base leading-[1.5] outline-none placeholder:text-editor-menu-muted sm:text-sm" />
              <Parts.Done className="inline-flex h-6 flex-none touch-manipulation select-none items-center gap-1 rounded-md bg-primary px-1.5 font-medium text-primary-foreground text-sm transition-transform duration-100 ease-out active:scale-[0.97]">
                Done
                <EditorIcons.enter aria-hidden className="size-3.5" />
              </Parts.Done>
            </div>
            <Parts.ErrorMessage className="px-2.5 py-2 text-destructive/80 text-xs leading-[1.5] before:content-['Invalid_equation:_']" />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
