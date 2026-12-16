import { PortalContainerProvider } from "@editor-components/react";
import * as React from "react";
import { PaletteStyle } from "@/components/ui/color-palette";
import { cn } from "@/lib/utils";
import { PALETTES } from "./palettes";
import type { StyleId } from "./style";

/** A color for light and dark: the scene follows the site's color scheme. */
export const ld = (light: string, dark: string) => `light-dark(${light}, ${dark})`;

export const SCENE_HEIGHT = 640;

/**
 * Whether a scene fills the frame it is shown in, edge to edge: its window drops its own border,
 * corners and shadow, so the frame's are the only ones. The gallery shows the window; the home page
 * shows it flush.
 */
export const SceneFlush = React.createContext(false);

/**
 * An app window: a region the size of the product's own, which narrows with the page. Its parts
 * lay out by container width (`@min-[…]:`), and nothing in it transforms, so the editor's menus,
 * fixed to the viewport, open where the caret is.
 */
export function SceneFrame({
  label,
  styleId,
  height = SCENE_HEIGHT,
  className,
  style,
  children,
}: {
  label: string;
  styleId: StyleId;
  height?: number | undefined;
  className?: string | undefined;
  style?: React.CSSProperties | undefined;
  children: React.ReactNode;
}) {
  const flush = React.useContext(SceneFlush);
  return (
    <section
      aria-label={label}
      data-style={styleId}
      className={cn(
        `style-${styleId} @container relative flex w-full flex-col overflow-hidden rounded-xl border shadow-2xl`,
        className,
        flush && "rounded-none border-0 shadow-none",
      )}
      style={{ height, ...style }}
    >
      <StylePortal styleId={styleId}>{children}</StylePortal>
    </section>
  );
}

/**
 * Gives the editor's floating parts inside a portal target with the style's class on it, at the end
 * of the body, so menus get the style's tokens without being clipped by the frame; and the style's
 * palette, for the text and the menus both.
 */
export function StylePortal({ styleId, children }: { styleId: StyleId; children: React.ReactNode }) {
  const [container, setContainer] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => {
    const el = document.createElement("div");
    el.className = `style-${styleId}`;
    el.dataset.style = styleId;
    el.dataset.stylePortal = "";
    document.body.append(el);
    setContainer(el);
    return () => el.remove();
  }, [styleId]);
  const palette = PALETTES[styleId];
  return (
    <PortalContainerProvider container={container}>
      {palette && <PaletteStyle palette={palette} selector={`.style-${styleId}`} />}
      {children}
    </PortalContainerProvider>
  );
}

export function Avatar({
  name,
  size,
  color,
  radius = "9999px",
  fontSize,
}: {
  name: string;
  size: number;
  color: string;
  radius?: string | undefined;
  fontSize?: number | undefined;
}) {
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      aria-hidden
      className="flex shrink-0 select-none items-center justify-center font-semibold text-white"
      style={{ width: size, height: size, borderRadius: radius, fontSize: fontSize ?? Math.round(size * 0.4), background: color }}
    >
      {initials}
    </span>
  );
}

/** "Good morning" before noon, "Good afternoon" before six, then "Good evening". */
export function greeting(hour = new Date().getHours()) {
  return hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}
