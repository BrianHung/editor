// linear's copy of registry/media-controls.tsx, written by `npm run build:styles` from it and registry/styles/linear.ts: edit those.
"use client";

import { Field } from "@base-ui/react/field";
import { Tabs } from "@base-ui/react/tabs";
import { Toolbar } from "@base-ui/react/toolbar";
import type { MediaAlign } from "@editor-components/media";
import type { UseMediaPicker, UseMediaToolbar } from "@editor-components/media/react";
import { useEditorState, useExtension, usePhrase } from "@editor-components/react";
import { bubbleMenuOf, bubbleMenu } from "@editor-components/toolbar";
import { useBubbleMenu } from "@editor-components/toolbar/react";
import { type ComponentProps, type FormEvent, type ReactNode, useCallback, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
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
} from "@/registry/styles/linear/editor-menu";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorTooltip } from "@/registry/styles/linear/editor-tooltip";
import { Input } from "@/components/ui/input";
import { EditorPopoverContent, type EditorPopoverContentProps } from "@/components/ui/editor-popover";
import { Popover } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/*
 * The parts every media block's controls are made of: a toolbar in the block's top corner and its
 * buttons, and a picker under an empty block with tabs, a link field and an upload button. Image,
 * video and embed controls compose them; the buttons and fields are your shadcn Button and Input.
 */

/** A 24px toolbar button over your ghost `Button`. */
export const mediaButton =
  "h-6 min-w-6 gap-1 border-0 px-1 text-[length:inherit] hover:text-popover-foreground aria-pressed:text-primary rounded-[9999px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] aria-expanded:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] aria-expanded:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] data-popup-open:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] cn-media-controls";

const extension = bubbleMenu();

/**
 * A media block's toolbar, inside its top corner, 4px in: shown while the block is under the
 * pointer, or selected whole with the text focused. Alt+F10 from the text moves focus into it;
 * Escape goes back. A Base UI toolbar in `EditorPopoverContent`, in shadcn's popover colors. Adds
 * `bubbleMenu` while mounted.
 */
export function MediaToolbar(props: MediaToolbarProps) {
  useExtension(extension);
  const ready = useEditorState((state) => bubbleMenuOf(state) !== null);
  return ready ? <MediaToolbarPopup {...props} /> : null;
}

export interface MediaToolbarProps extends Omit<Toolbar.Root.Props, "children"> {
  /** The block's toolbar state: `useMediaToolbar()` from `@editor-components/media/react`. */
  toolbar: UseMediaToolbar;
  /** The toolbar's accessible name: "Image". */
  label: string;
  /** Its buttons: `MediaAlignMenu`, `MediaCaptionButton`, `MediaReplaceButton`, `MediaDeleteButton` and your own. */
  children: ReactNode;
}

function MediaToolbarPopup({ toolbar, label, children, className, ...props }: MediaToolbarProps) {
  const { open, popupProps } = useBubbleMenu({ show: () => toolbar.selected });
  return (
    <Popover open={toolbar.open && (toolbar.hovered || open)}>
      <EditorPopoverContent
        anchor={toolbar.anchor}
        side="top"
        align="end"
        sideOffset={({ positioner }) => -positioner.height - 4}
        alignOffset={4}
        collisionAvoidance={{ side: "none", align: "shift", fallbackAxisSide: "none" }}
        {...popupProps}
        {...toolbar.popupProps}
        initialFocus={false}
        finalFocus={false}
        role="presentation"
        data-slot="media-toolbar"
        className="block w-auto gap-0 rounded-none bg-transparent p-0 font-sans text-inherit text-[length:inherit] shadow-none ring-0 outline-none data-open:animate-none data-closed:animate-none"
      >
        <Toolbar.Root
          data-slot="media-toolbar-bar"
          aria-label={label}
          className={cn("flex items-center gap-0.5 rounded-md border bg-popover p-0.5 text-popover-foreground border-[light-dark(lch(86.5_0_282),_lch(38.03_1.93_272))] shadow-[0_3px_6px_-2px_lch(0_0_0_/_0.02),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_0.5px_1px_1px_lch(0_0_0_/_0.3)]", className)}
          {...props}
        >
          {children}
        </Toolbar.Root>
      </EditorPopoverContent>
    </Popover>
  );
}

