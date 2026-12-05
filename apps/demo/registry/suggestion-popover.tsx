"use client";

import { Popover } from "@base-ui/react/popover";
import { SuggestionMenu, usePortalContainer, type useSuggestionMenu } from "@editor-components/react";
import { createContext, type ReactNode, useContext } from "react";
import { cn } from "@/lib/utils";

/**
 * Which side of the trigger menus open on. A page opens them below the line; a message box sits at
 * the bottom of its window, so `MessageComposer` opens them above. Either flips when there's no room.
 */
export const MenuSide = createContext<"top" | "bottom">("bottom");

/**
 * The region menus stay inside, flipping and shrinking to fit it: a panel, a card. The viewport
 * when unset.
 */
export const MenuBoundary = createContext<Element | null>(null);

/** A suggestion menu's option, sized and colored by the --editor-menu-item-* tokens. */
export const suggestionItem =
  "group/item flex min-h-(--editor-menu-item-height) cursor-default select-none items-center gap-(--editor-menu-item-gap) rounded-editor-menu-item px-(--editor-menu-item-padding-x) py-1 text-(length:--editor-menu-font-size) outline-none data-highlighted:bg-editor-menu-highlight data-highlighted:text-editor-menu-highlight-foreground";

/** `text` with the first run that matches `query` in a `<mark>`, colored by --editor-menu-match-*. */
export function Match({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark data-slot="match" className="bg-(--editor-menu-match-background) font-(--editor-menu-match-weight) text-(--editor-menu-match-color)">
        {text.slice(at, at + query.length)}
      </mark>
      {text.slice(at + query.length)}
    </>
  );
}

/** "Enter", on the highlighted option only, where a look shows it (--editor-menu-enter-display). */
export function EnterHint() {
  return (
    <kbd
      aria-hidden
      className="ml-auto hidden flex-none rounded-[4px] bg-editor-menu-enter-background px-1 font-sans text-[13px] text-editor-menu-muted leading-[21px] group-data-highlighted/item:[display:var(--editor-menu-enter-display)]"
    >
      Enter
    </kbd>
  );
}

/**
 * A suggestion menu's list in a Base UI popover by its trigger (`/`, `@`, `:`). Focus stays in the
 * text, which moves through the list with the arrow keys. Styled by the --editor-menu-* tokens.
 */
export function SuggestionPopover<T>({
  menu,
  "aria-label": label,
  side,
  className,
  children,
}: {
  menu: ReturnType<typeof useSuggestionMenu<T>>;
  /** What a screen reader calls the list: "Blocks", "People". */
  "aria-label": string;
  /** Overrides `MenuSide`. */
  side?: "top" | "bottom";
  className?: string;
  children: (items: T[]) => ReactNode;
}) {
  const container = usePortalContainer();
  const preferred = useContext(MenuSide);
  const boundary = useContext(MenuBoundary);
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
            side={side ?? preferred}
            align="start"
            sideOffset={4}
            collisionPadding={8}
            collisionBoundary={boundary ?? "clipping-ancestors"}
            // Below the line or above it, never beside: the list shrinks to the room there is.
            collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
            className="z-50"
          >
            <Popover.Popup initialFocus={false} finalFocus={false} role="presentation" className="font-editor outline-none">
              <SuggestionMenu.List
                aria-label={label}
                className={cn(
                  "flex max-h-[min(var(--available-height),22rem)] w-[min(var(--editor-menu-width),var(--available-width))] flex-col overflow-y-auto overscroll-contain p-(--editor-menu-padding) [scrollbar-width:thin]",
                  "rounded-editor-menu border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background font-(--editor-menu-font-weight) text-editor-menu-foreground shadow-editor-menu",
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
