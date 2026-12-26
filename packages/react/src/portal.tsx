import { createContext, type ReactNode, useContext } from "react";

const PortalContainer = createContext<HTMLElement | null>(null);

/** Props for `PortalContainerProvider`. */
export interface PortalContainerProviderProps {
  /** The element the floating parts inside portal to; null means `document.body`. */
  container: HTMLElement | null;
  children?: ReactNode | undefined;
}

/**
 * Where the editor's floating parts (menus, toolbars, popovers) inside portal to. Without one, they
 * go to `document.body`. Use it when the style's tokens are on an element the portal would leave: a
 * page with several styles, or a theme scoped to one subtree. Give it an element with the same
 * tokens, outside anything that clips.
 */
export function PortalContainerProvider({ container, children }: PortalContainerProviderProps) {
  return <PortalContainer.Provider value={container}>{children}</PortalContainer.Provider>;
}

/** The element to portal into, for Base UI's `Portal container`; undefined means `document.body`. */
export function usePortalContainer(): HTMLElement | undefined {
  return useContext(PortalContainer) ?? undefined;
}
