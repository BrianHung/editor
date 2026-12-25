"use client";

import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { useEditorView } from "@editor-components/react";
import { usePortalContainer } from "@editor-components/react/utils";
import { type ComponentType, type ReactNode, useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";

/** Where a popup opens: Base UI's positioner props, which shadcn/ui's Content parts keep to side and align. */
export type EditorPlacementProps = Pick<
  PopoverPrimitive.Positioner.Props,
  | "anchor"
  | "side"
  | "sideOffset"
  | "align"
  | "alignOffset"
  | "collisionAvoidance"
  | "collisionBoundary"
  | "collisionPadding"
  | "sticky"
  | "positionMethod"
  | "disableAnchorTracking"
>;

/** A Base UI popup's portal and positioner: `Menu`, `Popover`, `Tooltip`, `Combobox`, `Select` or `PreviewCard`. */
export interface EditorPopupParts {
  Portal: ComponentType<{ container?: PopoverPrimitive.Portal.Props["container"] | undefined; children?: ReactNode }>;
  Positioner: ComponentType<EditorPlacementProps & { dir?: string | undefined; className?: string | undefined; children?: ReactNode }>;
}

export type EditorPositionerProps = EditorPlacementProps & {
  /** The Base UI component the popup is, for its `Portal` and `Positioner`: `parts={Menu}`. */
  parts: EditorPopupParts;
  /** Where it portals to. The editor's container (`PortalContainerProvider`) by default, so it keeps the editor's tokens. */
  container?: PopoverPrimitive.Portal.Props["container"] | undefined;
  dir?: string | undefined;
  className?: string | undefined;
  /** The popup: the same component's `Popup`. */
  children: ReactNode;
};

/**
 * Where every popup the editor draws sits: Base UI's portal and positioner, portalled into the
 * editor's container and placed against what the editor gives it (the selection, a link, a block)
 * as well as a trigger, 4px off and kept 8px inside the screen. Menus, popovers, tooltips and the
 * toolbar each put their own `Popup` in it, so they are placed and layered alike.
 */
export function EditorPositioner({
  parts: { Portal, Positioner },
  container,
  sideOffset = 4,
  collisionPadding = 8,
  className,
  children,
  ...placement
}: EditorPositionerProps) {
  const editorContainer = usePortalContainer();
  return (
    <Portal container={container ?? editorContainer}>
      <Positioner sideOffset={sideOffset} collisionPadding={collisionPadding} {...placement} className={cn("isolate z-50", className)}>
        {children}
      </Positioner>
    </Portal>
  );
}

/** The element that last took focus in each document: where focus was when a popup holding it went. */
const lastFocused = new WeakMap<Document, { element: Element | null }>();

function focusOf(doc: Document): { element: Element | null } {
  let last = lastFocused.get(doc);
  if (!last) {
    const kept = { element: doc.activeElement };
    doc.addEventListener("focusin", (e) => (kept.element = e.target instanceof Element ? e.target : null), true);
    lastFocused.set(doc, kept);
    last = kept;
  }
  return last;
}

/**
 * A popup's `finalFocus`, the one rule every popup the editor draws follows: as it closes, focus that
 * was in it goes back to the editor's text, so Escape in a field, or a pick, never leaves it on the
 * page's `<body>`. Focus that never left the text, or that moved on to something else (another popup,
 * a press outside on a field), stays where it is. Base UI asks once the popup is gone, so focus that
 * was in it is on the body by then, and the element that had it is out of the page.
 */
export function useFinalFocus(): () => HTMLElement | false {
  const view = useEditorView();
  useEffect(() => {
    if (view) focusOf(view.dom.ownerDocument);
  }, [view]);
  return useCallback(() => {
    if (!view || view.isDestroyed) return false;
    const doc = view.dom.ownerDocument;
    const had = focusOf(doc).element;
    const active = doc.activeElement;
    return (!active || active === doc.body) && had && had !== doc.body && !had.isConnected ? view.dom : false;
  }, [view]);
}

export type EditorPopoverContentProps = PopoverPrimitive.Popup.Props &
  EditorPlacementProps & {
    /** Where it portals to. The editor's container (`PortalContainerProvider`) by default, so it keeps the editor's tokens. */
    container?: PopoverPrimitive.Portal.Props["container"] | undefined;
  };

/**
 * The popup of your shadcn/ui `Popover`, placed against what the editor gives it (the selection, a
 * link, a block, an equation) rather than its trigger. shadcn/ui's `PopoverContent` passes only side
 * and align on to Base UI's positioner, so this is `EditorPositioner` and the popup, as shadcn/ui's
 * own Combobox composes them for its `anchor`. It has no look of its own: each part gives it the
 * surface it draws.
 */
export function EditorPopoverContent({
  anchor,
  side,
  sideOffset,
  align = "center",
  alignOffset,
  collisionAvoidance,
  collisionBoundary,
  collisionPadding,
  sticky,
  positionMethod,
  disableAnchorTracking,
  container,
  className,
  ...props
}: EditorPopoverContentProps) {
  return (
    <EditorPositioner
      parts={PopoverPrimitive}
      {...{
        anchor,
        side,
        sideOffset,
        align,
        alignOffset,
        collisionAvoidance,
        collisionBoundary,
        collisionPadding,
        sticky,
        positionMethod,
        disableAnchorTracking,
        container,
      }}
    >
      <PopoverPrimitive.Popup data-slot="editor-popover-content" className={cn("z-50 origin-(--transform-origin) outline-none", className)} {...props} />
    </EditorPositioner>
  );
}
