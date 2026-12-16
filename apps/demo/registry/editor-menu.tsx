"use client";

import { Menu } from "@base-ui/react/menu";
import type { NamedCommand } from "@editor-components/core";
import { useEditorView, useMergedRef, usePortalContainer } from "@editor-components/react";
import { menuScopedTokens } from "@editor-components/react/tokens";
import {
  type ComponentProps,
  type ComponentRef,
  type CSSProperties,
  createContext,
  forwardRef,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { ariaKeyShortcuts, useShortcut } from "@/components/ui/editor-tooltip";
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
 * menu, `data-keys` on a filtered one, `data-focus-visible` in a completion list); they are the same
 * unless a style tells them apart. The keys' row also has --editor-menu-highlight-ring, a box-shadow
 * (unset, none): in a Base UI menu while it is `:focus-visible`, and in a filtered menu or a
 * completion list once an arrow key has moved the highlight (`data-arrowed` on the list, gone while
 * the pointer holds it); in a completion list, --editor-menu-focus-ring (unset, none) whenever the keys
 * highlight the row, arrows or not.
 */
export const menuItem =
  "group/item flex min-h-(--editor-menu-item-height) cursor-default select-none items-center gap-(--editor-menu-item-gap) rounded-editor-menu-item px-(--editor-menu-item-padding-x) py-[var(--editor-menu-item-padding-y,4px)] text-(length:--editor-menu-font-size) leading-(--editor-menu-line-height) outline-none data-disabled:opacity-50 data-highlighted:bg-editor-menu-hover data-highlighted:text-editor-menu-hover-foreground data-highlighted:focus-visible:bg-editor-menu-highlight data-highlighted:focus-visible:text-editor-menu-highlight-foreground data-highlighted:focus-visible:[box-shadow:var(--editor-menu-highlight-ring,none)] data-highlighted:data-focus-visible:bg-editor-menu-highlight data-highlighted:data-focus-visible:text-editor-menu-highlight-foreground data-highlighted:data-focus-visible:[box-shadow:var(--editor-menu-focus-ring,none)] in-data-arrowed:data-highlighted:data-focus-visible:[box-shadow:var(--editor-menu-highlight-ring,var(--editor-menu-focus-ring,none))] in-data-keys:data-highlighted:bg-editor-menu-highlight in-data-keys:data-highlighted:text-editor-menu-highlight-foreground in-data-arrowed:data-highlighted:[box-shadow:var(--editor-menu-highlight-ring,none)] data-popup-open:bg-editor-menu-hover";

/** A muted part of a row (shortcut, chevron), in --editor-menu-highlight-muted while the keys highlight it. */
const highlightedMuted =
  "group-focus-visible/item:text-editor-menu-highlight-muted group-data-focus-visible/item:text-editor-menu-highlight-muted in-data-keys:group-data-highlighted/item:text-editor-menu-highlight-muted";
const mutedPart = `text-editor-menu-muted ${highlightedMuted}`;

/**
 * A length token's value in pixels where `element` sits, or `fallback`: the gap a style puts between
 * a trigger's chip and its menu (`--editor-menu-trigger-gap`), a menu's offset from its button.
 */
export function tokenPx(element: Element | null | undefined, token: string, fallback: number): number {
  if (!element) return fallback;
  const value = Number.parseFloat(getComputedStyle(element).getPropertyValue(token));
  return Number.isNaN(value) ? fallback : value;
}

/** A fade's eased ramp, as fractions of its length and the opacity there. */
const EASED_RAMP = [
  [0.15, 0.05],
  [0.3, 0.15],
  [0.45, 0.3],
  [0.6, 0.5],
  [0.75, 0.7],
  [0.87, 0.85],
] as const;

/**
 * Fades a scrolling menu's top and bottom where there is more to scroll, as the style says:
 * --editor-menu-scroll-fade is the fade's length (none at 0, the default); --editor-menu-scroll-fade-mode
 * `edge` (each fade grows over the first length of scroll from its end) or `progress` (they trade off
 * along the whole scroll); --editor-menu-scroll-fade-curve `linear` or `ease`.
 */
