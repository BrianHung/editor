"use client";

import { Popover } from "@base-ui/react/popover";
import type { Completion, Option } from "@editor-components/autocomplete";
import { Autocomplete, useAutocomplete } from "@editor-components/autocomplete/react";
import { useEditorView, usePortalContainer } from "@editor-components/react";
import { type ReactNode, useContext, useEffect, useState } from "react";
import { menuItem } from "@/components/ui/editor-menu";
import { MenuAnchor, MenuBoundary, MenuSide, tokenPx } from "@/components/ui/suggestion-popover";
import { cn } from "@/lib/utils";

/** A completion as a menu row shows it: an icon, a shortcut and a preview, beside `Completion`'s label and detail. */
export interface MenuCompletion extends Completion {
  icon?: ReactNode;
  /** Keys that do the same, shown at the row's end where a style shows them: `⌘⌥1`, `#`. */
  shortcut?: string;
  /** Shown beside the menu while the row is highlighted, where a style shows previews. */
  preview?: ReactNode;
}

export interface AutocompleteMenuProps<C extends MenuCompletion> {
  /** What a screen reader calls the list: "Blocks", "People". */
  "aria-label": string;
  /** Overrides `MenuSide`. */
  side?: "top" | "bottom";
  /** What it opens against, when not the query's chip: the whole message box, say. `MenuAnchor` sets it too. */
  anchor?: Element | null;
  /** The gap between the menu and what it opens against (negative overlaps it); `MenuAnchor`'s, or --editor-menu-trigger-gap, by default. */
  sideOffset?: number;
  /** A row's content, for completions of your own; by default its icon, label, detail and shortcut. */
  children?: (option: Option<C>) => ReactNode;
  /** While a source is answering with nothing to show yet. */
  pending?: ReactNode;
  /** When nothing matches. Without it, the menu closes instead. */
  empty?: ReactNode;
  /** Below the list, outside its scroll: "Close menu  esc". */
  footer?: ReactNode;
  className?: string;
}

