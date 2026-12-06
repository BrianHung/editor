"use client";

import { Field } from "@base-ui/react/field";
import { Popover } from "@base-ui/react/popover";
import { Tabs } from "@base-ui/react/tabs";
import { Toolbar } from "@base-ui/react/toolbar";
import type { MediaAlign } from "@editor-components/media";
import type { UseMediaPicker, UseMediaToolbar } from "@editor-components/media/react";
import { usePortalContainer } from "@editor-components/react";
import { useBubbleMenu } from "@editor-components/toolbar/react";
import { type FormEvent, type ReactNode, useCallback, useId, useRef, useState } from "react";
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
 * The parts every media block's controls are made of: a toolbar in the block's top corner, its
 * buttons, and a picker under an empty block with tabs, a link field and an upload button. Image,
 * video and embed controls compose them.
 */

export const mediaButton =
  "inline-flex h-6 min-w-6 items-center justify-center gap-1 rounded-[4px] px-1 text-editor-menu-muted outline-none hover:bg-editor-toolbar-hover hover:text-editor-menu-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:text-editor-accent data-popup-open:bg-editor-toolbar-hover";
export const mediaSurface =
  "rounded-editor-menu border border-editor-menu-border bg-editor-menu-background text-editor-menu-foreground shadow-editor-menu outline-none transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0";
export const mediaField =
  "h-7 w-full min-w-0 rounded-md bg-editor-menu-highlight/40 px-1.5 text-base outline-none ring-1 ring-editor-menu-border placeholder:text-editor-menu-muted focus-visible:ring-editor-accent data-invalid:ring-destructive sm:text-sm";
export const mediaPrimary =
  "inline-flex h-7 items-center justify-center rounded-md bg-editor-accent px-2 font-medium text-sm text-white outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-ring aria-disabled:opacity-40";

/**
 * A media block's toolbar, inside its top corner, 4px in: shown while the block is under the
 * pointer, or selected whole with the text focused. Alt+F10 from the text moves focus into it;
 * Escape goes back. A Base UI toolbar in a popover, styled by the --editor-toolbar-* tokens.
 */
