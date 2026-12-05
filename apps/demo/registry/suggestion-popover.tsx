"use client";

import { Popover } from "@base-ui/react/popover";
import { SuggestionMenu, usePortalContainer, type useSuggestionMenu } from "@editor-components/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A suggestion menu's list in a Base UI popover under its trigger (`/`, `@`). Focus stays in the
 * text, which moves through the list with the arrow keys. Styled by the --editor-menu-* tokens.
 */
export function SuggestionPopover<T>({
  menu,
  "aria-label": label,
  className,
  children,
}: {
  menu: ReturnType<typeof useSuggestionMenu<T>>;
  /** What a screen reader calls the list: "Blocks", "People". */
  "aria-label": string;
  className?: string;
  children: (items: T[]) => ReactNode;
}) {
  const container = usePortalContainer();
  return (
    <SuggestionMenu.Provider value={menu}>
      <Popover.Root
        open={!!menu.open}
        onOpenChange={(next) => {
          // A click elsewhere closes it, as Escape in the text does.
          if (!next && menu.open) menu.close();
        }}
      >
        <Popover.Portal container={container}>
          <Popover.Positioner
            anchor={menu.anchor}
            side="bottom"
            align="start"
            sideOffset={4}
            collisionPadding={8}
            // Below the line or above it, never beside: the list shrinks to the room there is.
            collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
            className="z-50"
          >
            <Popover.Popup initialFocus={false} finalFocus={false} role="presentation" className="font-editor outline-none">
              <SuggestionMenu.List
                aria-label={label}
                className={cn(
                  "flex max-h-[min(var(--available-height),22rem)] w-(--editor-menu-width) flex-col overflow-y-auto overscroll-contain p-(--editor-menu-padding)",
                  "rounded-editor-menu border border-editor-menu-border bg-editor-menu-background text-editor-menu-foreground shadow-editor-menu",
                  className,
                )}
              >
                {children}
              </SuggestionMenu.List>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </SuggestionMenu.Provider>
  );
}
