"use client";

import { useIsomorphicLayoutEffect, useTextDirection, type VirtualAnchor } from "@editor-components/react";
import { type CSSProperties, createContext, type ReactNode, useContext, useMemo, useRef, useState } from "react";

/** Where a menu opens: `AutocompleteMenu.Content`'s props, and what `MenuPlacement` sets for every one inside it. */
export interface MenuPlacementProps {
  /**
   * Which side of the line it opens on: below (`bottom`, the default) or above (`top`). A message box
   * at the bottom of its window opens its menus above. Either flips when there's no room.
   */
  side?: "top" | "bottom" | undefined;
  /** What it opens against, instead of the query's chip: the whole message box, or an element or anchor of the app's. */
  anchor?: Element | VirtualAnchor | null | undefined;
  /** The gap between the menu and what it opens against (negative overlaps it); --editor-menu-trigger-gap by default. */
  sideOffset?: number | undefined;
  /** How far it moves along the line from its start (negative, back); --editor-menu-trigger-shift by default. */
  alignOffset?: number | undefined;
  /** With `anchor`, only the side comes from it: along the line the menu stays at the chip. */
  followChip?: boolean | undefined;
  /**
   * A box it opens clear of: still at the query's chip along the line, but past the box's top or
   * bottom edge rather than over it. A menu above a message box's text sits above the whole box.
   */
  clearance?: Element | null | undefined;
  /** The region it stays inside, flipping and shrinking to fit it: a panel, a card. The viewport when unset. */
  collisionBoundary?: Element | null | undefined;
}

const Placement = createContext<MenuPlacementProps>({});

/**
 * Where every `AutocompleteMenu.Content` inside opens, unless it says otherwise, over an outer
 * `MenuPlacement`'s, prop by prop (a prop given as `undefined` clears the outer one's). `MessageComposer`
 * opens its menus above the box with it; a card keeps them inside itself with `collisionBoundary`.
 */
export function MenuPlacement({
  children,
  ...placement
}: MenuPlacementProps & {
  /** The menus it places, and anything around them. */
  children?: ReactNode | undefined;
}) {
  const outer = useContext(Placement);
  const { side, anchor, sideOffset, alignOffset, followChip, clearance, collisionBoundary } = { ...outer, ...placement };
  const value = useMemo(
    () => ({ side, anchor, sideOffset, alignOffset, followChip, clearance, collisionBoundary }),
    [side, anchor, sideOffset, alignOffset, followChip, clearance, collisionBoundary],
  );
  return <Placement.Provider value={value}>{children}</Placement.Provider>;
}

/** The chip's left and width, with `box`'s top and height: a menu on it opens at the chip, clear of the box. */
function clearOf(chip: VirtualAnchor, box: Element | VirtualAnchor): VirtualAnchor {
  return {
    contextElement: chip.contextElement ?? (box instanceof Element ? box : box.contextElement),
    getBoundingClientRect() {
      const c = chip.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      return new DOMRect(c.x, b.y, c.width, b.height);
    },
  };
}

/**
 * The gap to what a menu opens against, and its shift along the line: the popup's margins, so a
 * style sets them in CSS (--editor-menu-trigger-gap, --editor-menu-trigger-shift) and a prop over it.
 */
export const menuGap = "data-[side=bottom]:mt-(--editor-menu-trigger-gap) data-[side=top]:mb-(--editor-menu-trigger-gap) ms-(--editor-menu-trigger-shift)";

/**
 * Where a menu at the query's `chip` opens, by its own `props` over the nearest `MenuPlacement`'s:
 * props for `EditorPopoverContent`, with the editor's `dir`, a `ref` for it, and the `style` that
 * sets a `sideOffset` or `alignOffset` given as a prop over the style's (`menuGap`). A `submenu` shows in the list's place: on the side the
 * list took, flipped or not, rather than flipping back to the preferred side because it is shorter.
 */
export function useMenuPlacement(props: MenuPlacementProps, { chip, submenu }: { chip: VirtualAnchor | null; submenu: boolean }) {
  const placed = useContext(Placement);
  const element = props.anchor ?? placed.anchor ?? null;
  // An anchor of its own opens the menu against it; the placement's may follow the chip along the line.
  const followChip = props.anchor ? props.followChip : (props.followChip ?? placed.followChip);
  const clearance = props.clearance ?? placed.clearance ?? null;
  const sideOffset = props.sideOffset ?? placed.sideOffset;
  const alignOffset = props.alignOffset ?? placed.alignOffset;
  // The text's direction, so the menu starts where the line does: at the chip's right edge in right-to-left text.
  const dir = useTextDirection();
  const anchor = useMemo(() => {
    if (element) return followChip && chip ? clearOf(chip, element) : element;
    return clearance && chip ? clearOf(chip, clearance) : chip;
  }, [element, followChip, clearance, chip]);

  const ref = useRef<HTMLDivElement>(null);
  const [kept, setKept] = useState<"top" | "bottom" | null>(null);
  // As the submenu commits, before the popup is placed again: where the list was placed.
  useIsomorphicLayoutEffect(() => {
    const placed = ref.current?.getAttribute("data-side");
    setKept(submenu && (placed === "top" || placed === "bottom") ? placed : null);
  }, [submenu]);

  const style: CSSProperties & { "--editor-menu-trigger-gap"?: string; "--editor-menu-trigger-shift"?: string } = {};
  if (sideOffset !== undefined) style["--editor-menu-trigger-gap"] = `${sideOffset}px`;
  if (alignOffset !== undefined) style["--editor-menu-trigger-shift"] = `${alignOffset}px`;

  return {
    ref,
    dir,
    anchor,
    side: (submenu && kept) || (props.side ?? placed.side ?? "bottom"),
    align: "start",
    sideOffset: 0,
    alignOffset: 0,
    style,
    collisionPadding: 8,
    collisionBoundary: props.collisionBoundary ?? placed.collisionBoundary ?? "clipping-ancestors",
    collisionAvoidance: { side: submenu && kept ? "none" : "flip", align: "shift", fallbackAxisSide: "none" },
  } as const;
}