/** A row's icon, label (with the match marked), detail and shortcut. */
export function MenuRow({ option }: { option: Option<MenuCompletion> }) {
  const { icon, detail, shortcut } = option.completion;
  return (
    <>
      {icon && (
        <span
          aria-hidden
          className="flex size-(--editor-menu-icon-glyph-size) flex-none items-center justify-center text-editor-menu-muted group-data-highlighted/item:text-inherit"
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">
        <Autocomplete.Label
          option={option}
          className="[&_mark]:bg-(--editor-menu-match-background) [&_mark]:font-(--editor-menu-match-weight) [&_mark]:text-(--editor-menu-match-color)"
        />
        {detail && <span className="ml-1.5 text-editor-menu-muted [display:var(--editor-menu-description-display)]">{detail}</span>}
      </span>
      {shortcut && (
        <kbd className="ml-auto flex-none font-(--editor-menu-shortcut-weight) font-sans text-(length:--editor-menu-shortcut-size) text-editor-menu-muted [display:var(--editor-menu-shortcut-display)]">
          {shortcut}
        </kbd>
      )}
    </>
  );
}

/**
 * The open completion list in a Base UI popover under the query's chip, its left edge on the
 * chip's (or against `MenuAnchor`'s element, the whole message box, where one is given): sections under their headings, the highlighted row's preview beside it, a pending row
 * while a source answers, and an optional footer. Focus stays in the text. Styled by the
 * --editor-menu-* tokens. The row the keys highlight is `data-focus-visible` (--editor-menu-highlight),
 * the one the pointer is on isn't (--editor-menu-hover), as in an `EditorMenu`.
 */
export function AutocompleteMenu<C extends MenuCompletion = MenuCompletion>({
  "aria-label": label,
  side,
  anchor,
  sideOffset,
  children,
  pending,
  empty,
  footer,
  className,
}: AutocompleteMenuProps<C>) {
  const list = useAutocomplete<C>();
  const view = useEditorView();
  const container = usePortalContainer();
  const preferred = useContext(MenuSide);
  const boundary = useContext(MenuBoundary);
  const at = useContext(MenuAnchor);
  const nothing = !list.options.length && !(list.pending ? pending : empty);
  const preview = list.active?.completion.preview;
  // The pointer moving in the list highlights rows its way; a key in the text hands them back to the keys.
  const [pointer, setPointer] = useState(false);
  const dom = view?.dom;
  useEffect(() => {
    if (!dom) return;
    const keys = () => setPointer(false);
    dom.addEventListener("keydown", keys);
    return () => dom.removeEventListener("keydown", keys);
  }, [dom]);
  useEffect(() => {
    if (!list.open) setPointer(false);
  }, [list.open]);
  return (
    <Popover.Root open={list.open && !nothing} onOpenChange={(next) => !next && list.close()}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={anchor ?? at?.element ?? list.anchor}
          side={side ?? preferred}
          align="start"
          sideOffset={sideOffset ?? at?.sideOffset ?? (() => tokenPx(view?.dom, "--editor-menu-trigger-gap", 4))}
          alignOffset={at?.alignOffset ?? (() => tokenPx(view?.dom, "--editor-menu-trigger-shift", 0))}
          collisionPadding={8}
          collisionBoundary={boundary ?? "clipping-ancestors"}
          collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
          className="z-50"
        >
          <Popover.Popup initialFocus={false} finalFocus={false} role="presentation" className="relative font-editor outline-none">
            <Autocomplete.Provider value={list}>
              <div
                className={cn(
                  "flex max-h-[min(var(--available-height),var(--editor-menu-max-height,22rem))] w-[min(var(--editor-menu-width),var(--available-width))] flex-col overflow-hidden",
                  "rounded-editor-menu border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background font-(--editor-menu-font-weight) text-editor-menu-foreground shadow-editor-menu",
                  className,
                )}
              >
                <Autocomplete.List
                  aria-label={label}
                  onMouseMove={(e) => (e.movementX || e.movementY) && setPointer(true)}
                  className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-(--editor-menu-padding) [scrollbar-width:thin]"
                >
                  {list.groups.map((group, i) => (
                    <Autocomplete.Group
                      key={group.section?.name ?? ""}
                      label={group.section?.name}
                      className={cn(
                        i > 0 &&
                          "mt-(--editor-menu-separator-margin) border-editor-menu-border border-t-(length:--editor-menu-group-border-width,0) pt-(--editor-menu-separator-margin)",
                      )}
                      labelProps={{
                        className:
                          "px-(--editor-menu-item-padding-x) pt-(--editor-menu-group-label-padding-top,0.375rem) pb-1 font-(--editor-menu-group-label-weight) text-(length:--editor-menu-group-label-size) text-editor-menu-muted leading-(--editor-menu-group-label-line-height,inherit) [display:var(--editor-menu-group-label-display)]",
                      }}
                    >
                      {group.options.map(({ option, index }) => (
                        <Autocomplete.Item
                          key={`${option.source}-${option.completion.label}-${option.completion.detail ?? ""}`}
                          index={index}
                          data-focus-visible={(!pointer && index === list.selected) || undefined}
                          className={menuItem}
                        >
                          {children ? children(option) : <MenuRow option={option} />}
                        </Autocomplete.Item>
                      ))}
                    </Autocomplete.Group>
                  ))}
                  <Autocomplete.Status
                    pending={pending}
                    empty={empty}
                    className="flex min-h-(--editor-menu-item-height) items-center gap-2 px-(--editor-menu-item-padding-x) text-(length:--editor-menu-font-size) text-editor-menu-muted empty:hidden"
                  />
                </Autocomplete.List>
                {footer && <div className="flex-none border-editor-menu-border border-t p-(--editor-menu-padding)">{footer}</div>}
              </div>
              {preview && (
                <div
                  aria-hidden
                  className="absolute top-(--editor-menu-preview-offset,3.5rem) left-[calc(100%+var(--editor-menu-preview-gap,0.5rem))] w-(--editor-menu-preview-width,15rem) rounded-editor-menu border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background p-2 text-editor-menu-foreground shadow-editor-menu [display:var(--editor-menu-preview-display,none)]"
                >
                  {preview}
                </div>
              )}
            </Autocomplete.Provider>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