/** Props for `MediaToolbarButton`. */
export interface MediaToolbarButtonProps extends Toolbar.Button.Props {
  /** Its name, and its tooltip. */
  label: string;
  /** Keys shown in the tooltip. */
  keys?: string[] | undefined;
  /** Whether it is on (`aria-pressed`). */
  pressed?: boolean | undefined;
}

/** A 24px icon button in a media toolbar, over your ghost `Button`, with its tooltip. */
export function MediaToolbarButton({ label, keys, pressed, className, ...props }: MediaToolbarButtonProps) {
  return (
    <EditorTooltip label={label} keys={keys}>
      <Toolbar.Button
        data-slot="media-toolbar-button"
        render={<Button variant="ghost" />}
        aria-label={label}
        aria-pressed={pressed}
        className={cn(mediaButton, className)}
        {...props}
      />
    </EditorTooltip>
  );
}

/** Where the block sits: an alignment, the column's width, or (on a page) past the text column. */
type Placement = MediaAlign | "column" | NonNullable<UseMediaToolbar["blockWidth"]>;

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

const placementOf = (toolbar: UseMediaToolbar): Placement => toolbar.blockWidth ?? (toolbar.width === "100%" ? "column" : toolbar.align);

function place(toolbar: UseMediaToolbar, value: Placement) {
  if (value === "column") toolbar.setWidth("100%");
  else if (value === "wide" || value === "full") toolbar.setBlockWidth(value);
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
  className,
  ...props
}: Toolbar.Button.Props & {
  /** The block's toolbar state: `useMediaToolbar()` from `@editor-components/media/react`. */
  toolbar: UseMediaToolbar;
  /** With Small, Medium, Large and Original size: shares of the column. */
  sizes?: boolean | undefined;
  /** With Wide and Full width among its placements, past the text column: for a page with room. */
  breakout?: boolean | undefined;
}) {
  const aligns = breakout ? [...ALIGNS, ...BREAKOUTS] : ALIGNS;
  const value = placementOf(toolbar);
  const current = [...ALIGNS, ...BREAKOUTS].find((a) => a.value === value) ?? CENTER;
  const say = usePhrase();
  const label = say(sizes ? "Alignment and size" : "Alignment");
  return (
    <EditorMenu>
      <EditorTooltip label={label}>
        <Toolbar.Button
          data-slot="media-align-menu"
          render={<EditorMenuTrigger render={<Button variant="ghost" />} />}
          aria-label={label}
          className={cn(mediaButton, className)}
          {...props}
        >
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
          <EditorMenuLabel>{say("Align")}</EditorMenuLabel>
          {aligns.map((a) => (
            <EditorMenuRadioItem key={a.value} value={a.value} icon={a.icon}>
              {say(a.label)}
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
        {sizes && (
          <>
            <EditorMenuSeparator />
            <EditorMenuGroup>
              <EditorMenuLabel>{say("Size")}</EditorMenuLabel>
              {SIZES.map((s) => (
                <EditorMenuItem key={s.label} onClick={() => toolbar.setSize(s.share)}>
                  {say(s.label)}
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
export function MediaCaptionButton({
  toolbar,
  ...props
}: Partial<MediaToolbarButtonProps> & {
  /** The block's toolbar state: `useMediaToolbar()` from `@editor-components/media/react`. */
  toolbar: UseMediaToolbar;
}) {
  const say = usePhrase();
  return (
    <MediaToolbarButton
      data-slot="media-caption-button"
      label={say("Caption")}
      keys={["⌘", "⌥", "M"]}
      pressed={toolbar.captioned}
      onClick={toolbar.toggleCaption}
      {...props}
    >
      <EditorIcons.caption className="size-3.5" />
    </MediaToolbarButton>
  );
}

/** The source, opened in a new tab. Only `http(s)` sources: a `data:` URL has nowhere to go. */
export function MediaViewOriginal({
  href,
  label,
  className,
  ...props
}: Toolbar.Link.Props & {
  /** The file's address, opened in a new tab. */
  href: string;
  /** The link's accessible name and tooltip. Default "View original". */
  label?: string | undefined;
}) {
  const say = usePhrase();
  const name = label ?? say("View original");
  if (!/^https?:\/\//i.test(href)) return null;
  return (
    <EditorTooltip label={name}>
      <Toolbar.Link
        data-slot="media-view-original"
        render={<Button variant="ghost" nativeButton={false} render={<a href={href} target="_blank" rel="noopener noreferrer" />} />}
        aria-label={name}
        className={cn(mediaButton, className)}
        {...props}
      >
        <EditorIcons.viewOriginal className="size-3.5" />
      </Toolbar.Link>
    </EditorTooltip>
  );
}

/** Replace, which opens the picker, and Delete: the toolbar's last buttons. */
export function MediaReplaceButton({
  toolbar,
  ...props
}: Partial<MediaToolbarButtonProps> & {
  /** The block's toolbar state: `useMediaToolbar()` from `@editor-components/media/react`. */
  toolbar: UseMediaToolbar;
}) {
  const say = usePhrase();
  return (
    <MediaToolbarButton data-slot="media-replace-button" label={say("Replace")} onClick={toolbar.replace} {...props}>
      <EditorIcons.replace className="size-3.5" />
    </MediaToolbarButton>
  );
}

/** Delete: the block goes. */
export function MediaDeleteButton({
  toolbar,
  ...props
}: Partial<MediaToolbarButtonProps> & {
  /** The block's toolbar state: `useMediaToolbar()` from `@editor-components/media/react`. */
  toolbar: UseMediaToolbar;
}) {
  const say = usePhrase();
  return (
    <MediaToolbarButton data-slot="media-delete-button" label={say("Delete")} onClick={toolbar.remove} {...props}>
      <EditorIcons.trash className="size-3.5" />
    </MediaToolbarButton>
  );
}

/** A media popover's surface. */
export const mediaSurface =
  "data-open:animate-none data-closed:animate-none border bg-popover text-popover-foreground ring-0 outline-none transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0 rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px] cn-media-controls-surface";
/** A field in a media popover, over your `Input`. */
export const mediaField =
  "h-7 border-0 px-1.5 py-0 text-base shadow-[0_0_0_1px_var(--border)] focus:shadow-[0_0_0_1px_var(--primary)] focus-visible:ring-0 aria-invalid:ring-0 data-invalid:shadow-[0_0_0_1px_var(--color-destructive)] sm:text-sm md:text-sm rounded-[6px] placeholder:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px] [&:not(:focus,_[data-invalid])]:[box-shadow:0_0_0_1px_light-dark(lch(91.9_0_282),lch(29.39_1.93_272))] bg-[color:light-dark(lch(95_0_282),_lch(20.82_1.3_272))] dark:bg-[color:light-dark(lch(95_0_282),_lch(20.82_1.3_272))] cn-media-controls-field";
/** The button that does what a media popover is for (Embed, Save), in `--primary`. */
export const mediaPrimary =
  "h-7 gap-0 border-0 bg-primary px-2 font-medium text-primary-foreground text-sm transition-[background-color,opacity] duration-100 hover:bg-[color-mix(in_srgb,var(--primary)_88%,black)] aria-disabled:opacity-40 rounded-[6px] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px] cn-media-controls-primary";

/** A tab of a media picker: what it is called, and what it shows. */
export interface MediaPickerTab {
  /** The tab's id. */
  value: string;
  /** What the tab says: "Upload", "Link". */
  label: string;
  /** Its panel: a `MediaUploadButton`, a `MediaLinkForm` or your own. */
  content: ReactNode;
}

/**
 * Opening, the picker's tab takes focus without a ring, as from a click (the browser draws one when
 * focus comes from the text); an arrow or Tab press shows it. A panel with a link field opens on it.
 */
/**
 * Where focus goes as a picker opens: its selected tab, unless focus is in the picker already, as a
 * link field opening with it puts it, or a click on a tab that came first. The focus is given here,
 * never left to Base UI to give later, so it can't land after that click.
 */
const focusTab = (popup: HTMLElement | null) => {
  if (popup && !popup.contains(popup.ownerDocument.activeElement))
    popup.querySelector<HTMLElement>("[role=tab][aria-selected=true]")?.focus({ focusVisible: false } as FocusOptions);
  return false;
};

/**
 * A media picker, flush under the block it is for and centred on it: tabs (Upload, Link…) over
 * their panels, in `EditorPopoverContent`, which flips above the block or shifts along it when there is no
 * room. Escape or a click elsewhere closes it. `width` in pixels: 540 for images, 300 otherwise.
 * In shadcn's popover colors, its tabs underlined in `--foreground`.
 */
export function MediaPicker({
  picker,
  label,
  tabs,
  width = 300,
  className,
  style,
  ...props
}: Omit<EditorPopoverContentProps, "children"> & {
  /** The picker's state: `useMediaPicker()` from `@editor-components/media/react`. */
  picker: UseMediaPicker;
  /** The popup's accessible name. */
  label: string;
  /** Its tabs, the first open. */
  tabs: MediaPickerTab[];
  /** Its width in pixels: 540 for images, 300 otherwise. Default `300`. */
  width?: number | undefined;
}) {
  const popup = useRef<HTMLDivElement>(null);
  return (
    <Popover
      open={picker.open}
      onOpenChange={(next, { reason }) => {
        if (!next) picker.close({ focus: reason === "escape-key" });
      }}
    >
      <EditorPopoverContent
        data-slot="media-picker"
        anchor={picker.anchor}
        side="bottom"
        align="center"
        sideOffset={0}
        collisionPadding={8}
        aria-label={label}
        ref={popup}
        initialFocus={() => focusTab(popup.current)}
        finalFocus={false}
        style={{ width: `min(var(--available-width), ${width}px)`, ...style }}
        className={cn("block w-auto origin-(--transform-origin) gap-0 p-0 font-sans text-sm", mediaSurface, className)}
        {...props}
      >
        {/* Remount per block, so a field never carries over to the next one. */}
        {picker.open && <MediaPickerTabs key={`${picker.pos}:${picker.src}`} tabs={tabs} />}
      </EditorPopoverContent>
    </Popover>
  );
}

/** A picker's tabs over their panels, with `actions` (Remove) at the end of the tab row. */
export function MediaPickerTabs({
  tabs,
  actions,
  className,
  ...props
}: Omit<Tabs.Root.Props, "children"> & {
  /** The tabs, in order: each one's name and panel. */
  tabs: MediaPickerTab[];
  /** At the end of the tab row: a button of your own. */
  actions?: ReactNode | undefined;
}) {
  const tab =
    "relative h-7 px-2 text-sm outline-none transition-colors duration-100 focus-visible:editor-focus-ring data-active:text-popover-foreground rounded-[6px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px] cn-media-controls-tab";
  return (
    <Tabs.Root data-slot="media-picker-tabs" defaultValue={tabs[0]?.value} className={className} {...props}>
      <Tabs.List data-slot="media-picker-tab-list" className="relative flex h-10 items-center gap-1 px-2 shadow-[inset_0_-1px_0_var(--border)] [box-shadow:inset_0_-1px_0_light-dark(lch(91.9_0_282),lch(29.39_1.93_272))]">
        {tabs.map((t) => (
          <Tabs.Tab key={t.value} value={t.value} data-slot="media-picker-tab" className={tab}>
            {t.label}
          </Tabs.Tab>
        ))}
        <Tabs.Indicator
          data-slot="media-picker-tab-indicator"
          className="absolute bottom-0 left-(--active-tab-left) h-0.5 w-(--active-tab-width) bg-popover-foreground transition-[left,width] duration-150 ease-out"
        />
        {actions && (
          <span data-slot="media-picker-actions" className="ms-auto flex items-center">
            {actions}
          </span>
        )}
      </Tabs.List>
      {tabs.map((t) => (
        <Tabs.Panel key={t.value} value={t.value} data-slot="media-picker-panel" className="p-2 outline-none">
          {t.content}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  );
}

/**
 * A link field and the button that submits it, with a hint under them. `onSubmit` returns whether
 * the link went in; when it didn't, the field says `error`. The field takes focus as it opens.
 */
export function MediaLinkForm({
  initial = "",
  placeholder,
  submitLabel,
  hint,
  error,
  onSubmit,
  children,
  className,
  ...props
}: Omit<ComponentProps<"form">, "onSubmit"> & {
  /** The field's first value: the block's own link, when it has one. */
  initial?: string | undefined;
  /** The field's placeholder: "Paste the image link…". */
  placeholder: string;
  /** The button's words: "Embed image". */
  submitLabel: string;
  /** A line under the field. */
  hint?: string | undefined;
  /** What the field says when `onSubmit` refuses the link. */
  error: string;
  /** Puts the link in; returns whether it went in. */
  onSubmit: (url: string) => boolean;
  /** More fields, between the link and the button (alt text). */
  children?: ReactNode | undefined;
}) {
  const [url, setUrl] = useState(initial);
  const [invalid, setInvalid] = useState(false);
  const say = usePhrase();
  const hintId = useId();
  // A stable ref, so it doesn't take the focus back on each keystroke.
  const focusOnMount = useCallback((input: HTMLInputElement | null) => {
    input?.focus({ preventScroll: true });
    input?.select();
  }, []);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!onSubmit(url)) setInvalid(true);
  };
  return (
    // The blocks say what goes in, not the browser: a bare `youtu.be/…` is fine.
    <form noValidate data-slot="media-link-form" className={cn("flex flex-col gap-2", className)} onSubmit={submit} {...props}>
      <Field.Root invalid={invalid} className="flex flex-col gap-1.5">
        <Field.Label className="sr-only">{say("Link")}</Field.Label>
        <Field.Control
          render={<Input />}
          ref={focusOnMount}
          type="url"
          value={url}
          placeholder={placeholder}
          aria-describedby={hint ? hintId : undefined}
          onValueChange={(value) => {
            setUrl(value);
            setInvalid(false);
          }}
          className={mediaField}
        />
        <Field.Error match={invalid} data-slot="media-link-form-error" className="text-destructive text-xs">
          {error}
        </Field.Error>
      </Field.Root>
      {children}
      <Button type="submit" className={cn(mediaPrimary, "cn-media-controls-primary-width w-full max-w-full self-center")}>
        {submitLabel}
      </Button>
      {hint && (
        <p id={hintId} data-slot="media-link-form-hint" className="text-center text-xs leading-[1.4] text-[light-dark(lch(40_1_282),lch(64.714_1.425_272))]">
          {hint}
        </p>
      )}
    </form>
  );
}

/** A button that chooses a file from the device, as wide as the picker, over your outline `Button`. */
export function MediaUploadButton({
  accept,
  label,
  onFile,
  className,
  ...props
}: ComponentProps<"div"> & {
  /** The file input's `accept`: `"image/*"`. */
  accept: string;
  /** The button's words: "Upload file". */
  label: string;
  /** Called with the file chosen. */
  onFile: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div data-slot="media-upload-button" className={cn("p-0", className)} {...props}>
      <Button
        variant="outline"
        className="h-8 w-full bg-transparent bg-clip-border px-3 text-popover-foreground transition-colors duration-100 hover:text-popover-foreground dark:bg-transparent rounded-[6px] hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] dark:hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px] border-[color:light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] dark:border-[color:light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] cn-media-controls-button-radius"
        onClick={() => input.current?.click()}
      >
        {label}
      </Button>
      <input
        ref={input}
        type="file"
        accept={accept}
        tabIndex={-1}
        aria-hidden
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
        }}
      />
    </div>
  );
}
