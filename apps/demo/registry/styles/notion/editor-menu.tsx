// notion's copy of registry/editor-menu.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
"use client";

import { DirectionProvider } from "@base-ui/react/direction-provider";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import type { Command } from "@editor-components/core";
import { useEditorView } from "@editor-components/react";
import { useTextDirection } from "@editor-components/react/utils";
import { type ComponentProps, createContext, type ReactNode, useContext, useMemo, useRef, useState } from "react";
import { DropdownMenu, DropdownMenuGroup, DropdownMenuRadioGroup, DropdownMenuSub, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EditorIcons } from "@/lib/editor-icons";
import { type EditorPlacementProps, EditorPositioner } from "@/components/ui/editor-popover";
import { ariaKeyShortcuts, useShortcut } from "@/registry/styles/notion/editor-tooltip";
import { cn } from "@/lib/utils";
import { useMergedDOMRefs } from "@handlewithcare/react-prosemirror";

/*
 * The editor's menus: your shadcn `dropdown-menu` for the root, trigger, groups and submenus, with a
 * popup and rows the editor draws itself. The popup is Base UI's positioner and popup, as
 * `EditorPopoverContent` is, since shadcn/ui's `DropdownMenuContent` passes on only side and align:
 * it portals into the editor's container and can open against an anchor that isn't its trigger. The
 * rows are 28px tall, highlighted in `--accent`, and show a command's keys.
 */

/** A menu's surface, for any popup that should look like one. */
export const menuSurface =
  "font-sans bg-popover py-1 px-1 font-normal text-popover-foreground text-[length:inherit] ring-0 outline-none rounded-[10px] border-0 border-transparent shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)] [scrollbar-width:auto] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-foreground/20 cn-editor-menu-surface";

/**
 * How a menu opens from a click: a fade, which a style times by `cn-editor-menu-enter`. Opened by the keys
 * (`data-instant`, Base UI's) or with reduced motion it is there at once. It closes at once, as
 * nothing changes as it ends. `cn-editor-menu-enter` is the hook a style times its fade on.
 */
export const menuEnter =
  "transition-[opacity,scale] origin-(--transform-origin) data-starting-style:opacity-0 motion-reduce:transition-none duration-200 ease-[ease] data-starting-style:scale-96 data-[menu=block]:origin-center data-instant:transition-[opacity] data-instant:data-starting-style:scale-100 cn-editor-menu-enter";

/**
 * A row, shared with the suggestion menus so `/`, `@` and `+` line up: the one row style every
 * menu, list and picker composes. The pointer and the keys highlight it in `--accent`, as does its
 * open submenu. A style can mark a row the keys moved to apart: it is `:focus-visible` in a menu,
 * and under `[data-keys]` in a filtered menu or a list.
 */
export const menuItem =
  "group/item flex cursor-default select-none items-center gap-2 px-2 py-1 text-sm outline-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground data-popup-open:bg-accent relative min-h-8 rounded-[6px] leading-[1.2] data-highlighted:focus-visible:[box-shadow:var(--background)_0_0_0_2px,var(--primary)_0_0_0_4px,var(--background)_0_0_0_6px] [:where([data-arrowed])_&]:data-highlighted:data-focus-visible:[box-shadow:var(--background)_0_0_0_2px,var(--primary)_0_0_0_4px,var(--background)_0_0_0_6px] [:where([data-arrowed])_&]:data-highlighted:[box-shadow:var(--background)_0_0_0_2px,var(--primary)_0_0_0_4px,var(--background)_0_0_0_6px] [&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:py-px [.cn-notion-turn-into_&]:rounded-[6px] cn-editor-menu-item";

/** A row's muted part (shortcut, chevron), muted while the keys highlight it too. */
const highlightedMuted =
  "group-focus-visible/item:text-foreground/68 dark:group-focus-visible/item:text-foreground/59 group-data-focus-visible/item:text-foreground/68 dark:group-data-focus-visible/item:text-foreground/59 in-data-keys:group-data-highlighted/item:text-foreground/68 dark:in-data-keys:group-data-highlighted/item:text-foreground/59 cn-editor-menu-highlighted-muted";