export function scrollFade(el: HTMLElement) {
  const style = getComputedStyle(el);
  const size = Number.parseFloat(style.getPropertyValue("--editor-menu-scroll-fade")) || 0;
  const range = el.scrollHeight - el.clientHeight;
  if (size <= 0 || range < 1) {
    el.style.maskImage = "";
    return;
  }
  const at = Math.min(Math.max(el.scrollTop, 0), range);
  const progress = style.getPropertyValue("--editor-menu-scroll-fade-mode").trim() === "progress";
  const top = progress ? (size * at) / range : Math.min(at, size);
  const bottom = progress ? size * (1 - at / range) : Math.min(range - at, size);
  const ramp = style.getPropertyValue("--editor-menu-scroll-fade-curve").trim() === "ease" ? EASED_RAMP : [];
  const opening = ramp.map(([f, alpha]) => `rgb(0 0 0 / ${alpha}) ${top * f}px`);
  const closing = ramp.map(([f, alpha]) => `rgb(0 0 0 / ${alpha}) calc(100% - ${bottom * f}px)`).reverse();
  const stops = ["transparent", ...opening, `#000 ${top}px`, `#000 calc(100% - ${bottom}px)`, ...closing, "transparent"];
  el.style.maskImage = `linear-gradient(to bottom, ${stops.join(", ")})`;
}

/**
 * A ref for a menu that scrolls, fading its edges by `scrollFade` as it scrolls, resizes and changes.
 * `list` finds the element that scrolls inside it, when that isn't the menu itself.
 */
export function useScrollFade(list?: (menu: HTMLElement) => HTMLElement | null) {
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!menu) return;
    const update = () => {
      const el = list ? list(menu) : menu;
      if (el) scrollFade(el);
    };
    update();
    const resized = new ResizeObserver(update);
    resized.observe(menu);
    const changed = new MutationObserver(update);
    changed.observe(menu, { childList: true, subtree: true });
    // Scrolling doesn't bubble; the menu hears its list's while capturing.
    menu.addEventListener("scroll", update, { capture: true, passive: true });
    return () => {
      resized.disconnect();
      changed.disconnect();
      menu.removeEventListener("scroll", update, { capture: true });
    };
  }, [menu, list]);
  return setMenu;
}

/** The menu's surface, for menus and other popups that should look like one. */
export const menuSurface =
  "font-editor rounded-editor-menu border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background py-(--editor-menu-padding-block) px-(--editor-menu-padding-inline) font-(--editor-menu-font-weight) text-editor-menu-foreground shadow-editor-menu outline-none";

/**
 * How a menu opens, by the --editor-menu-duration, -easing and -scale tokens: a fade from a slight
 * scale by default, at once where a style sets 0ms. A list the text opens (`/`, `@`) goes at once, as
 * its rows go with the query.
 */
export const menuEnter =
  "origin-[var(--editor-menu-origin,var(--transform-origin))] transition-[opacity,scale] duration-(--editor-menu-duration) ease-(--editor-menu-easing) data-starting-style:scale-(--editor-menu-scale) data-starting-style:opacity-0 motion-reduce:transition-none";

/** How a menu opens and closes: `menuEnter`, then the same back over --editor-menu-exit-duration. */
export const menuMotion = `${menuEnter} data-ending-style:scale-(--editor-menu-scale) data-ending-style:opacity-0 data-ending-style:duration-(--editor-menu-exit-duration)`;

/**
 * The menu's root: Base UI's `Menu.Root`, not modal by default, so the page stays live and the
 * editor keeps its selection painted while the menu is open.
 */
export function EditorMenu({ modal = false, ...props }: ComponentProps<typeof Menu.Root>) {
  const submenu = useRef<Menu.Root.Actions | null>(null);
  return (
    <OpenSubmenu.Provider value={submenu}>
      <Menu.Root modal={modal} {...props} />
    </OpenSubmenu.Provider>
  );
}

/** A menu's open submenu, which the pointer may have opened while focus stayed in the menu's field. */
const OpenSubmenu = createContext<{ current: Menu.Root.Actions | null } | null>(null);

/**
 * Closes the menu's open submenu, and says whether there was one: for Escape in a field that keeps
 * focus, which Base UI would leave to the submenu it is not in.
 */
export function useCloseSubmenu() {
  const submenu = useContext(OpenSubmenu);
  return () => {
    if (!submenu?.current) return false;
    submenu.current.close();
    submenu.current = null;
    return true;
  };
}

