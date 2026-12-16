"use client";

import { Field } from "@base-ui/react/field";
import { Popover } from "@base-ui/react/popover";
import { Tabs } from "@base-ui/react/tabs";
import type { UseMediaPicker } from "@editor-components/media/react";
import { usePortalContainer } from "@editor-components/react";
import { type FormEvent, type ReactNode, useCallback, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export const mediaSurface =
  "rounded-editor-menu border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background text-editor-menu-foreground shadow-editor-menu outline-none transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0";
/** A field in a media popover, drawn by the --editor-media-field-* tokens. */
export const mediaField =
  "h-(--editor-media-field-height) w-full min-w-0 rounded-[var(--editor-media-button-radius,var(--editor-menu-item-radius))] bg-[var(--editor-media-field-background,color-mix(in_srgb,var(--editor-menu-highlight)_40%,transparent))] px-(--editor-media-field-padding-x) text-base outline-none shadow-[var(--editor-media-field-shadow,0_0_0_1px_var(--editor-menu-border))] placeholder:text-[var(--editor-media-field-placeholder,var(--editor-menu-muted))] focus:shadow-[var(--editor-media-field-focus-shadow,0_0_0_1px_var(--editor-accent))] data-invalid:shadow-[0_0_0_1px_var(--color-destructive)] sm:text-sm";
/** The button that does what a media popover is for (Embed, Save), in --editor-media-primary-*. */
export const mediaPrimary =
  "inline-flex h-(--editor-media-field-height) items-center justify-center rounded-[var(--editor-media-button-radius,var(--editor-menu-item-radius))] bg-[var(--editor-media-primary-background,var(--editor-accent))] px-2 font-medium text-(--editor-media-primary-foreground) text-sm outline-none transition-[background-color,opacity] duration-100 hover:bg-[var(--editor-media-primary-hover-background,color-mix(in_srgb,var(--editor-media-primary-background,var(--editor-accent))_88%,black))] focus-visible:editor-focus-ring aria-disabled:opacity-40";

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
const focusTab = (popup: HTMLElement | null) => {
  // A panel opening on a link field leaves it to take focus itself.
  if (!popup || popup.querySelector("[role=tabpanel] input[type=url]")) return true;
  popup.querySelector<HTMLElement>("[role=tab][aria-selected=true]")?.focus({ focusVisible: false } as FocusOptions);
  return false;
};

/**
 * A media picker, flush under the block it is for and centred on it: tabs (Upload, Link…) over
 * their panels, in a Base UI popover that flips above the block or shifts along it when there is no
 * room. Escape or a click elsewhere closes it. `width` in pixels: 540 for images, 300 otherwise.
 * Drawn by the --editor-media-picker-*, -tab(s)-* and the menus' tokens.
 */
export function MediaPicker({
  picker,
  label,
  tabs,
  width = 300,
  className,
}: {
  /** The picker's state: `useMediaPicker()` from `@editor-components/media/react`. */
  picker: UseMediaPicker;
  /** The popup's accessible name. */
  label: string;
  /** Its tabs, the first open. */
  tabs: MediaPickerTab[];
  /** Its width in pixels: 540 for images, 300 otherwise. Default `300`. */
  width?: number | undefined;
  className?: string | undefined;
}) {
  const container = usePortalContainer();
  const popup = useRef<HTMLDivElement>(null);
  return (
    <Popover.Root
      open={picker.open}
      onOpenChange={(next, { reason }) => {
        if (!next) picker.close({ focus: reason === "escape-key" });
      }}
    >
      <Popover.Portal container={container}>
        <Popover.Positioner anchor={picker.anchor} side="bottom" align="center" sideOffset={0} collisionPadding={8} className="z-50">
          <Popover.Popup
            aria-label={label}
            ref={popup}
            initialFocus={() => focusTab(popup.current)}
            finalFocus={false}
            style={{ width: `min(var(--available-width), ${width}px)` }}
            className={cn("origin-(--transform-origin) p-0 font-editor text-sm", mediaSurface, className)}
          >
            {/* Remount per block, so a field never carries over to the next one. */}
            {picker.open && <MediaPickerTabs key={`${picker.pos}:${picker.src}`} tabs={tabs} />}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** A picker's tabs over their panels, with `actions` (Remove) at the end of the tab row. */
export function MediaPickerTabs({ tabs, actions }: { tabs: MediaPickerTab[]; actions?: ReactNode | undefined }) {
  const tab =
    "relative h-(--editor-media-tab-height) rounded-[var(--editor-media-button-radius,var(--editor-menu-item-radius))] px-(--editor-media-tab-padding-x) text-[var(--editor-media-tab-foreground,var(--editor-menu-muted))] text-sm outline-none transition-colors duration-100 hover:bg-editor-menu-hover focus-visible:editor-focus-ring data-active:text-editor-menu-foreground";
  return (
    <Tabs.Root defaultValue={tabs[0]?.value}>
      <Tabs.List className="relative flex h-(--editor-media-tabs-height) items-center gap-(--editor-media-tabs-gap) px-(--editor-media-tabs-padding-x) shadow-[inset_0_-1px_0_var(--editor-media-tabs-border,var(--editor-menu-border))]">
        {tabs.map((t) => (
          <Tabs.Tab key={t.value} value={t.value} className={tab}>
            {t.label}
          </Tabs.Tab>
        ))}
        <Tabs.Indicator className="absolute bottom-0 left-[calc(var(--active-tab-left)+var(--editor-media-tab-indicator-inset))] h-0.5 w-[calc(var(--active-tab-width)-2*var(--editor-media-tab-indicator-inset))] bg-editor-menu-foreground transition-[left,width] duration-150 ease-out" />
        {actions && <span className="ms-auto flex items-center">{actions}</span>}
      </Tabs.List>
      {tabs.map((t) => (
        <Tabs.Panel key={t.value} value={t.value} className="p-(--editor-media-picker-padding) outline-none">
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
}: {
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
    <form noValidate className="flex flex-col gap-(--editor-media-picker-gap)" onSubmit={submit}>
      <Field.Root invalid={invalid} className="flex flex-col gap-1.5">
        <Field.Label className="sr-only">Link</Field.Label>
        <Field.Control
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
        <Field.Error match={invalid} className="text-destructive text-xs">
          {error}
        </Field.Error>
      </Field.Root>
      {children}
      <button type="submit" className={cn(mediaPrimary, "w-(--editor-media-primary-width) max-w-full self-center")}>
        {submitLabel}
      </button>
      {hint && (
        <p id={hintId} className="text-center text-[var(--editor-media-hint-foreground,var(--editor-menu-muted))] text-xs leading-[1.4]">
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
}: {
  /** The file input's `accept`: `"image/*"`. */
  accept: string;
  /** The button's words: "Upload file". */
  label: string;
  /** Called with the file chosen. */
  onFile: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="p-(--editor-media-upload-margin)">
      <button
        type="button"
        className="inline-flex h-(--editor-media-upload-height) w-full items-center justify-center rounded-[var(--editor-media-button-radius,var(--editor-menu-item-radius))] border border-[var(--editor-media-upload-border,var(--editor-menu-border))] px-3 font-medium text-editor-menu-foreground text-sm outline-none transition-colors duration-100 hover:bg-editor-menu-hover focus-visible:editor-focus-ring"
        onClick={() => input.current?.click()}
      >
        {label}
      </button>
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