export function MediaToolbar({ toolbar, label, children, className }: { toolbar: UseMediaToolbar; label: string; children: ReactNode; className?: string }) {
  const { open, menuProps } = useBubbleMenu({ shouldShow: () => toolbar.selected });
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
            {...menuProps}
            {...toolbar.hoverProps}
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
  keys?: string[];
  pressed?: boolean;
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

const ALIGNS: { align: MediaAlign; label: string; icon: ReactNode }[] = [
  { align: "left", label: "Left", icon: <EditorIcons.alignLeft className="size-3.5" /> },
  { align: "center", label: "Center", icon: <EditorIcons.alignCenter className="size-3.5" /> },
  { align: "right", label: "Right", icon: <EditorIcons.alignRight className="size-3.5" /> },
  { align: "full", label: "Full width", icon: <EditorIcons.fullWidth className="size-3.5" /> },
];

const SIZES: { share: number | null; label: string }[] = [
  { share: 0.25, label: "Small" },
  { share: 0.5, label: "Medium" },
  { share: 0.75, label: "Large" },
  { share: null, label: "Original size" },
];

/** Alignment (and with `sizes`, a share of the column), in a menu from the toolbar. */
export function MediaAlignMenu({ toolbar, sizes = false }: { toolbar: UseMediaToolbar; sizes?: boolean }) {
  const current = ALIGNS.find((a) => a.align === toolbar.align) ?? ALIGNS[1]!;
  const label = sizes ? "Alignment and size" : "Alignment";
  return (
    <EditorMenu>
      <EditorTooltip label={label}>
        <Toolbar.Button render={<EditorMenuTrigger />} aria-label={label} className={mediaButton}>
          {current.icon}
        </Toolbar.Button>
      </EditorTooltip>
      <EditorMenuContent data-bubble-menu="" align="end">
        <EditorMenuRadioGroup value={toolbar.align} onValueChange={(value) => toolbar.setAlign(value as MediaAlign)}>
          <EditorMenuLabel>Align</EditorMenuLabel>
          {ALIGNS.map((a) => (
            <EditorMenuRadioItem key={a.align} value={a.align} icon={a.icon}>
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
export function MediaViewOriginal({ href, label = "View original" }: { href: string; label?: string }) {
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

/** A tab of a media picker: what it is called, and what it shows. */
export interface MediaPickerTab {
  value: string;
  label: string;
  content: ReactNode;
}

/**
 * A media picker, flush under the block it is for: tabs (Upload, Link…) over their panels, in a
 * Base UI popover. Escape or a click elsewhere closes it. `width` in pixels: 540 for images, 300
 * otherwise.
 */
export function MediaPicker({
  picker,
  label,
  tabs,
  width = 300,
  className,
}: {
  picker: UseMediaPicker;
  label: string;
  tabs: MediaPickerTab[];
  width?: number;
  className?: string;
}) {
  const container = usePortalContainer();
  return (
    <Popover.Root
      open={picker.open}
      onOpenChange={(next, { reason }) => {
        if (!next) picker.close(reason === "escape-key");
      }}
    >
      <Popover.Portal container={container}>
        <Popover.Positioner anchor={picker.anchor} side="bottom" align="center" sideOffset={0} collisionPadding={8} className="z-50">
          <Popover.Popup
            aria-label={label}
            finalFocus={false}
            style={{ width: `min(var(--available-width), ${width}px)` }}
            className={cn("origin-(--transform-origin) p-0 text-sm", mediaSurface, className)}
          >
            {/* Remount per block, so a field never carries over to the next one. */}
            {picker.open && <PickerTabs key={`${picker.pos}:${picker.src}`} tabs={tabs} />}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function PickerTabs({ tabs }: { tabs: MediaPickerTab[] }) {
  const tab =
    "relative h-7 rounded-md px-2 text-editor-menu-muted text-sm outline-none hover:bg-editor-toolbar-hover focus-visible:ring-2 focus-visible:ring-ring data-active:text-editor-menu-foreground";
  return (
    <Tabs.Root defaultValue={tabs[0]?.value}>
      <Tabs.List className="relative flex h-10 items-center gap-1 border-editor-menu-border border-b px-2">
        {tabs.map((t) => (
          <Tabs.Tab key={t.value} value={t.value} className={tab}>
            {t.label}
          </Tabs.Tab>
        ))}
        <Tabs.Indicator className="absolute bottom-0 left-(--active-tab-left) h-0.5 w-(--active-tab-width) bg-editor-menu-foreground transition-[left,width] duration-150 ease-out" />
      </Tabs.List>
      {tabs.map((t) => (
        <Tabs.Panel key={t.value} value={t.value} className="p-2 outline-none">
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
  initial?: string;
  placeholder: string;
  submitLabel: string;
  hint?: string;
  error: string;
  onSubmit: (url: string) => boolean;
  /** More fields, between the link and the button (alt text). */
  children?: ReactNode;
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
    <form noValidate className="flex flex-col gap-2" onSubmit={submit}>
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
        <Field.Error match className="text-destructive text-xs">
          {error}
        </Field.Error>
      </Field.Root>
      {children}
      <button type="submit" className={cn(mediaPrimary, "w-full")}>
        {submitLabel}
      </button>
      {hint && (
        <p id={hintId} className="text-center text-editor-menu-muted text-xs leading-4">
          {hint}
        </p>
      )}
    </form>
  );
}

/** A button that chooses a file from the device, as wide as the picker. */
export function MediaUploadButton({ accept, label, disabled, onFile }: { accept: string; label: string; disabled?: boolean; onFile: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        aria-disabled={disabled || undefined}
        className="inline-flex h-8 w-full items-center justify-center rounded-md border border-editor-menu-border font-medium text-sm outline-none hover:bg-editor-toolbar-hover focus-visible:ring-2 focus-visible:ring-ring aria-disabled:opacity-40"
        onClick={() => !disabled && input.current?.click()}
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
    </>
  );
}
