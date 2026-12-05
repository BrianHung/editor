import { createContext, useContext } from "react";

/**
 * Where the editor's floating parts (menus, toolbars, popovers) portal to. Unset, they go to
 * `document.body`. Set it when the style's tokens are on an element the portal would leave: a page
 * with several styles, or a theme scoped to one subtree. Give it an element with the same tokens,
 * outside anything that clips.
 */
export const PortalContainer = createContext<HTMLElement | null>(null);

/** The element to portal into, for Base UI's `Portal container`; undefined means `document.body`. */
export function usePortalContainer(): HTMLElement | undefined {
  return useContext(PortalContainer) ?? undefined;
}