/** The menu's open submenu, which the pointer may have opened while focus stayed in the menu's field. */
const OpenSubmenu = createContext<{ current: MenuPrimitive.Root.Actions | null } | null>(null);

/** Opens the submenu around it, while it is closed. */
const SubmenuPress = createContext<(() => void) | null>(null);

/**
 * A submenu's popup, which opens beside its row at once, its first row level with it: the row, or
 * null outside a submenu.
 */
const InSubmenu = createContext<{ current: HTMLDivElement | null } | null>(null);

/**
 * A submenu's `finalFocus`: back to its row while the menu around it stays open (← or Escape), and
 * nowhere when the whole menu closed (a pick, a press outside), whose own `finalFocus`
 * (`useMenuFocus`) says where focus goes. Base UI's default sends it to the row, which is closing
 * too, and so on to the menu's button: a pick that changed nothing, so drew nothing first, left
 * focus on the button.
 */
const submenuFinalFocus = (row: { current: HTMLDivElement | null }) => () => row.current?.closest("[role=menu]")?.hasAttribute("data-open") === true;

/** Where an `EditorMenu`'s focus goes as it opens and closes, for its `EditorMenuContent`. */
const MenuFocus = createContext<ReturnType<typeof useMenuFocus> | null>(null);

/** The enclosing `EditorMenu`'s `finalFocus`, for a popup that picks its own target first. */
function useMenuFinalFocus(): () => HTMLElement | boolean {
  return useContext(MenuFocus)?.finalFocus ?? (() => true);
}

type EditorMenuProps = ComponentProps<typeof DropdownMenu> & {
  /** Where Escape sends focus in a menu the keys opened: its button (the default) or the text. */
  escapeTo?: "button" | "text" | undefined;
};

/**
 * The root: your `DropdownMenu`, not modal by default, so the page stays live and the editor keeps
 * its selection painted while the menu is open. In an editor, focus goes back to the text as it
 * closes (`useMenuFocus`), so no menu has to put it back itself. Its keys follow the editor's text
 * direction, which Base UI reads from its `DirectionProvider` and not from the page: in right-to-left
 * text ← opens a submenu and → closes it, as its chevrons point.
 */
function EditorMenu({ modal = false, escapeTo, onOpenChange, ...props }: EditorMenuProps) {
  const submenu = useRef<MenuPrimitive.Root.Actions | null>(null);
  const focus = useMenuFocus({ escapeTo });
  return (
    <DirectionProvider direction={useTextDirection()}>
      <OpenSubmenu.Provider value={submenu}>
        <MenuFocus.Provider value={focus}>
          <DropdownMenu
            data-slot="editor-menu"
            modal={modal}
            onOpenChange={(open: boolean, details: MenuPrimitive.Root.ChangeEventDetails) => {
              focus.onOpenChange(open, details);
              onOpenChange?.(open, details);
            }}
            {...props}
          />
        </MenuFocus.Provider>
      </OpenSubmenu.Provider>
    </DirectionProvider>
  );
}

/**
 * Your `DropdownMenuTrigger`. One that opens on hover waits for the pointer to move: a browser sends a
 * still pointer a move when what is under it changes, so a toolbar coming up under it would open it.
 */
/**
 * In a toolbar that runs down (a panel), the key that opens a trigger's menu: the arrow across it,
 * toward where the menu opens. Elsewhere none, and ↓ opens it as Base UI's does.
 */
function acrossKey(trigger: HTMLElement): string | null {
  const toolbar = trigger.closest("[role=toolbar]");
  if (toolbar?.getAttribute("aria-orientation") !== "vertical") return null;
  return getComputedStyle(trigger).direction === "rtl" ? "ArrowLeft" : "ArrowRight";
}

