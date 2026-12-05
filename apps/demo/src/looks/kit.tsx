import { PortalContainer } from "@editor-components/react";
import * as React from "react";
import { cn } from "@/lib/utils";

/** A color for light and dark: the scene follows the site's color scheme. */
export const ld = (light: string, dark: string) => `light-dark(${light}, ${dark})`;

export const SCENE_HEIGHT = 640;

/** What a look's message box takes: the gallery shows each surface in the look's own arrangement. */
export interface LookComposerProps {
  placeholder?: string;
  onSend: (text: string) => void;
  /** Menus: `<MentionMenu people={…} />`. */
  children?: React.ReactNode;
}

/**
 * An app window: a region the size of the product's own, which narrows with the page. Its parts
 * lay out by container width (`@min-[…]:`), and nothing in it transforms, so the editor's menus,
 * fixed to the viewport, open where the caret is.
 */
export function SceneFrame({
  label,
  look,
  height = SCENE_HEIGHT,
  className,
  style,
  children,
}: {
  label: string;
  look: string;
  height?: number;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={label}
      data-look={look}
      className={cn(`look-${look} @container relative flex w-full flex-col overflow-hidden rounded-xl border shadow-2xl`, className)}
      style={{ height, ...style }}
    >
      <LookPortal look={look}>{children}</LookPortal>
    </section>
  );
}

/**
 * Gives the editor's floating parts inside a portal target with the look's class on it, at the end
 * of the body, so menus get the look's tokens without being clipped by the frame.
 */
export function LookPortal({ look, children }: { look: string; children: React.ReactNode }) {
  const [container, setContainer] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => {
    const el = document.createElement("div");
    el.className = `look-${look}`;
    el.dataset.look = look;
    el.dataset.lookPortal = "";
    document.body.append(el);
    setContainer(el);
    return () => el.remove();
  }, [look]);
  return <PortalContainer.Provider value={container}>{children}</PortalContainer.Provider>;
}

export function Avatar({ name, size, color, radius = "9999px", fontSize }: { name: string; size: number; color: string; radius?: string; fontSize?: number }) {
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