/**
 * A menu filtered as you type in its search field: Base UI's `Menu.FilterProvider` around the root,
 * `Menu.Input` in the popup and the rows in `Menu.List`. Spread `provider` on the provider, `root` on
 * `EditorMenu` or `EditorSubmenu` and `popup` on `EditorMenuContent`; `query` is what was typed. The
 * field keeps focus while the arrows move the highlight, so no row has focus to take the keys' look:
 * the popup's `data-keys` gives it to the highlighted row while the keys, not the pointer, moved it.
 */
export function useMenuFilter() {
  const [query, setQuery] = useState("");
  const [keys, setKeys] = useState(false);
  const [arrowed, setArrowed] = useState(false);
  return {
    query,
    provider: { value: query, onValueChange: setQuery, autoHighlight: true },
    root: {
      onItemHighlighted: (_: HTMLElement | undefined, { reason }: Menu.Root.HighlightEventDetails) => {
        setKeys(reason !== "pointer");
        setArrowed(reason === "keyboard");
      },
    },
    popup: { "data-keys": keys || undefined, "data-arrowed": arrowed || undefined },
  };
}

/**
 * Base UI's trigger. One that opens on hover waits for the pointer to move over it: browsers send a
 * still pointer a move when what is under it changes, so a toolbar coming up under it would open it.
 */
export const EditorMenuTrigger = forwardRef<HTMLButtonElement, ComponentProps<typeof Menu.Trigger>>(function EditorMenuTrigger({ onMouseMove, ...props }, ref) {
  return (
    <Menu.Trigger
      ref={ref}
      {...props}
      onMouseMove={(event) => {
        if (props.openOnHover && !event.movementX && !event.movementY) event.preventBaseUIHandler();
        onMouseMove?.(event);
      }}
    />
  );
});
export const EditorMenuGroup = Menu.Group;

/** Whether an event came from the keys: a key, or the click a key makes on a button, which has no detail. */
const fromKeys = (event: Event) => event instanceof KeyboardEvent || (event.type === "click" && event instanceof MouseEvent && event.detail === 0);

/**
 * Where focus goes as an editor's menu opens and closes: spread `onOpenChange` on `EditorMenu` and
 * pass `initialFocus` and `finalFocus` to `EditorMenuContent`. A menu the pointer opened by resting
 * on its button leaves focus where it is, in the text or a field, until the pointer moves into it.
 * After a pick, a press of its button, or Escape in a menu the pointer opened, focus goes back to
 * the text, where ProseMirror puts the selection back. Escape in a menu the keys opened goes back to
 * its button, as in WAI-ARIA's menu button pattern, unless `escapeTo` is `"text"`. A press outside
 * that focused something else leaves focus there.
 */
export function useMenuFocus({ escapeTo = "button" }: { escapeTo?: "button" | "text" | undefined } = {}) {
  const view = useEditorView();
  const last = useRef({ byKeys: false, byHover: false, closed: "" });
  return useMemo(
    () => ({
      onOpenChange(open: boolean, { reason, event }: Menu.Root.ChangeEventDetails) {
        if (open) last.current = { byKeys: fromKeys(event), byHover: reason === "trigger-hover", closed: "" };
        else last.current.closed = reason;
      },
      initialFocus: () => !last.current.byHover,
      finalFocus(): HTMLElement | boolean {
        const { byKeys, byHover, closed } = last.current;
        // A menu opened from code (a shortcut in the text) starts afresh.
        last.current = { byKeys: false, byHover: false, closed: "" };
        if (!view || view.isDestroyed) return true;
        const active = view.dom.ownerDocument.activeElement;
        if (byHover && !active?.closest("[role=menu]")) return false;
        // Back to the button, or on past it with Tab.
        if ((closed === "escape-key" && byKeys && escapeTo === "button") || closed === "focus-out") return true;
        const doc = view.dom.ownerDocument;
        if (closed === "outside-press" && doc.activeElement !== doc.body) return false;
        return view.dom;
      },
    }),
    [view, escapeTo],
  );
}

