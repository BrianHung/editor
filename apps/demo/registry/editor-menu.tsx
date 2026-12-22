"use client";

import { DirectionProvider } from "@base-ui/react/direction-provider";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import type { Command } from "@editor-components/core";
import { useEditorView, usePortalContainer, useTextDirection } from "@editor-components/react";
import { type ComponentProps, createContext, type ReactNode, useContext, useMemo, useRef, useState } from "react";
import { DropdownMenu, DropdownMenuGroup, DropdownMenuRadioGroup, DropdownMenuSub, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EditorIcons } from "@/lib/editor-icons";
import type { EditorPlacementProps } from "@/components/ui/editor-popover";
import { ariaKeyShortcuts, useShortcut } from "@/components/ui/editor-tooltip";
import { cn } from "@/lib/utils";

/*
 * The editor's menus: your shadcn `dropdown-menu` for the root, trigger, groups and submenus, with a
 * popup and rows the editor draws itself. The popup is Base UI's positioner and popup, as
 * `EditorPopoverContent` is, since shadcn/ui's `DropdownMenuContent` passes on only side and align:
 * it portals into the editor's container and can open against an anchor that isn't its trigger. The
 * rows read the --editor-menu-* tokens a style measures (height, padding, the pointer's and the keys'
 * highlight), and show a command's keys.
 */

/** A menu's surface, for any popup that should look like one. */
export const menuSurface =
  "font-editor rounded-(--editor-menu-radius) border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background py-(--editor-menu-padding-block) px-(--editor-menu-padding-inline) font-(--editor-menu-font-weight) text-editor-menu-foreground text-[length:inherit] shadow-(--editor-menu-shadow) ring-0 outline-none";

/**
 * How a menu opens: a fade from --editor-menu-scale over --editor-menu-duration, at once where a
 * style sets 0ms. A list the text opens (`/`, `@`) takes only this, as its rows change with the query.
 */
export const menuEnter =
  "origin-[var(--editor-menu-origin,var(--transform-origin))] transition-[opacity,scale] duration-(--editor-menu-duration) ease-(--editor-menu-easing) data-starting-style:scale-(--editor-menu-scale) data-starting-style:opacity-0 motion-reduce:transition-none";

/** How a menu opens and closes: `menuEnter`, then back over --editor-menu-exit-duration. */
export const menuMotion = `${menuEnter} data-ending-style:scale-(--editor-menu-scale) data-ending-style:opacity-0 data-ending-style:duration-(--editor-menu-exit-duration)`;

/**
 * A row, shared with the suggestion menus so `/`, `@` and `+` line up. The pointer highlights it in
 * --editor-menu-hover; the keys in --editor-menu-highlight, plus --editor-menu-highlight-ring once an
 * arrow moved it (`:focus-visible` here, `data-keys`/`data-arrowed` on a filtered menu or a list).
 */
export const menuItem =
  "group/item flex min-h-(--editor-menu-item-height) cursor-default select-none items-center gap-(--editor-menu-item-gap) rounded-editor-menu-item px-(--editor-menu-item-padding-x) py-[var(--editor-menu-item-padding-y,4px)] text-(length:--editor-menu-font-size) leading-(--editor-menu-line-height) outline-none data-disabled:opacity-50 data-highlighted:bg-editor-menu-hover data-highlighted:text-editor-menu-hover-foreground data-highlighted:focus-visible:bg-editor-menu-highlight data-highlighted:focus-visible:text-editor-menu-highlight-foreground data-highlighted:focus-visible:[box-shadow:var(--editor-menu-highlight-ring,none)] data-highlighted:data-focus-visible:bg-editor-menu-highlight data-highlighted:data-focus-visible:text-editor-menu-highlight-foreground data-highlighted:data-focus-visible:[box-shadow:var(--editor-menu-focus-ring,none)] in-data-arrowed:data-highlighted:data-focus-visible:[box-shadow:var(--editor-menu-highlight-ring,var(--editor-menu-focus-ring,none))] in-data-keys:data-highlighted:bg-editor-menu-highlight in-data-keys:data-highlighted:text-editor-menu-highlight-foreground in-data-arrowed:data-highlighted:[box-shadow:var(--editor-menu-highlight-ring,none)] data-popup-open:bg-editor-menu-hover";

/** A row's muted part (shortcut, chevron), in --editor-menu-highlight-muted while the keys highlight it. */
const highlightedMuted =
  "group-focus-visible/item:text-editor-menu-highlight-muted group-data-focus-visible/item:text-editor-menu-highlight-muted in-data-keys:group-data-highlighted/item:text-editor-menu-highlight-muted";

