"use client";

import { Menu } from "@base-ui/react/menu";
import { usePortalContainer } from "@editor-components/react";
import type { ComponentProps, ReactNode } from "react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";

/**
 * A menu drawn by the --editor-menu-* tokens, on Base UI's `Menu`: the `+` menu of a message box, a
 * toolbar's "Turn into". Base UI handles the keys (arrows, Home, End, type-ahead, Escape), focus,
 * submenus, and dismissal; the menu portals into the editor's portal container, so a style's tokens
 * reach it.
 */

/**
 * An option's row: shared with the suggestion menus, so `/`, `@` and `+` line up. The pointer's
 * highlight is --editor-menu-hover, the keys' --editor-menu-highlight (`:focus-visible` in a Base UI
 * menu, `data-focus-visible` in a completion list); they are the same unless a style
 * tells them apart.
 */
export const menuItem =
  "group/item flex min-h-(--editor-menu-item-height) cursor-default select-none items-center gap-(--editor-menu-item-gap) rounded-editor-menu-item px-(--editor-menu-item-padding-x) py-[var(--editor-menu-item-padding-y,4px)] text-(length:--editor-menu-font-size) leading-(--editor-menu-line-height) outline-none data-disabled:opacity-50 data-highlighted:bg-editor-menu-hover data-highlighted:text-editor-menu-hover-foreground data-highlighted:focus-visible:bg-editor-menu-highlight data-highlighted:focus-visible:text-editor-menu-highlight-foreground data-highlighted:data-focus-visible:bg-editor-menu-highlight data-highlighted:data-focus-visible:text-editor-menu-highlight-foreground data-popup-open:bg-editor-menu-hover";

/** A muted part of a row (shortcut, chevron), in --editor-menu-highlight-muted while the keys highlight it. */
const mutedPart =
  "text-editor-menu-muted group-focus-visible/item:text-(--editor-menu-highlight-muted) group-data-focus-visible/item:text-(--editor-menu-highlight-muted)";

/**
 * A length token's value in pixels where `element` sits, or `fallback`: the gap a style puts between
 * a trigger's chip and its menu (`--editor-menu-trigger-gap`), a menu's offset from its button.
 */
export function tokenPx(element: Element | null | undefined, token: string, fallback: number): number {
  if (!element) return fallback;
  const value = Number.parseFloat(getComputedStyle(element).getPropertyValue(token));
  return Number.isNaN(value) ? fallback : value;
}

/** The menu's surface, for menus and other popups that should look like one. */
export const menuSurface =
  "font-editor rounded-editor-menu border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background p-(--editor-menu-padding) font-(--editor-menu-font-weight) text-editor-menu-foreground shadow-editor-menu outline-none";

/**
 * How a menu opens, by the --editor-menu-duration, -easing and -scale tokens: a fade from a slight
 * scale by default, at once where a style sets 0ms. A list the text opens (`/`, `@`) goes at once, as
 * its rows go with the query.
 */
export const menuEnter =
  "origin-(--transform-origin) transition-[opacity,scale] duration-(--editor-menu-duration) ease-(--editor-menu-easing) data-starting-style:scale-(--editor-menu-scale) data-starting-style:opacity-0 motion-reduce:transition-none";

/** How a menu opens and closes: `menuEnter`, then the same back over --editor-menu-exit-duration. */
export const menuMotion = `${menuEnter} data-ending-style:scale-(--editor-menu-scale) data-ending-style:opacity-0 data-ending-style:duration-(--editor-menu-exit-duration)`;

export const EditorMenu = Menu.Root;
export const EditorMenuTrigger = Menu.Trigger;
export const EditorMenuGroup = Menu.Group;

export interface EditorMenuContentProps extends Omit<ComponentProps<typeof Menu.Popup>, "className"> {
  className?: string;
  side?: ComponentProps<typeof Menu.Positioner>["side"];
  align?: ComponentProps<typeof Menu.Positioner>["align"];
  sideOffset?: number;
  /** What it opens against, when not its trigger: the whole message box, say. */
  anchor?: ComponentProps<typeof Menu.Positioner>["anchor"];
}

/** The popup, positioned by its trigger (or `anchor`) and kept on screen. */
export function EditorMenuContent({ className, side = "bottom", align = "start", sideOffset = 4, anchor, ...props }: EditorMenuContentProps) {
  const container = usePortalContainer();
  return (
    <Menu.Portal container={container}>
      <Menu.Positioner side={side} align={align} sideOffset={sideOffset} anchor={anchor} collisionPadding={8} className="z-50">
        <Menu.Popup
          {...props}
          className={cn(menuSurface, "max-h-(--available-height) min-w-44 overflow-y-auto [scrollbar-width:thin]", menuMotion, className)}
        />
      </Menu.Positioner>
    </Menu.Portal>
  );
}

export interface EditorMenuItemProps extends Omit<ComponentProps<typeof Menu.Item>, "className"> {
  className?: string;
  /** Before the label. */
  icon?: ReactNode;
  /** After the label, in the muted color: "Upload from computer". Shown as the style says (--editor-menu-description-display). */
  description?: ReactNode;
  /** At the end: a key, `⌘U`. */
  shortcut?: string;
}

/** One action. */
export function EditorMenuItem({ className, icon, description, shortcut, children, ...props }: EditorMenuItemProps) {
  return (
    <Menu.Item {...props} className={cn(menuItem, className)}>
      <ItemContent icon={icon} description={description} shortcut={shortcut}>
        {children}
      </ItemContent>
    </Menu.Item>
  );
}

