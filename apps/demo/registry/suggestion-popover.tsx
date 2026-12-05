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

/**
 * What menus open against, instead of the trigger's text: the whole message box, as Slack's do.
 * The offsets move the menu from that element's edge (negative overlaps it).
 */
export const MenuAnchor = createContext<{ element: Element | null; sideOffset?: number; alignOffset?: number } | null>(null);

/**
 * A length token's value in pixels where the editor sits: the gap a style puts between a trigger's
 * chip and its menu (`--editor-menu-trigger-gap`), and how far the menu's edge sits from the chip's
 * (`--editor-menu-trigger-shift`, negative to its left).
 */
export function tokenPx(element: Element | null | undefined, token: string, fallback: number): number {
  if (!element) return fallback;
  const value = Number.parseFloat(getComputedStyle(element).getPropertyValue(token));
  return Number.isNaN(value) ? fallback : value;
}

/** A suggestion menu's option: the same row as `EditorMenu`'s, by the --editor-menu-item-* tokens. */
export { menuItem as suggestionItem } from "@/components/ui/editor-menu";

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

/** "Enter", on the highlighted option only, where a style shows it (--editor-menu-enter-display). */
export function EnterHint() {
  return (
    <kbd
      aria-hidden
      className="ml-auto hidden flex-none rounded-[4px] bg-editor-menu-enter-background px-1 font-sans text-[13px] text-editor-menu-enter-foreground leading-[21px] group-data-highlighted/item:[display:var(--editor-menu-enter-display)]"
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
  sideOffset,
  anchor,
  className,
  children,
}: {
  menu: ReturnType<typeof useSuggestionMenu<T>>;
  /** What a screen reader calls the list: "Blocks", "People". */
  "aria-label": string;
  /** Overrides `MenuSide`. */
  side?: "top" | "bottom";
  /** The gap between the menu and what it opens against. */
  sideOffset?: number;
  /** What it opens against, when not the trigger's line: the whole message box, say. */
  anchor?: Element | null;
  className?: string;
  children: (items: T[]) => ReactNode;
}) {
  const container = usePortalContainer();
  const preferred = useContext(MenuSide);
  const boundary = useContext(MenuBoundary);
  const at = useContext(MenuAnchor);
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
            anchor={anchor ?? at?.element ?? menu.anchor}
            side={side ?? preferred}
            align="start"
            sideOffset={sideOffset ?? at?.sideOffset ?? (() => tokenPx(menu.view?.dom, "--editor-menu-trigger-gap", 4))}
            alignOffset={at?.alignOffset ?? (() => tokenPx(menu.view?.dom, "--editor-menu-trigger-shift", 0))}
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