/** The menu's open submenu, which the pointer may have opened while focus stayed in the menu's field. */
const OpenSubmenu = createContext<{ current: MenuPrimitive.Root.Actions | null } | null>(null);

/** Opens the submenu around it, while it is closed. */
const SubmenuPress = createContext<(() => void) | null>(null);

/**
 * A submenu's popup, which opens beside its row at once, its first row level with it: the row, or
 * null outside a submenu.
 */
const InSubmenu = createContext<{ current: HTMLElement | null } | null>(null);

/**
 * A submenu's `finalFocus`: back to its row while the menu around it stays open (← or Escape), and
 * nowhere when the whole menu closed (a pick, a press outside), whose own `finalFocus`
 * (`useMenuFocus`) says where focus goes. Base UI's default sends it to the row, which is closing
 * too, and so on to the menu's button: a pick that changed nothing, so drew nothing first, left
 * focus on the button.
 */
const submenuFinalFocus = (row: { current: HTMLElement | null }) => () =>
  row.current?.closest("[role=menu]")?.hasAttribute("data-open") === true;

/**
 * The root: your `DropdownMenu`, not modal by default, so the page stays live and the editor keeps
 * its selection painted while the menu is open. Its keys follow the editor's text direction, which
 * Base UI reads from its `DirectionProvider` and not from the page: in right-to-left text ← opens a
 * submenu and → closes it, as its chevrons point.
 */
function EditorMenu({ modal = false, ...props }: ComponentProps<typeof DropdownMenu>) {
  const submenu = useRef<MenuPrimitive.Root.Actions | null>(null);
  return (
    <DirectionProvider direction={useTextDirection()}>
      <OpenSubmenu.Provider value={submenu}>
        <DropdownMenu data-slot="editor-menu" modal={modal} {...props} />
      </OpenSubmenu.Provider>
    </DirectionProvider>
  );
}

/**
 * Your `DropdownMenuTrigger`. One that opens on hover waits for the pointer to move: a browser sends a
 * still pointer a move when what is under it changes, so a toolbar coming up under it would open it.
 */
function EditorMenuTrigger({ onMouseMove, ...props }: ComponentProps<typeof DropdownMenuTrigger>) {
  return (
    <DropdownMenuTrigger
      data-slot="editor-menu-trigger"
      onMouseMove={(event) => {
        if (props.openOnHover && !event.movementX && !event.movementY) event.preventBaseUIHandler();
        onMouseMove?.(event);
      }}
      {...props}
    />
  );
}

type EditorMenuContentProps = MenuPrimitive.Popup.Props &
  EditorPlacementProps & {
    /** Where it portals to. The editor's container by default, so it keeps the editor's tokens. */
    container?: MenuPrimitive.Portal.Props["container"] | undefined;
    /**
     * Whether it takes focus as it opens (the default). Base UI 1.9's types leave it out though
     * `MenuPrimitive.Popup` reads it; the e2e test "a toolbar coming up under a resting pointer…" pins it.
     */
    initialFocus?: boolean | (() => boolean) | undefined;
    /** The menu's name, for its own tokens: `[data-menu="color"] { --editor-menu-width: 220px }`. */
    "data-menu"?: string | undefined;
  };

/**
 * Beside its trigger, kept on screen: flipped to the other side, slid along its row, and with room on
 * neither side (a phone), dropped below or above it.
 */
const besideFallback = { side: "flip", align: "shift", fallbackAxisSide: "end" } as const;

/**
 * A submenu's first row level with the row that opened it (its last with an `end` one): the popup is
 * pulled past its own padding and border, beside its row only, not where it dropped under it.
 */
const submenuAlign =
  "data-[side=left]:data-[align=start]:-mt-[calc(var(--editor-menu-padding-block)+var(--editor-menu-border-width))] data-[side=right]:data-[align=start]:-mt-[calc(var(--editor-menu-padding-block)+var(--editor-menu-border-width))] data-[side=left]:data-[align=end]:-mb-[calc(var(--editor-menu-padding-block)+var(--editor-menu-border-width))] data-[side=right]:data-[align=end]:-mb-[calc(var(--editor-menu-padding-block)+var(--editor-menu-border-width))]";