function ItemContent({ icon, description, shortcut, children }: Pick<EditorMenuItemProps, "icon" | "description" | "shortcut" | "children">) {
  return (
    <>
      {icon && (
        <span
          aria-hidden
          className="flex size-[var(--editor-menu-item-icon-size,var(--editor-menu-icon-glyph-size))] flex-none items-center justify-center text-editor-menu-icon-foreground group-data-highlighted/item:text-inherit"
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">
        {children as ReactNode}
        {description && (
          <>
            {" "}
            <span className="ml-(--editor-menu-description-gap) text-editor-menu-muted [display:var(--editor-menu-description-display)]">{description}</span>
          </>
        )}
      </span>
      {shortcut && <Shortcut keys={shortcut} />}
    </>
  );
}

/** A key at an item's end, `⌘U`; each key in its own `<kbd>`, so a style can box them (`[data-slot=shortcut] kbd`). */
function Shortcut({ keys }: { keys: string }) {
  return (
    <kbd
      data-slot="shortcut"
      className={`ml-auto flex flex-none gap-(--editor-menu-shortcut-gap) font-(--editor-menu-shortcut-weight) font-sans text-(length:--editor-menu-shortcut-size) ${mutedPart}`}
    >
      {[...keys].map((key, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a shortcut's keys don't move.
        <kbd key={i}>{key}</kbd>
      ))}
    </kbd>
  );
}

/** A line between groups of items. */
export function EditorMenuSeparator({ className, ...props }: ComponentProps<typeof Menu.Separator>) {
  return (
    <Menu.Separator
      {...props}
      className={cn(
        "mx-(--editor-menu-item-padding-x) mt-(--editor-menu-separator-margin) mb-[var(--editor-menu-separator-margin-after,var(--editor-menu-separator-margin))] h-[var(--editor-menu-separator-height,var(--editor-menu-border-width))] bg-editor-menu-separator",
        className as string,
      )}
    />
  );
}

/** A group's heading. */
export function EditorMenuLabel({ className, ...props }: ComponentProps<typeof Menu.GroupLabel>) {
  return (
    <Menu.GroupLabel
      {...props}
      className={cn(
        "p-[var(--editor-menu-label-padding,6px_var(--editor-menu-item-padding-x)_4px)] font-(--editor-menu-group-label-weight) text-(length:--editor-menu-group-label-size) text-[var(--editor-menu-group-label-color,var(--editor-menu-muted))] leading-[var(--editor-menu-group-label-line-height,1.2)]",
        className as string,
      )}
    />
  );
}

/** An item that opens a submenu to its side: put `EditorMenuContent` after it, in an `EditorSubmenu`. */
export function EditorSubmenuTrigger({
  className,
  icon,
  description,
  children,
  ...props
}: Omit<EditorMenuItemProps, "shortcut"> & ComponentProps<typeof Menu.SubmenuTrigger>) {
  return (
    <Menu.SubmenuTrigger {...props} className={cn(menuItem, className as string)}>
      <ItemContent icon={icon} description={description}>
        {children}
      </ItemContent>
      <EditorIcons.chevronRight aria-hidden className={`size-3.5 flex-none ${mutedPart}`} />
    </Menu.SubmenuTrigger>
  );
}

export const EditorSubmenu = Menu.SubmenuRoot;

export const EditorMenuRadioGroup = Menu.RadioGroup;

/** One of a set, checked while it is the current one (`menuitemradio`, `aria-checked`). */
export function EditorMenuRadioItem({
  className,
  icon,
  description,
  shortcut,
  children,
  ...props
}: EditorMenuItemProps & ComponentProps<typeof Menu.RadioItem>) {
  return (
    <Menu.RadioItem {...props} className={cn(menuItem, className as string)}>
      <ItemContent icon={icon} description={description}>
        {children}
      </ItemContent>
      <Menu.RadioItemIndicator keepMounted={false} data-slot="editor-menu-check" className="flex-none">
        <EditorIcons.check aria-hidden className="size-4" />
      </Menu.RadioItemIndicator>
      {shortcut && <Shortcut keys={shortcut} />}
    </Menu.RadioItem>
  );
}

/**
 * An item that turns something on and off (`menuitemcheckbox`, `aria-checked`): a check while on, or
 * with `indicator="switch"` a switch at its end (the --editor-switch-* tokens).
 */
export function EditorMenuCheckboxItem({
  className,
  icon,
  description,
  indicator = "check",
  children,
  ...props
}: Omit<EditorMenuItemProps, "shortcut"> & ComponentProps<typeof Menu.CheckboxItem> & { indicator?: "check" | "switch" }) {
  return (
    <Menu.CheckboxItem {...props} className={cn(menuItem, className as string)}>
      <ItemContent icon={icon} description={description}>
        {children}
      </ItemContent>
      {indicator === "switch" ? (
        <span
          aria-hidden
          data-slot="editor-menu-switch"
          className="flex h-(--editor-switch-height) w-(--editor-switch-width) flex-none rounded-full bg-(--editor-switch-background) p-(--editor-switch-padding) transition-[background] duration-200 group-data-checked/item:bg-(--editor-switch-checked-background)"
        >
          <span className="aspect-square h-full rounded-full bg-(--editor-switch-thumb) transition-transform duration-200 ease-out group-data-checked/item:translate-x-[calc(var(--editor-switch-width)-var(--editor-switch-height))] motion-reduce:transition-none" />
        </span>
      ) : (
        <Menu.CheckboxItemIndicator keepMounted={false} data-slot="editor-menu-check" className="flex-none">
          <EditorIcons.check aria-hidden className="size-4" />
        </Menu.CheckboxItemIndicator>
      )}
    </Menu.CheckboxItem>
  );
}