export interface EditorMenuContentProps extends Omit<ComponentProps<typeof Menu.Popup>, "className"> {
  className?: string | undefined;
  /** Which side of the trigger it opens on. Default `"bottom"`. */
  side?: ComponentProps<typeof Menu.Positioner>["side"] | undefined;
  /** How it lines up with the trigger. Default `"start"`. */
  align?: ComponentProps<typeof Menu.Positioner>["align"] | undefined;
  /** Its distance from the trigger, in pixels. Default `4`. */
  sideOffset?: number | undefined;
  /** What it opens against, when not its trigger: the whole message box, say. */
  anchor?: ComponentProps<typeof Menu.Positioner>["anchor"] | undefined;
  /** How it stays on screen, as Base UI's positioner takes it. Default: flips its side and alignment. */
  collisionAvoidance?: ComponentProps<typeof Menu.Positioner>["collisionAvoidance"] | undefined;
  /**
   * Whether it takes focus as it opens (the default). `Menu.Popup` reads this though Base UI 1.9's
   * types leave it out; the e2e test "a toolbar coming up under a resting pointer…" pins it, so check
   * that test when upgrading Base UI.
   */
  initialFocus?: boolean | (() => boolean) | undefined;
  /** The menu's name, which scopes its tokens: --editor-<name>-menu-*. */
  "data-menu"?: string | undefined;
}

/** The popup, positioned by its trigger (or `anchor`) and kept on screen. */
export const EditorMenuContent = forwardRef<HTMLDivElement, EditorMenuContentProps>(function EditorMenuContent(
  { className, side = "bottom", align = "start", sideOffset = 4, anchor, collisionAvoidance, style, "data-menu": menu, ...props },
  ref,
) {
  const container = usePortalContainer();
  const scope = useMenuScope(menu, "action");
  const fade = useScrollFade();
  const popupRef = useMergedRef(fade, ref);
  return (
    <Menu.Portal container={container}>
      <Menu.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        anchor={anchor}
        collisionAvoidance={collisionAvoidance}
        collisionPadding={8}
        className="z-50"
        style={scope.outer}
      >
        <Menu.Popup
          {...props}
          data-menu={menu}
          ref={popupRef}
          style={typeof style === "function" ? (state) => ({ ...scope.inner, ...style(state) }) : { ...scope.inner, ...style }}
          className={cn(menuSurface, "max-h-(--available-height) min-w-44 overflow-y-auto [scrollbar-width:thin]", menuMotion, className)}
        />
      </Menu.Positioner>
    </Menu.Portal>
  );
});

export interface EditorMenuItemProps extends Omit<ComponentProps<typeof Menu.Item>, "className"> {
  className?: string | undefined;
  /** Before the label. */
  icon?: ReactNode | undefined;
  /** After the label, in the muted color: "Upload from computer". Shown as the style says (--editor-menu-description-display). */
  description?: ReactNode | undefined;
  /** At the end: a key, `⌘U` or `["⌘", "U"]`, for an action no named command runs. */
  shortcut?: string | readonly string[] | undefined;
  /** The command the item runs, whose keys, read from the editor's keymap, show at its end in place of `shortcut`. Inside an editor. */
  command?: NamedCommand | undefined;
}

/** One action. */
export const EditorMenuItem = forwardRef<ComponentRef<typeof Menu.Item>, EditorMenuItemProps>(function EditorMenuItem({ command, ...props }, ref) {
  return command ? <BoundItem ref={ref} command={command} {...props} /> : <Item ref={ref} {...props} />;
});

type ItemProps = Omit<EditorMenuItemProps, "command"> & { aria?: string | undefined };

const Item = forwardRef<ComponentRef<typeof Menu.Item>, ItemProps>(function Item({ className, icon, description, shortcut, aria, children, ...props }, ref) {
  return (
    <Menu.Item ref={ref} aria-keyshortcuts={aria ?? (shortcut && itemKeys(shortcut))} {...props} className={cn(menuItem, className)}>
      <ItemContent icon={icon} description={description} shortcut={shortcut}>
        {children}
      </ItemContent>
    </Menu.Item>
  );
});

/** An item whose shortcut is its command's keys in the editor. */
const BoundItem = forwardRef<ComponentRef<typeof Menu.Item>, ItemProps & { command: NamedCommand }>(function BoundItem({ command, shortcut, ...props }, ref) {
  const bound = useShortcut(command);
  return <Item ref={ref} shortcut={bound?.keys ?? shortcut} aria={bound?.aria} {...props} />;
});