/** The popup, in the editor's portal container, against its trigger or `anchor`, kept on screen. */
function EditorMenuContent({
  anchor,
  side = "bottom",
  sideOffset = 4,
  align = "start",
  alignOffset = 0,
  collisionAvoidance,
  collisionBoundary,
  collisionPadding = 8,
  sticky,
  positionMethod,
  disableAnchorTracking,
  container,
  className,
  ref,
  ...props
}: EditorMenuContentProps) {
  const submenu = useContext(InSubmenu);
  const finalFocus = useMemo(() => submenu && submenuFinalFocus(submenu), [submenu]);
  const editorContainer = usePortalContainer();
  // The editor's direction, so `align="start"` and the menu's text follow it out of the editor.
  const dir = useTextDirection();
  return (
    <MenuPrimitive.Portal container={container ?? editorContainer}>
      <MenuPrimitive.Positioner
        anchor={anchor}
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        // Beside its trigger, it drops below or above where neither side has room (a phone), as a
        // submenu does; Base UI keeps a menu that opens below or above on that axis, scrolled to fit.
        collisionAvoidance={collisionAvoidance ?? (side === "top" || side === "bottom" ? undefined : besideFallback)}
        collisionBoundary={collisionBoundary}
        collisionPadding={collisionPadding}
        sticky={sticky}
        positionMethod={positionMethod}
        disableAnchorTracking={disableAnchorTracking}
        dir={dir}
        className="isolate z-50 outline-none"
      >
        <MenuPrimitive.Popup
          data-slot="editor-menu-content"
          dir={dir}
          ref={ref}
          data-submenu={submenu ? true : undefined}
          {...(finalFocus && { finalFocus })}
          className={cn(
            menuSurface,
            "editor-menu-scroll-fade max-h-(--available-height) w-auto min-w-44 overflow-y-auto [scrollbar-width:thin]",
            // A submenu opens at once, as Notion's do: one that grows in reads as a ghost over its parent.
            submenu ? submenuAlign : menuMotion,
            className,
          )}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

function EditorMenuGroup(props: ComponentProps<typeof DropdownMenuGroup>) {
  return <DropdownMenuGroup data-slot="editor-menu-group" {...props} />;
}

/** A group's heading. */
function EditorMenuLabel({ className, ...props }: MenuPrimitive.GroupLabel.Props) {
  return (
    <MenuPrimitive.GroupLabel
      data-slot="editor-menu-label"
      className={cn(
        "p-[var(--editor-menu-label-padding,6px_var(--editor-menu-item-padding-x)_4px)] font-(--editor-menu-group-label-weight) text-(length:--editor-menu-group-label-size) text-[var(--editor-menu-group-label-color,var(--editor-menu-muted))] leading-[var(--editor-menu-group-label-line-height,1.2)]",
        className,
      )}
      {...props}
    />
  );
}

/** A shortcut's keys: each symbol is one, and a key's name, `Del`, is one. */
const splitKeys = (shortcut: string) => (/^\w+$/.test(shortcut) ? [shortcut] : [...shortcut]);

/** A shortcut as `aria-keyshortcuts` names it: `⌘⇧S` is `Meta+Shift+S`. */
const shortcutAria = (shortcut: string | readonly string[]) => ariaKeyShortcuts(typeof shortcut === "string" ? splitKeys(shortcut) : shortcut);

/**
 * Keys at a row's end, `⌘U`, each in its own `<kbd>`, boxed --editor-menu-key-size square where a
 * style sets --editor-menu-key-border, and in that order in right-to-left text too. Screen readers
 * hear the row's `aria-keyshortcuts` instead.
 */
function EditorMenuShortcut({
  keys,
  className,
  ...props
}: Omit<ComponentProps<"kbd">, "children"> & {
  /** The keys: a string of symbols, `"⌘U"`, each one key, or the keys themselves, `["⌘", "Del"]`. */
  keys: string | readonly string[];
}) {
  return (
    <kbd
      aria-hidden
      // Keys read left to right in right-to-left text too: ⌘⇧M, not M⇧⌘.
      dir="ltr"
      data-slot="editor-menu-shortcut"
      className={cn(
        "ml-auto flex flex-none gap-(--editor-menu-shortcut-gap) font-(--editor-menu-shortcut-weight) font-sans text-(length:--editor-menu-shortcut-size) tracking-(--editor-menu-shortcut-tracking) text-[var(--editor-menu-shortcut-color,var(--editor-menu-muted))]",
        highlightedMuted,
        className,
      )}
      {...props}
    >
      {(typeof keys === "string" ? splitKeys(keys) : keys).map((key, i) => (
        <kbd
          // biome-ignore lint/suspicious/noArrayIndexKey: a shortcut's keys don't move.
          key={i}
          className="flex h-(--editor-menu-key-size,auto) w-(--editor-menu-key-size,auto) items-center justify-center rounded-[var(--editor-menu-key-radius,0)] font-[inherit] [border:var(--editor-menu-key-border,none)]"
        >
          {key}
        </kbd>
      ))}
    </kbd>
  );
}

interface RowProps {
  /** Before the label. */
  icon?: ReactNode | undefined;
  /** After the label, muted: "Upload from computer". Shown as the style says (--editor-menu-description-display). */
  description?: ReactNode | undefined;
}

/** A row's icon, label and description. */
function Row({ icon, description, children }: RowProps & { children?: ReactNode }) {
  return (
    <>
      {icon && (
        <span
          aria-hidden
          data-slot="editor-menu-icon"
          className="flex size-[var(--editor-menu-item-icon-size,var(--editor-icon-size))] flex-none items-center justify-center text-editor-menu-icon-foreground group-data-highlighted/item:text-inherit"
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">
        {children}
        {description && (
          // Its gap is its ::before's padding, which takes the description's display: beside the label
          // it is room, under it an empty line of no height, so a description never starts indented.
          <span className="text-editor-menu-muted [display:var(--editor-menu-description-display)] before:ps-(--editor-menu-description-gap) before:content-[''] before:[display:inherit]">
            {description}
          </span>
        )}
      </span>
    </>
  );
}

type EditorMenuItemProps = MenuPrimitive.Item.Props &
  RowProps & {
    /** At the end: a key, `⌘U` or `["⌘", "U"]`, for an action no named command runs. */
    shortcut?: string | readonly string[] | undefined;
    /** The command the item runs, whose keys in the editor's keymap show in place of `shortcut`. */
    command?: Command.Named | undefined;
  };

/** One action. */
function EditorMenuItem({ className, command, shortcut, ...props }: EditorMenuItemProps) {
  return command ? (
    <BoundItem data-slot="editor-menu-item" className={className} command={command} shortcut={shortcut} {...props} />
  ) : (
    <Item data-slot="editor-menu-item" className={className} keys={shortcut} aria-keyshortcuts={shortcut && shortcutAria(shortcut)} {...props} />
  );
}

/** An item whose keys are its command's in the editor, read only inside one. */
function BoundItem({ command, shortcut, ...props }: Omit<EditorMenuItemProps, "command"> & { command: Command.Named }) {
  const bound = useShortcut(command);
  const keys = bound?.keys ?? shortcut;
  return <Item keys={keys} aria-keyshortcuts={bound?.aria ?? (keys && shortcutAria(keys))} {...props} />;
}

function Item({
  className,
  icon,
  description,
  keys,
  children,
  ...props
}: MenuPrimitive.Item.Props & RowProps & { keys?: string | readonly string[] | undefined }) {
  return (
    <MenuPrimitive.Item data-slot="editor-menu-item" className={cn(menuItem, className)} {...props}>
      <Row icon={icon} description={description}>
        {children}
      </Row>
      {keys && <EditorMenuShortcut keys={keys} />}
    </MenuPrimitive.Item>
  );
}

const check = <EditorIcons.check aria-hidden className="size-(--editor-icon-size)" />;

/** One of a set, checked while it is the current one (`menuitemradio`). */
function EditorMenuRadioItem({
  className,
  icon,
  description,
  shortcut,
  children,
  ...props
}: MenuPrimitive.RadioItem.Props &
  RowProps & {
    /** At the end: its key, `⌘1` or `["⌘", "1"]`, also its `aria-keyshortcuts`. */
    shortcut?: string | readonly string[] | undefined;
  }) {
  return (
    <MenuPrimitive.RadioItem
      data-slot="editor-menu-radio-item"
      aria-keyshortcuts={shortcut && shortcutAria(shortcut)}
      className={cn(menuItem, className)}
      {...props}
    >
      <Row icon={icon} description={description}>
        {children}
      </Row>
      <MenuPrimitive.RadioItemIndicator keepMounted={false} data-slot="editor-menu-check" className="flex-none">
        {check}
      </MenuPrimitive.RadioItemIndicator>
      {shortcut && <EditorMenuShortcut keys={shortcut} />}
    </MenuPrimitive.RadioItem>
  );
}

/**
 * Something on or off (`menuitemcheckbox`): a check while on, or with `indicator="switch"` a switch
 * at the row's end, drawn by the --editor-switch-* tokens.
 */
function EditorMenuCheckboxItem({
  className,
  icon,
  description,
  indicator = "check",
  children,
  ...props
}: MenuPrimitive.CheckboxItem.Props &
  RowProps & {
    /** How it shows on: a check after the label (the default), or a switch at the row's end. */
    indicator?: "check" | "switch" | undefined;
  }) {
  return (
    <MenuPrimitive.CheckboxItem data-slot="editor-menu-checkbox-item" className={cn(menuItem, className)} {...props}>
      <Row icon={icon} description={description}>
        {children}
      </Row>
      {indicator === "switch" ? (
        <span
          aria-hidden
          data-slot="editor-menu-switch"
          className="flex h-(--editor-switch-height) w-(--editor-switch-width) flex-none rounded-full bg-[var(--editor-switch-background,var(--editor-border))] p-(--editor-switch-padding) transition-[background] duration-200 group-data-checked/item:bg-[var(--editor-switch-checked-background,var(--editor-accent))]"
        >
          <span className="aspect-square h-full rounded-full bg-(--editor-switch-thumb) transition-transform duration-200 ease-out group-data-checked/item:translate-x-[calc(var(--editor-switch-width)-var(--editor-switch-height))] motion-reduce:transition-none" />
        </span>
      ) : (
        <MenuPrimitive.CheckboxItemIndicator keepMounted={false} data-slot="editor-menu-check" className="flex-none">
          {check}
        </MenuPrimitive.CheckboxItemIndicator>
      )}
    </MenuPrimitive.CheckboxItem>
  );
}

function EditorMenuRadioGroup(props: ComponentProps<typeof DropdownMenuRadioGroup>) {
  return <DropdownMenuRadioGroup data-slot="editor-menu-radio-group" {...props} />;
}

/** A line between groups of rows. */
function EditorMenuSeparator({ className, ...props }: MenuPrimitive.Separator.Props) {
  return (
    <MenuPrimitive.Separator
      data-slot="editor-menu-separator"
      className={cn(
        "mx-[var(--editor-menu-separator-inset,calc(var(--editor-menu-padding-inline)*-1))] mt-(--editor-menu-separator-margin) mb-[var(--editor-menu-separator-margin-after,var(--editor-menu-separator-margin))] h-[var(--editor-menu-separator-height,var(--editor-menu-border-width))] bg-editor-menu-separator",
        className,
      )}
      {...props}
    />
  );
}

/**
 * A submenu: your `DropdownMenuSub`, which its menu's `useCloseSubmenu` closes. A click on its row
 * opens it, as resting on the row does: Base UI leaves a mouse press to the hover it expects first,
 * which a pointer already still on the row, or a quick one, never gives.
 */
function EditorSubmenu({ onOpenChange, children, ...props }: ComponentProps<typeof DropdownMenuSub>) {
  const parent = useContext(OpenSubmenu);
  const actions = useRef<MenuPrimitive.Root.Actions | null>(null);
  const own = useRef<MenuPrimitive.Root.Actions | null>(null);
  const [open, setOpen] = useState(props.defaultOpen ?? false);
  const row = useRef<HTMLElement | null>(null);
  const track = (next: boolean) => {
    if (parent && next) parent.current = actions.current;
    else if (parent?.current === actions.current) parent.current = null;
    setOpen(next);
  };
  return (
    <DropdownMenuSub
      data-slot="editor-submenu"
      open={open}
      {...props}
      actionsRef={actions}
      onOpenChange={(next, details) => {
        track(next);
        onOpenChange?.(next, details);
      }}
    >
      <SubmenuPress.Provider value={open ? null : () => track(true)}>
        <OpenSubmenu.Provider value={own}>
          <InSubmenu.Provider value={row}>{children}</InSubmenu.Provider>
        </OpenSubmenu.Provider>
      </SubmenuPress.Provider>
    </DropdownMenuSub>
  );
}

/** The row that opens a submenu to its side: put an `EditorMenuContent` after it, in an `EditorSubmenu`. */
function EditorSubmenuTrigger({ className, icon, description, children, onClick, ref, ...props }: MenuPrimitive.SubmenuTrigger.Props & RowProps) {
  const openByPress = useContext(SubmenuPress);
  const row = useContext(InSubmenu);
  return (
    <MenuPrimitive.SubmenuTrigger
      data-slot="editor-submenu-trigger"
      ref={(element: HTMLDivElement | null) => {
        if (row) row.current = element;
        if (typeof ref === "function") return ref(element);
        if (ref) ref.current = element;
      }}
      onClick={(event) => {
        // A click from the keys or a touch is Base UI's, which opens and closes on them itself.
        const { nativeEvent } = event;
        if (nativeEvent instanceof PointerEvent && nativeEvent.pointerType === "mouse") openByPress?.();
        onClick?.(event);
      }}
      className={cn(menuItem, className)}
      {...props}
    >
      <Row icon={icon} description={description}>
        {children}
      </Row>
      <EditorIcons.chevronRight
        aria-hidden
        className={cn("size-(--editor-icon-size-sm) flex-none text-editor-menu-muted rtl:-scale-x-100", highlightedMuted)}
      />
    </MenuPrimitive.SubmenuTrigger>
  );
}

/** Closes the menu's open submenu and says whether there was one: Escape in a field that keeps focus. */
function useCloseSubmenu() {
  const submenu = useContext(OpenSubmenu);
  return () => {
    if (!submenu?.current) return false;
    submenu.current.close();
    submenu.current = null;
    return true;
  };
}

/**
 * A menu filtered as you type in its field: spread `provider` on Base UI's `MenuPrimitive.FilterProvider`,
 * `root` on `EditorMenu` or `EditorSubmenu` and `popup` on `EditorMenuContent`. The field keeps focus
 * while the arrows move the highlight, so `data-keys` on the popup gives the row the keys' look.
 */
function useMenuFilter() {
  const [query, setQuery] = useState("");
  const [keys, setKeys] = useState(false);
  const [arrowed, setArrowed] = useState(false);
  return {
    query,
    provider: { value: query, onValueChange: setQuery, autoHighlight: true },
    root: {
      onItemHighlighted: (_: HTMLElement | undefined, { reason }: MenuPrimitive.Root.HighlightEventDetails) => {
        setKeys(reason !== "pointer");
        setArrowed(reason === "keyboard");
      },
    },
    popup: { "data-keys": keys || undefined, "data-arrowed": arrowed || undefined },
  };
}

/** Whether an event came from the keys: a key, or the click a key makes on a button, which has no detail. */
const fromKeys = (event: Event) => event instanceof KeyboardEvent || (event.type === "click" && event instanceof MouseEvent && event.detail === 0);

/**
 * Where focus goes as an editor's menu opens and closes: spread `onOpenChange` on `EditorMenu`, and
 * `initialFocus`, `finalFocus` on `EditorMenuContent`. A menu opened by resting on its button leaves
 * focus in the text until the pointer moves in. After a pick, a press of its button, or Escape in a
 * menu the pointer opened, focus goes back to the text; Escape in one the keys opened goes back to its
 * button (WAI-ARIA's menu button), unless `escapeTo` is `"text"`.
 */
function useMenuFocus({ escapeTo = "button" }: { escapeTo?: "button" | "text" | undefined } = {}) {
  const view = useEditorView();
  const last = useRef({ byKeys: false, byHover: false, closed: "" });
  return useMemo(
    () => ({
      onOpenChange(open: boolean, { reason, event }: MenuPrimitive.Root.ChangeEventDetails) {
        if (open) last.current = { byKeys: fromKeys(event), byHover: reason === "trigger-hover", closed: "" };
        else last.current.closed = reason;
      },
      initialFocus: () => !last.current.byHover,
      finalFocus(): HTMLElement | boolean {
        const { byKeys, byHover, closed } = last.current;
        // A menu opened from code (a shortcut in the text) starts afresh.
        last.current = { byKeys: false, byHover: false, closed: "" };
        if (!view || view.isDestroyed) return true;
        const doc = view.dom.ownerDocument;
        if (byHover && !doc.activeElement?.closest("[role=menu]")) return false;
        // Back to the button, or on past it with Tab.
        if ((closed === "escape-key" && byKeys && escapeTo === "button") || closed === "focus-out") return true;
        if (closed === "outside-press" && doc.activeElement !== doc.body) return false;
        return view.dom;
      },
    }),
    [view, escapeTo],
  );
}

export {
  EditorMenu,
  EditorMenuCheckboxItem,
  EditorMenuContent,
  type EditorMenuContentProps,
  EditorMenuGroup,
  EditorMenuItem,
  type EditorMenuItemProps,
  EditorMenuLabel,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorMenuSeparator,
  EditorMenuShortcut,
  EditorMenuTrigger,
  EditorSubmenu,
  EditorSubmenuTrigger,
  useCloseSubmenu,
  useMenuFilter,
  useMenuFocus,
};
