"use client";

import { Popover } from "@base-ui/react/popover";
import { Toolbar } from "@base-ui/react/toolbar";
import type { MediaAlign } from "@editor-components/media";
import type { UseMediaToolbar } from "@editor-components/media/react";
import { useEditorState, useExtension, usePortalContainer } from "@editor-components/react";
import { bubbleMenuOf, defineBubbleMenu } from "@editor-components/toolbar";
import { useBubbleMenu } from "@editor-components/toolbar/react";
import type { ReactNode } from "react";
import {
  EditorMenu,
  EditorMenuContent,
  EditorMenuGroup,
  EditorMenuItem,
  EditorMenuLabel,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorMenuSeparator,
  EditorMenuTrigger,
} from "@/components/ui/editor-menu";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { cn } from "@/lib/utils";

/*
 * The parts every media block's controls are made of: a toolbar in the block's top corner and its
 * buttons, here, and a picker under an empty block with tabs, a link field and an upload button, in
 * media-picker. Image, video and embed controls compose them.
 */

export { MediaLinkForm, MediaPicker, type MediaPickerTab, MediaPickerTabs, MediaUploadButton, mediaField, mediaPrimary, mediaSurface } from "./media-picker";

export const mediaButton =
  "inline-flex h-6 min-w-6 items-center justify-center gap-1 rounded-[4px] px-1 text-editor-menu-muted outline-none hover:bg-editor-toolbar-hover hover:text-editor-menu-foreground focus-visible:editor-focus-ring aria-pressed:text-editor-accent data-popup-open:bg-editor-toolbar-hover";

const bubbleMenu = defineBubbleMenu();

/**
 * A media block's toolbar, inside its top corner, 4px in: shown while the block is under the
 * pointer, or selected whole with the text focused. Alt+F10 from the text moves focus into it;
 * Escape goes back. A Base UI toolbar in a popover, styled by the --editor-toolbar-* tokens. Adds
 * `defineBubbleMenu` while mounted.
 */
export function MediaToolbar(props: MediaToolbarProps) {
  useExtension(bubbleMenu);
  const ready = useEditorState((state) => bubbleMenuOf(state) !== null);
  return ready ? <MediaToolbarPopup {...props} /> : null;
}

export interface MediaToolbarProps {
  /** The block's toolbar state: `useMediaToolbar()` from `@editor-components/media/react`. */
  toolbar: UseMediaToolbar;
  /** The toolbar's accessible name: "Image". */
  label: string;
  /** Its buttons: `MediaAlignMenu`, `MediaCaptionButton`, `MediaReplaceButton`, `MediaDeleteButton` and your own. */
  children: ReactNode;
  className?: string | undefined;
}

