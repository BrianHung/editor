"use client";

import { Menu } from "@base-ui/react/menu";
import { type ComponentProps, type ComponentRef, createContext, forwardRef, useContext, useRef, useState } from "react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";
import { type EditorMenuItemProps, ItemContent } from "./editor-menu-items";
import { highlightedMuted, menuItem } from "./editor-menu-surface";

/** A menu's open submenu, which the pointer may have opened while focus stayed in the menu's field. */
export const OpenSubmenu = createContext<{ current: Menu.Root.Actions | null } | null>(null);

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
      <EditorIcons.chevronRight aria-hidden className={`size-3.5 flex-none text-editor-menu-muted ${highlightedMuted}`} />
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
