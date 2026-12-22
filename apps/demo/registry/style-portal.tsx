import type { Palette } from "@editor-components/extensions/color";
import { PortalContainerProvider } from "@editor-components/react";
import { type ReactNode, useEffect, useState } from "react";
import { PaletteStyle } from "@/components/ui/color-palette";

/** A color for each color scheme, as `color-scheme` picks: `light-dark(light, dark)`. */
export const lightDark = (light: string, dark: string) => `light-dark(${light}, ${dark})`;

export interface StylePortalProps {
  /**
   * The id of a look your app has, as its stylesheet scopes it: `.style-<look>` and
   * `[data-style=<look>]`. A registry block passes the id its own stylesheet uses.
   */
  look: string;
  /** Its colors for text and backgrounds, for the text and the color menus both. */
  palette?: Palette | undefined;
  children: ReactNode;
}

/**
 * The editor's floating parts inside a portal target at the end of the body that has the look's
 * class, so its menus get the look's tokens without the box around the editor clipping them. Put
 * the same class on an ancestor of the editor for the text.
 */
export function StylePortal({ look, palette, children }: StylePortalProps) {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const el = document.createElement("div");
    el.className = `style-${look}`;
    el.dataset.style = look;
    document.body.append(el);
    setContainer(el);
    return () => el.remove();
  }, [look]);
  return (
    <PortalContainerProvider container={container}>
      {palette && <PaletteStyle palette={palette} selector={`.style-${look}`} />}
      {children}
    </PortalContainerProvider>
  );
}