function MediaToolbarPopup({ toolbar, label, children, className }: MediaToolbarProps) {
  const { open, popupProps } = useBubbleMenu({ shouldShow: () => toolbar.selected });
  const container = usePortalContainer();
  return (
    <Popover.Root open={toolbar.open && (toolbar.hovered || open)}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={toolbar.anchor}
          side="top"
          align="end"
          sideOffset={({ positioner }) => -positioner.height - 4}
          alignOffset={4}
          collisionAvoidance={{ side: "none", align: "shift", fallbackAxisSide: "none" }}
          className="z-40"
        >
          <Popover.Popup
            {...popupProps}
            {...toolbar.popupProps}
            initialFocus={false}
            finalFocus={false}
            role="presentation"
            className="font-editor outline-none"
          >
            <Toolbar.Root
              aria-label={label}
              className={cn(
                "flex items-center gap-0.5 rounded-md border border-editor-toolbar-border bg-editor-toolbar-background p-0.5 text-editor-menu-foreground shadow-editor-toolbar",
                className,
              )}
            >
              {children}
            </Toolbar.Root>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** A 24px icon button in a media toolbar, with its tooltip. */
export function MediaToolbarButton({
  label,
  keys,
  pressed,
  onClick,
  children,
}: {
  label: string;
  keys?: string[] | undefined;
  pressed?: boolean | undefined;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <EditorTooltip label={label} keys={keys}>
      <Toolbar.Button aria-label={label} aria-pressed={pressed} className={mediaButton} onClick={onClick}>
        {children}
      </Toolbar.Button>
    </EditorTooltip>
  );
}

/** Where the block sits: an alignment, the column's width, or (on a page) past the text column. */
type Placement = MediaAlign | "column" | NonNullable<UseMediaToolbar["layout"]>;

interface PlacementOption {
  value: Placement;
  label: string;
  icon: ReactNode;
}

const CENTER: PlacementOption = { value: "center", label: "Center", icon: <EditorIcons.alignCenter className="size-3.5" /> };
const ALIGNS: PlacementOption[] = [
  { value: "start", label: "Start", icon: <EditorIcons.alignLeft className="size-3.5" /> },
  CENTER,
  { value: "end", label: "End", icon: <EditorIcons.alignRight className="size-3.5" /> },
  { value: "column", label: "Column width", icon: <EditorIcons.fullWidth className="size-3.5" /> },
];
/** Past the text column, on a page (the block's `layout`): wider than the text, or across the page. */
const BREAKOUTS: PlacementOption[] = [
  { value: "wide", label: "Wide", icon: <EditorIcons.expand className="size-3.5" /> },
  { value: "full", label: "Full width", icon: <EditorIcons.page className="size-3.5" /> },
];

const placementOf = (toolbar: UseMediaToolbar): Placement => toolbar.layout ?? (toolbar.width === "100%" ? "column" : toolbar.align);

function place(toolbar: UseMediaToolbar, value: Placement) {
  if (value === "column") toolbar.setWidth("100%");
  else if (value === "wide" || value === "full") toolbar.setLayout(value);
  else toolbar.setAlign(value);
}

const SIZES: { share: number | null; label: string }[] = [
  { share: 0.25, label: "Small" },
  { share: 0.5, label: "Medium" },
  { share: 0.75, label: "Large" },
  { share: null, label: "Original size" },
];

/**
 * Alignment (Start, Center, End) or the column's width (and with `sizes`, a share of the column), in a
 * menu from the toolbar. With `breakout`, also Wide and Full width, past the text column, for a page
 * whose layout has room for them.
 */
export function MediaAlignMenu({
  toolbar,
  sizes = false,
  breakout = false,
}: {
  toolbar: UseMediaToolbar;
  sizes?: boolean | undefined;
  breakout?: boolean | undefined;
}) {
  const aligns = breakout ? [...ALIGNS, ...BREAKOUTS] : ALIGNS;
  const value = placementOf(toolbar);
  const current = [...ALIGNS, ...BREAKOUTS].find((a) => a.value === value) ?? CENTER;
  const label = sizes ? "Alignment and size" : "Alignment";
  return (
    <EditorMenu>
      <EditorTooltip label={label}>
        <Toolbar.Button render={<EditorMenuTrigger />} aria-label={label} className={mediaButton}>
          {current.icon}
        </Toolbar.Button>
      </EditorTooltip>
      <EditorMenuContent align="end">
        <EditorMenuRadioGroup
          value={value}
          onValueChange={(next) => {
            const option = aligns.find((a) => a.value === next);
            if (option) place(toolbar, option.value);
          }}
        >
          <EditorMenuLabel>Align</EditorMenuLabel>
          {aligns.map((a) => (
            <EditorMenuRadioItem key={a.value} value={a.value} icon={a.icon}>
              {a.label}
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
        {sizes && (
          <>
            <EditorMenuSeparator />
            <EditorMenuGroup>
              <EditorMenuLabel>Size</EditorMenuLabel>
              {SIZES.map((s) => (
                <EditorMenuItem key={s.label} onClick={() => toolbar.setSize(s.share)}>
                  {s.label}
                </EditorMenuItem>
              ))}
            </EditorMenuGroup>
          </>
        )}
      </EditorMenuContent>
    </EditorMenu>
  );
}

/** Caption (⌘⌥M): to the caption, or back to the block. */
export function MediaCaptionButton({ toolbar }: { toolbar: UseMediaToolbar }) {
  return (
    <MediaToolbarButton label="Caption" keys={["⌘", "⌥", "M"]} pressed={toolbar.caption} onClick={toolbar.toggleCaption}>
      <EditorIcons.caption className="size-3.5" />
    </MediaToolbarButton>
  );
}

/** The source, opened in a new tab. Only `http(s)` sources: a `data:` URL has nowhere to go. */
export function MediaViewOriginal({ href, label = "View original" }: { href: string; label?: string | undefined }) {
  if (!/^https?:\/\//i.test(href)) return null;
  return (
    <EditorTooltip label={label}>
      <Toolbar.Link aria-label={label} href={href} target="_blank" rel="noopener noreferrer" className={mediaButton}>
        <EditorIcons.viewOriginal className="size-3.25" />
      </Toolbar.Link>
    </EditorTooltip>
  );
}

/** Replace, which opens the picker, and Delete: the toolbar's last buttons. */
export function MediaReplaceButton({ toolbar }: { toolbar: UseMediaToolbar }) {
  return (
    <MediaToolbarButton label="Replace" onClick={toolbar.replace}>
      <EditorIcons.replace className="size-3.5" />
    </MediaToolbarButton>
  );
}

export function MediaDeleteButton({ toolbar }: { toolbar: UseMediaToolbar }) {
  return (
    <MediaToolbarButton label="Delete" onClick={toolbar.remove}>
      <EditorIcons.trash className="size-3.5" />
    </MediaToolbarButton>
  );
}