function ItemContent({ icon, description, shortcut, children }: Pick<ItemProps, "icon" | "description" | "shortcut" | "children">) {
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
        {children}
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

/** A shortcut's keys: each symbol is one, and a key's name, `Del`, is one. */
const splitKeys = (shortcut: string) => (/^\w+$/.test(shortcut) ? [shortcut] : [...shortcut]);

/**
 * Lets a part set tokens for itself: inside it, --editor-<scope>-<token> stands in for --editor-<token>,
 * the first scope first, then the value around the part. A property can't fall back to itself, so the
 * part's parent keeps the value around it as --editor-outer-<token>: spread `outer` on the parent and
 * `inner` on the part. `around` gives a token the part takes when nothing around it sets one.
 */
export function scopedTokens(scopes: readonly (string | undefined)[], tokens: readonly string[], around: Record<string, string> = {}) {
  const outer: CSSProperties & Record<`--${string}`, string> = {};
  const inner: CSSProperties & Record<`--${string}`, string> = {};
  for (const token of tokens) {
    outer[`--editor-outer-${token}`] = `var(--editor-${token})`;
    const value = around[token] ? `var(--editor-outer-${token}, ${around[token]})` : `var(--editor-outer-${token})`;
    inner[`--editor-${token}`] = scopes.reduceRight<string>((rest, scope) => (scope ? `var(--editor-${scope}-${token}, ${rest})` : rest), value);
  }
  return { outer, inner };
}

/** A menu's own tokens, for its name and kind: `scopedTokens` over the manifest's `menuScopedTokens`, kept while they stay the same. */
export function useMenuScope(...scopes: (string | undefined)[]) {
  const key = scopes.join(" ");
  // biome-ignore lint/correctness/useExhaustiveDependencies: the scopes are the key.
  return useMemo(() => scopedTokens(scopes, menuScopedTokens), [key]);
}

/** An item's shortcut as `aria-keyshortcuts` names it: `⌘⇧S` is `Meta+Shift+S`, `Del` is `Delete`. */
const itemKeys = (shortcut: string | readonly string[]) => ariaKeyShortcuts(typeof shortcut === "string" ? splitKeys(shortcut) : shortcut);

/**
 * A key at an item's end, `⌘U`; each key in its own `<kbd>`, boxed --editor-menu-key-size square
 * with --editor-menu-key-border and -radius where a style sets them (unset, none). Hidden from screen readers, which hear the item's `aria-keyshortcuts`.
 */
function Shortcut({ keys }: { keys: string | readonly string[] }) {
  return (
    <kbd
      aria-hidden
      data-slot="shortcut"
      className={`ml-auto flex flex-none gap-(--editor-menu-shortcut-gap) font-(--editor-menu-shortcut-weight) font-sans text-(length:--editor-menu-shortcut-size) tracking-(--editor-menu-shortcut-tracking) text-[var(--editor-menu-shortcut-color,var(--editor-menu-muted))] ${highlightedMuted}`}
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

/** A line between groups of items. */
export const EditorMenuSeparator = forwardRef<ComponentRef<typeof Menu.Separator>, ComponentProps<typeof Menu.Separator>>(function EditorMenuSeparator(
  { className, ...props },
  ref,
) {
  return (
    <Menu.Separator
      ref={ref}
      {...props}
      className={cn(
        "mx-[var(--editor-menu-separator-inset,calc(var(--editor-menu-padding-inline)*-1))] mt-(--editor-menu-separator-margin) mb-[var(--editor-menu-separator-margin-after,var(--editor-menu-separator-margin))] h-[var(--editor-menu-separator-height,var(--editor-menu-border-width))] bg-editor-menu-separator",
        className,
      )}
    />
  );
});

/** A group's heading. */
export const EditorMenuLabel = forwardRef<ComponentRef<typeof Menu.GroupLabel>, ComponentProps<typeof Menu.GroupLabel>>(function EditorMenuLabel(
  { className, ...props },
  ref,
) {
  return (
    <Menu.GroupLabel
      ref={ref}
      {...props}
      className={cn(
        "p-[var(--editor-menu-label-padding,6px_var(--editor-menu-item-padding-x)_4px)] font-(--editor-menu-group-label-weight) text-(length:--editor-menu-group-label-size) text-[var(--editor-menu-group-label-color,var(--editor-menu-muted))] leading-[var(--editor-menu-group-label-line-height,1.2)]",
        className,
      )}
    />
  );
});

/** An item that opens a submenu to its side: put `EditorMenuContent` after it, in an `EditorSubmenu`. */
export const EditorSubmenuTrigger = forwardRef<
  ComponentRef<typeof Menu.SubmenuTrigger>,
  Omit<EditorMenuItemProps, "shortcut"> & ComponentProps<typeof Menu.SubmenuTrigger>
>(function EditorSubmenuTrigger({ className, icon, description, children, onClick, ...props }, ref) {
  const openByPress = useContext(SubmenuPress);
  return (
    <Menu.SubmenuTrigger
      ref={ref}
      {...props}
      onClick={(event) => {
        // A click from the keys or a touch is Base UI's, which opens and closes on them itself.
        const { nativeEvent } = event;
        if (nativeEvent instanceof PointerEvent && nativeEvent.pointerType === "mouse") openByPress?.();
        onClick?.(event);
      }}
      className={cn(menuItem, className)}
    >
      <ItemContent icon={icon} description={description}>
        {children}
      </ItemContent>
      <EditorIcons.chevronRight aria-hidden className={`size-3.5 flex-none ${mutedPart}`} />
    </Menu.SubmenuTrigger>
  );
});

/** Opens the submenu around it, while it is closed. */
const SubmenuPress = createContext<(() => void) | null>(null);

/**
 * A submenu's root: Base UI's `Menu.SubmenuRoot`, which its menu's `useCloseSubmenu` closes. A click
 * on its row opens it, as resting on the row does: Base UI leaves a mouse press to the hover it
 * expects first, which a pointer already still on the row, or a quick one, never gives.
 */
export function EditorSubmenu({ onOpenChange, children, ...props }: ComponentProps<typeof Menu.SubmenuRoot>) {
  const parent = useContext(OpenSubmenu);
  const actions = useRef<Menu.Root.Actions | null>(null);
  const own = useRef<Menu.Root.Actions | null>(null);
  const [open, setOpen] = useState(props.defaultOpen ?? false);
  const track = (next: boolean) => {
    if (parent && next) parent.current = actions.current;
    else if (parent?.current === actions.current) parent.current = null;
    setOpen(next);
  };
  return (
    <Menu.SubmenuRoot
      open={open}
      {...props}
      actionsRef={actions}
      onOpenChange={(next, details) => {
        track(next);
        onOpenChange?.(next, details);
      }}
    >
      <SubmenuPress.Provider value={open ? null : () => track(true)}>
        <OpenSubmenu.Provider value={own}>{children}</OpenSubmenu.Provider>
      </SubmenuPress.Provider>
    </Menu.SubmenuRoot>
  );
}

export const EditorMenuRadioGroup = Menu.RadioGroup;

/** One of a set, checked while it is the current one (`menuitemradio`, `aria-checked`). */
export const EditorMenuRadioItem = forwardRef<ComponentRef<typeof Menu.RadioItem>, EditorMenuItemProps & ComponentProps<typeof Menu.RadioItem>>(
  function EditorMenuRadioItem({ className, icon, description, shortcut, children, ...props }, ref) {
    return (
      <Menu.RadioItem ref={ref} aria-keyshortcuts={shortcut && itemKeys(shortcut)} {...props} className={cn(menuItem, className)}>
        <ItemContent icon={icon} description={description}>
          {children}
        </ItemContent>
        <Menu.RadioItemIndicator keepMounted={false} data-slot="editor-menu-check" className="flex-none">
          <EditorIcons.check aria-hidden className="size-4" />
        </Menu.RadioItemIndicator>
        {shortcut && <Shortcut keys={shortcut} />}
      </Menu.RadioItem>
    );
  },
);

/**
 * An item that turns something on and off (`menuitemcheckbox`, `aria-checked`): a check while on, or
 * with `indicator="switch"` a switch at its end (the --editor-switch-* tokens).
 */
export const EditorMenuCheckboxItem = forwardRef<
  ComponentRef<typeof Menu.CheckboxItem>,
  Omit<EditorMenuItemProps, "shortcut"> & ComponentProps<typeof Menu.CheckboxItem> & { indicator?: "check" | "switch" | undefined }
>(function EditorMenuCheckboxItem({ className, icon, description, indicator = "check", children, ...props }, ref) {
  return (
    <Menu.CheckboxItem ref={ref} {...props} className={cn(menuItem, className)}>
      <ItemContent icon={icon} description={description}>
        {children}
      </ItemContent>
      {indicator === "switch" ? (
        <span
          aria-hidden
          data-slot="editor-menu-switch"
          className="flex h-(--editor-switch-height) w-(--editor-switch-width) flex-none rounded-full bg-[var(--editor-switch-background,var(--editor-border))] p-(--editor-switch-padding) transition-[background] duration-200 group-data-checked/item:bg-[var(--editor-switch-checked-background,var(--editor-accent))]"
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
});
