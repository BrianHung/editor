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
} from "@/components/ui/editor-menu";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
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
  "h-6 min-w-6 gap-1 rounded-(--editor-toolbar-button-radius) border-0 px-1 font-(--editor-toolbar-font-weight) text-[length:inherit] text-editor-menu-muted hover:bg-editor-toolbar-hover hover:text-editor-menu-foreground aria-expanded:bg-editor-toolbar-hover aria-expanded:text-editor-menu-muted aria-pressed:text-editor-accent data-popup-open:bg-editor-toolbar-hover dark:hover:bg-editor-toolbar-hover";

const extension = bubbleMenu();

/**
 * A media block's toolbar, inside its top corner, 4px in: shown while the block is under the
 * pointer, or selected whole with the text focused. Alt+F10 from the text moves focus into it;
 * Escape goes back. A Base UI toolbar in `EditorPopoverContent`, styled by the --editor-toolbar-* tokens. Adds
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
  const { open, popupProps } = useBubbleMenu({ shouldShow: () => toolbar.selected });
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
        className="block w-auto gap-0 rounded-none bg-transparent p-0 font-editor text-inherit text-[length:inherit] shadow-none ring-0 outline-none animate-none!"
      >
        <Toolbar.Root
          data-slot="media-toolbar-bar"
          aria-label={label}
          className={cn(
            "flex items-center gap-0.5 rounded-md border border-editor-toolbar-border bg-editor-toolbar-background p-0.5 text-editor-menu-foreground shadow-editor-toolbar",
            className,
          )}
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
type Placement = MediaAlign | "column" | NonNullable<UseMediaToolbar["layout"]>;

interface PlacementOption {
  value: Placement;
  label: string;
  icon: ReactNode;
}

const CENTER: PlacementOption = { value: "center", label: "Center", icon: <EditorIcons.alignCenter className="size-(--editor-icon-size-sm)" /> };
const ALIGNS: PlacementOption[] = [
  { value: "start", label: "Start", icon: <EditorIcons.alignLeft className="size-(--editor-icon-size-sm)" /> },
  CENTER,
  { value: "end", label: "End", icon: <EditorIcons.alignRight className="size-(--editor-icon-size-sm)" /> },
  { value: "column", label: "Column width", icon: <EditorIcons.fullWidth className="size-(--editor-icon-size-sm)" /> },
];
/** Past the text column, on a page (the block's `layout`): wider than the text, or across the page. */
const BREAKOUTS: PlacementOption[] = [
  { value: "wide", label: "Wide", icon: <EditorIcons.expand className="size-(--editor-icon-size-sm)" /> },
  { value: "full", label: "Full width", icon: <EditorIcons.page className="size-(--editor-icon-size-sm)" /> },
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
      pressed={toolbar.caption}
      onClick={toolbar.toggleCaption}
      {...props}
    >
      <EditorIcons.caption className="size-(--editor-icon-size-sm)" />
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
        <EditorIcons.viewOriginal className="size-(--editor-icon-size-sm)" />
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
      <EditorIcons.replace className="size-(--editor-icon-size-sm)" />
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
      <EditorIcons.trash className="size-(--editor-icon-size-sm)" />
    </MediaToolbarButton>
  );
}

/** A media popover's surface. */
export const mediaSurface =
  "animate-none! rounded-(--editor-menu-radius) border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background text-editor-menu-foreground shadow-(--editor-menu-shadow) ring-0 outline-none transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0";
/** A field in a media popover, drawn by the --editor-media-field-* tokens. */
export const mediaField =
  "h-(--editor-media-field-height) rounded-[var(--editor-media-button-radius,var(--editor-menu-item-radius))] border-0 bg-[var(--editor-media-field-background,color-mix(in_srgb,var(--editor-menu-highlight,var(--editor-hover))_40%,transparent))] px-(--editor-media-field-padding-x) py-0 text-base shadow-[var(--editor-media-field-shadow,0_0_0_1px_var(--editor-menu-border))] placeholder:text-[var(--editor-media-field-placeholder,var(--editor-menu-muted))] focus:shadow-[var(--editor-media-field-focus-shadow,0_0_0_1px_var(--editor-accent))] focus-visible:ring-0 aria-invalid:ring-0 data-invalid:shadow-[0_0_0_1px_var(--color-destructive)] sm:text-sm md:text-sm dark:bg-[var(--editor-media-field-background,color-mix(in_srgb,var(--editor-menu-highlight,var(--editor-hover))_40%,transparent))]";
