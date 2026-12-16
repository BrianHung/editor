"use client";

import { Menu } from "@base-ui/react/menu";
import { useMergedRef, usePortalContainer } from "@editor-components/react";
import { type ComponentProps, forwardRef, useRef } from "react";
import { useMenuScope } from "@/components/ui/scoped-tokens";
import { cn } from "@/lib/utils";
import { menuMotion, menuSurface, useScrollFade } from "./editor-menu-surface";
import { OpenSubmenu } from "./editor-submenu";

/**
 * A menu drawn by the --editor-menu-* tokens, on Base UI's `Menu`: the `+` menu of a message box, a
 * toolbar's "Turn into". Base UI handles the keys (arrows, Home, End, type-ahead, Escape), focus,
 * submenus, and dismissal; the menu portals into the editor's portal container, so a style's tokens
 * reach it. Its rows are in editor-menu-items, submenus in editor-submenu, the look in
 * editor-menu-surface and where focus goes in editor-menu-focus; this file exports them all.
 */

export { useMenuFilter, useMenuFocus } from "./editor-menu-focus";
export {
  EditorMenuCheckboxItem,
  EditorMenuItem,
  type EditorMenuItemProps,
  EditorMenuLabel,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorMenuSeparator,
} from "./editor-menu-items";
export { menuEnter, menuItem, menuMotion, menuSurface, scrollFade, tokenPx, useScrollFade } from "./editor-menu-surface";
export { EditorSubmenu, EditorSubmenuTrigger, useCloseSubmenu } from "./editor-submenu";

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