function EditorMenuTrigger({ onMouseMove, onKeyDown, ...props }: ComponentProps<typeof DropdownMenuTrigger>) {
  return (
    <DropdownMenuTrigger
      data-slot="editor-menu-trigger"
      onMouseMove={(event) => {
        if (props.openOnHover && !event.movementX && !event.movementY) event.preventBaseUIHandler();
        onMouseMove?.(event);
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        const across = acrossKey(event.currentTarget);
        if (!across) return;
        // In a panel ↑ and ↓ move between its rows, which the toolbar does; the arrow across opens the menu, as Enter does.
        if (event.key === "ArrowDown" || event.key === "ArrowUp") event.preventBaseUIHandler();
        else if (event.key === across) {
          event.preventBaseUIHandler();
          event.preventDefault();
          event.currentTarget.click();
        }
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
    /** The menu's name, as `data-menu`, for a style to size it apart: `data-[menu=color]:w-55`. */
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
  "data-[side=left]:data-[align=start]:-mt-[calc(--spacing(1)+0px)] data-[side=right]:data-[align=start]:-mt-[calc(--spacing(1)+0px)] data-[side=left]:data-[align=end]:-mb-[calc(--spacing(1)+0px)] data-[side=right]:data-[align=end]:-mb-[calc(--spacing(1)+0px)] cn-editor-menu-submenu-align";

/**
 * The popup, in `EditorPositioner`: against its trigger or `anchor`, kept on screen. Focus comes and
 * goes as its `EditorMenu` says, unless `initialFocus` or `finalFocus` says otherwise.
 */
function EditorMenuContent({ side = "bottom", align = "start", collisionAvoidance, container, className, ref, ...props }: EditorMenuContentProps) {
  const submenu = useContext(InSubmenu);
  const menu = useContext(MenuFocus);
  const focus = useMemo(
    () => (submenu ? { finalFocus: submenuFinalFocus(submenu) } : menu ? { initialFocus: menu.initialFocus, finalFocus: menu.finalFocus } : {}),
    [submenu, menu],
  );
  // The editor's direction, so `align="start"` and the menu's text follow it out of the editor.
  const dir = useTextDirection();
  const { anchor, sideOffset, alignOffset, collisionBoundary, collisionPadding, sticky, positionMethod, disableAnchorTracking, ...popup } = props;
  return (
    <EditorPositioner
      parts={MenuPrimitive}
      {...{ anchor, side, sideOffset, align, alignOffset, collisionBoundary, collisionPadding, sticky, positionMethod, disableAnchorTracking, container, dir }}
      // Beside its trigger, it drops below or above where neither side has room (a phone), as a
      // submenu does; Base UI keeps a menu that opens below or above on that axis, scrolled to fit.
      collisionAvoidance={collisionAvoidance ?? (side === "top" || side === "bottom" ? undefined : besideFallback)}
      className="outline-none"
    >
      <MenuPrimitive.Popup
        data-slot="editor-menu-content"
        dir={dir}
        ref={ref}
        data-submenu={submenu ? true : undefined}
        {...focus}
        className={cn(
          menuSurface,
          "editor-menu-scroll-fade max-h-(--available-height) w-auto min-w-44 overflow-y-auto [scrollbar-width:thin] editor-menu-scroll-fade-8",
          // A submenu opens at once, as a menu's own submenus do: one that grows in reads as a ghost over its parent.
          submenu ? submenuAlign : menuEnter,
          className,
        )}
        {...popup}
      />
    </EditorPositioner>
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
      className={cn("pt-1.5 px-2 font-medium pb-2 text-[length:12px] text-foreground/66 [:is([data-menu=block],[data-menu=block]_*)&]:py-1.75 [:is([data-menu=color],[data-menu=color]_*)&]:p-[6px_8px_9.5px] leading-[1.2]", className)}
      {...props}
    />
  );
}

/** A shortcut's keys: each symbol is one, and a key's name, `Del`, is one. */
const splitKeys = (shortcut: string) => (/^\w+$/.test(shortcut) ? [shortcut] : [...shortcut]);

/** A shortcut as `aria-keyshortcuts` names it: `⌘⇧S` is `Meta+Shift+S`. */
const shortcutAria = (shortcut: string | readonly string[]) => ariaKeyShortcuts(typeof shortcut === "string" ? splitKeys(shortcut) : shortcut);

/**
 * Keys at a row's end, `⌘U`, each in its own `<kbd>`, which a style can box
 * (`cn-editor-menu-shortcut`), and in that order in right-to-left text too. Screen readers hear the
 * row's `aria-keyshortcuts` instead.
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
        "ml-auto flex flex-none gap-0 font-normal font-sans text-xs leading-(--text-xs--line-height) tracking-[normal] text-foreground/45.5",
        highlightedMuted,
        className,
      )}
      {...props}
    >
      {(typeof keys === "string" ? splitKeys(keys) : keys).map((key, i) => (
        <kbd
          // biome-ignore lint/suspicious/noArrayIndexKey: a shortcut's keys don't move.
          key={i}
          className="cn-editor-menu-shortcut-kbd flex h-auto w-auto items-center justify-center rounded-none font-[inherit] [border:none]"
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
  /** After the label, muted: "Upload from computer". Hidden unless a style shows it. */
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
          className="flex flex-none items-center justify-center group-data-highlighted/item:text-inherit size-5 text-foreground/95 [:is([data-menu=color],[data-menu=color]_*)&]:size-6.5"
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">
        {children}
        {description && (
          // Its gap is its ::before's padding, which takes the description's display: beside the label
          // it is room, under it an empty line of no height, so a description never starts indented.
          <span className="before:ps-1 before:content-[''] before:[display:inherit] text-foreground/68 dark:text-foreground/59 block cn-editor-menu-row">{description}</span>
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

const check = <EditorIcons.check aria-hidden className="size-4" />;

/**
 * One of a set, checked while it is the current one (`menuitemradio`). Picking one closes the menu,
 * as a choice does; `closeOnClick={false}` keeps it open.
 */
function EditorMenuRadioItem({
  closeOnClick = true,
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
      closeOnClick={closeOnClick}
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
 * at the row's end, filled `--primary` while on.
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
          className="flex h-4.5 w-7.5 flex-none rounded-full p-0.5 transition-[background] duration-200 bg-yellow-950/17 dark:bg-muted-foreground/83 group-data-checked/item:bg-primary"
        >
          <span className="aspect-square h-full rounded-full transition-transform duration-200 ease-out group-data-checked/item:translate-x-3 motion-reduce:transition-none bg-primary-foreground cn-editor-menu-checkbox-item" />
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
  return <MenuPrimitive.Separator data-slot="editor-menu-separator" className={cn("my-1 h-px mx-2 bg-accent dark:bg-orange-50/8.5 [&:where(.style-notion_[data-menu=block],_.style-notion_[data-menu=block]_*)]:mt-0.75 [&:where(.style-notion_[data-menu=block],_.style-notion_[data-menu=block]_*)]:mb-0.75 [&:where(.style-notion_[data-menu=color],_.style-notion_[data-menu=color]_*)]:mb-1.5", className)} {...props} />;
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
  const row = useRef<HTMLDivElement | null>(null);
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
      ref={useMergedDOMRefs(row ?? null, ref ?? null)}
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
      <EditorIcons.chevronRight aria-hidden className={cn("size-3.5 flex-none text-foreground/68 dark:text-foreground/59 cn-editor-menu-submenu-trigger-icon", highlightedMuted)} />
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
 * Where focus goes as an editor's menu or popover opens and closes; `EditorMenu` uses it itself. For a
 * popover, call `onOpenChange` from the root's, and give `finalFocus` to its popup. A menu opened by resting on its button leaves
 * focus in the text until the pointer moves in. After a pick, a press of its button, or Escape in a
 * menu the pointer opened, focus goes back to the text; Escape in one the keys opened goes back to its
 * button (WAI-ARIA's menu button), unless `escapeTo` is `"text"`.
 */
function useMenuFocus({ escapeTo = "button" }: { escapeTo?: "button" | "text" | undefined } = {}) {
  const view = useEditorView();
  const last = useRef({ byKeys: false, byHover: false, closed: "" });
  return useMemo(
    () => ({
      onOpenChange(open: boolean, { reason, event }: { reason: string; event: Event }) {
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
  type EditorMenuProps,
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
  useMenuFinalFocus,
  useMenuFocus,
};