/** The button that does what a media popover is for (Embed, Save), in --editor-media-primary-*. */
export const mediaPrimary =
  "h-(--editor-media-field-height) gap-0 rounded-[var(--editor-media-button-radius,var(--editor-menu-item-radius))] border-0 bg-[var(--editor-media-primary-background,var(--editor-accent))] px-2 font-medium text-(--editor-media-primary-foreground) text-sm transition-[background-color,opacity] duration-100 hover:bg-[var(--editor-media-primary-hover-background,color-mix(in_srgb,var(--editor-media-primary-background,var(--editor-accent))_88%,black))] aria-disabled:opacity-40";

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
 * Drawn by the --editor-media-picker-*, -tab(s)-* and the menus' tokens.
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
        className={cn("block w-auto origin-(--transform-origin) gap-0 p-0 font-editor text-sm", mediaSurface, className)}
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
    "relative h-(--editor-media-tab-height) rounded-[var(--editor-media-button-radius,var(--editor-menu-item-radius))] px-(--editor-media-tab-padding-x) text-[var(--editor-media-tab-foreground,var(--editor-menu-muted))] text-sm outline-none transition-colors duration-100 hover:bg-editor-menu-hover focus-visible:editor-focus-ring data-active:text-editor-menu-foreground";
  return (
    <Tabs.Root data-slot="media-picker-tabs" defaultValue={tabs[0]?.value} className={className} {...props}>
      <Tabs.List
        data-slot="media-picker-tab-list"
        className="relative flex h-(--editor-media-tabs-height) items-center gap-(--editor-media-tabs-gap) px-(--editor-media-tabs-padding-x) shadow-[inset_0_-1px_0_var(--editor-media-tabs-border,var(--editor-menu-border))]"
      >
        {tabs.map((t) => (
          <Tabs.Tab key={t.value} value={t.value} data-slot="media-picker-tab" className={tab}>
            {t.label}
          </Tabs.Tab>
        ))}
        <Tabs.Indicator
          data-slot="media-picker-tab-indicator"
          className="absolute bottom-0 left-[calc(var(--active-tab-left)+var(--editor-media-tab-indicator-inset))] h-0.5 w-[calc(var(--active-tab-width)-2*var(--editor-media-tab-indicator-inset))] bg-editor-menu-foreground transition-[left,width] duration-150 ease-out"
        />
        {actions && (
          <span data-slot="media-picker-actions" className="ms-auto flex items-center">
            {actions}
          </span>
        )}
      </Tabs.List>
      {tabs.map((t) => (
        <Tabs.Panel key={t.value} value={t.value} data-slot="media-picker-panel" className="p-(--editor-media-picker-padding) outline-none">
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
    <form noValidate data-slot="media-link-form" className={cn("flex flex-col gap-(--editor-media-picker-gap)", className)} onSubmit={submit} {...props}>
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
      <Button type="submit" className={cn(mediaPrimary, "w-(--editor-media-primary-width) max-w-full self-center")}>
        {submitLabel}
      </Button>
      {hint && (
        <p
          id={hintId}
          data-slot="media-link-form-hint"
          className="text-center text-[var(--editor-media-hint-foreground,var(--editor-menu-muted))] text-xs leading-[1.4]"
        >
          {hint}
        </p>
      )}
    </form>
  );
}

/** A button that chooses a file from the device, as wide as the picker, drawn by the --editor-media-upload-* tokens. */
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
    <div data-slot="media-upload-button" className={cn("p-(--editor-media-upload-margin)", className)} {...props}>
      <Button
        variant="outline"
        className="h-(--editor-media-upload-height) w-full rounded-[var(--editor-media-button-radius,var(--editor-menu-item-radius))] border-[var(--editor-media-upload-border,var(--editor-menu-border))] bg-transparent bg-clip-border px-3 text-editor-menu-foreground transition-colors duration-100 hover:bg-editor-menu-hover hover:text-editor-menu-foreground dark:border-[var(--editor-media-upload-border,var(--editor-menu-border))] dark:bg-transparent dark:hover:bg-editor-menu-hover"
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
