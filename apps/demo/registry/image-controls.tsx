"use client";

import { Checkbox } from "@base-ui/react/checkbox";
import { Popover } from "@base-ui/react/popover";
import { Tabs } from "@base-ui/react/tabs";
import { Toolbar } from "@base-ui/react/toolbar";
import { type ImageAlign, imagePicker, selectedImage } from "@editor-components/image";
import { isEmbeddableURL, useImagePicker, useImageToolbar } from "@editor-components/image/react";
import { usePortalContainer } from "@editor-components/react";
import { useBubbleMenu } from "@editor-components/toolbar/react";
import type { EditorState } from "prosemirror-state";
import { type FormEvent, type ReactNode, useCallback, useId, useRef, useState } from "react";
import { SFArrowClockwise } from "sf-symbols-lib/monochrome/SFArrowClockwise";
import { SFArrowLeftAndRight } from "sf-symbols-lib/monochrome/SFArrowLeftAndRight";
import { SFCheckmark } from "sf-symbols-lib/monochrome/SFCheckmark";
import { SFTextAligncenter } from "sf-symbols-lib/monochrome/SFTextAligncenter";
import { SFTextAlignleft } from "sf-symbols-lib/monochrome/SFTextAlignleft";
import { SFTextAlignright } from "sf-symbols-lib/monochrome/SFTextAlignright";
import { SFTextBelowPhoto } from "sf-symbols-lib/monochrome/SFTextBelowPhoto";
import { SFTrash } from "sf-symbols-lib/monochrome/SFTrash";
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
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { cn } from "@/lib/utils";

const button =
  "inline-flex h-6 min-w-6 items-center justify-center gap-1 rounded-[4px] px-1 text-editor-menu-muted outline-none hover:bg-editor-toolbar-hover hover:text-editor-menu-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:text-editor-accent data-popup-open:bg-editor-toolbar-hover";
const surface =
  "rounded-editor-menu border border-editor-menu-border bg-editor-menu-background text-editor-menu-foreground shadow-editor-menu outline-none transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0";
const field =
  "h-8 w-full min-w-0 rounded-md border border-editor-menu-border bg-transparent px-2 text-base outline-none placeholder:text-editor-menu-muted focus-visible:ring-2 focus-visible:ring-ring sm:text-sm";
const primary =
  "inline-flex h-8 items-center justify-center rounded-md bg-primary px-3 font-medium text-primary-foreground text-sm outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-ring aria-disabled:opacity-40";

const ALIGNS: { align: ImageAlign; label: string; icon: ReactNode }[] = [
  { align: "left", label: "Left", icon: <SFTextAlignleft aria-hidden size={14} /> },
  { align: "center", label: "Center", icon: <SFTextAligncenter aria-hidden size={14} /> },
  { align: "right", label: "Right", icon: <SFTextAlignright aria-hidden size={14} /> },
  { align: "full", label: "Full width", icon: <SFArrowLeftAndRight aria-hidden size={14} /> },
];

const SIZES: { share: number | null; label: string }[] = [
  { share: 0.25, label: "Small" },
  { share: 0.5, label: "Medium" },
  { share: 0.75, label: "Large" },
  { share: null, label: "Original size" },
];

/** An image selected whole, with nothing else open over it. */
const imageSelected = (state: EditorState) => {
  const image = selectedImage(state);
  return !!image && !image.inCaption && !!image.node.attrs.src && imagePicker(state) === null;
};

/** The text alternative: a field, or "decorative" for an image that adds nothing to the words around it. */
function AltField({ alt, onAltChange }: { alt: string | null; onAltChange: (alt: string | null) => void }) {
  const id = useId();
  const decorative = alt === "";
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${id}-alt`} className="font-medium text-xs">
        Alt text
      </label>
      <input
        id={`${id}-alt`}
        className={field}
        value={alt ?? ""}
        disabled={decorative}
        placeholder={decorative ? "Decorative image" : "Describe the image"}
        aria-describedby={`${id}-hint`}
        onChange={(e) => onAltChange(e.target.value || null)}
      />
      <p id={`${id}-hint`} className="text-editor-menu-muted text-xs leading-snug">
        What the image shows, for people who can't see it.
      </p>
      {/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI's Checkbox renders the input this labels. */}
      <label className="flex items-center gap-2 text-xs">
        <Checkbox.Root
          checked={decorative}
          onCheckedChange={(checked) => onAltChange(checked ? "" : null)}
          className="flex size-4 items-center justify-center rounded-[4px] border border-editor-menu-border outline-none focus-visible:ring-2 focus-visible:ring-ring data-checked:border-primary data-checked:bg-primary"
        >
          <Checkbox.Indicator>
            <SFCheckmark aria-hidden size={10} className="text-primary-foreground" />
          </Checkbox.Indicator>
        </Checkbox.Root>
        Decorative: screen readers skip it
      </label>
    </div>
  );
}

/**
 * The picker of an image block waiting for an image (or one being replaced): Upload or Link, then
 * alt text, under the block in a Base UI popover. Choosing needs alt text, or the image marked
 * decorative.
 */
export function ImagePicker({ className }: { className?: string }) {
  const picker = useImagePicker();
  const container = usePortalContainer();
  return (
    <Popover.Root
      open={picker.open}
      onOpenChange={(next, { reason }) => {
        if (!next) picker.close(reason === "escape-key");
      }}
    >
      <Popover.Portal container={container}>
        <Popover.Positioner anchor={picker.anchor} side="bottom" align="center" sideOffset={6} collisionPadding={8} className="z-50">
          <Popover.Popup
            aria-label={picker.replacing ? "Replace image" : "Add an image"}
            finalFocus={false}
            className={cn("w-[min(var(--available-width),33.75rem)] origin-(--transform-origin) p-0 text-sm", surface, className)}
          >
            {/* Remount per block, so a field never carries over to the next image. */}
            {picker.open && <PickerForm key={String(picker.replacing)} picker={picker} />}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function PickerForm({ picker }: { picker: ReturnType<typeof useImagePicker> }) {
  const [alt, setAlt] = useState<string | null>(picker.alt);
  const [url, setUrl] = useState("");
  const [tab, setTab] = useState<"upload" | "link">("upload");
  const file = useRef<HTMLInputElement>(null);
  // The link field takes focus as its tab opens; a stable ref, so it doesn't take it back on each keystroke.
  const focusOnMount = useCallback((input: HTMLInputElement | null) => input?.focus({ preventScroll: true }), []);
  const ready = alt !== null && (tab === "upload" || isEmbeddableURL(url));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    if (tab === "link") picker.embed(url, alt);
    else file.current?.click();
  };
  const tabClass =
    "relative h-7 rounded-md px-2 text-editor-menu-muted text-sm outline-none hover:bg-editor-toolbar-hover focus-visible:ring-2 focus-visible:ring-ring data-active:text-editor-menu-foreground";
  return (
    <Tabs.Root value={tab} onValueChange={(value) => setTab(value as "upload" | "link")}>
      <Tabs.List className="relative flex gap-1 border-editor-menu-border border-b px-2 py-1.5">
        <Tabs.Tab value="upload" className={tabClass}>
          Upload
        </Tabs.Tab>
        <Tabs.Tab value="link" className={tabClass}>
          Link
        </Tabs.Tab>
        <Tabs.Indicator className="absolute bottom-0 left-(--active-tab-left) h-0.5 w-(--active-tab-width) bg-editor-menu-foreground transition-[left,width] duration-150 ease-out" />
      </Tabs.List>
      <form className="flex flex-col gap-3 p-3" onSubmit={submit}>
        <Tabs.Panel value="upload" className="text-editor-menu-muted text-xs outline-none">
          An image from your device.
          <input
            ref={file}
            type="file"
            accept="image/*"
            tabIndex={-1}
            aria-hidden
            className="sr-only"
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              if (chosen) picker.upload(chosen, alt);
            }}
          />
        </Tabs.Panel>
        <Tabs.Panel value="link" className="outline-none">
          <input
            ref={focusOnMount}
            className={field}
            type="url"
            aria-label="Image link"
            placeholder="Paste the image link…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </Tabs.Panel>
        <AltField alt={alt} onAltChange={setAlt} />
        <button type="submit" aria-disabled={ready ? undefined : true} className={cn(primary, "w-full")}>
          {tab === "upload" ? "Choose file" : "Embed image"}
        </button>
      </form>
    </Tabs.Root>
  );
}

/** Edits the selected image's alt text, in a popover from the toolbar. */
function AltTextButton({ partProps }: { partProps: Record<string, string> }) {
  const toolbar = useImageToolbar();
  const container = usePortalContainer();
  const [open, setOpen] = useState(false);
  const [alt, setAlt] = useState<string | null>(toolbar.alt);
  const missing = toolbar.alt === null;
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setAlt(toolbar.alt);
      }}
    >
      <EditorTooltip label={missing ? "Add alt text" : "Alt text"}>
        <Toolbar.Button
          render={<Popover.Trigger />}
          aria-label={missing ? "Add alt text" : "Alt text"}
          className={cn(button, "font-semibold text-[11px] tracking-wide")}
        >
          ALT
          {missing && <span aria-hidden className="size-1.5 rounded-full bg-amber-500" />}
        </Toolbar.Button>
      </EditorTooltip>
      <Popover.Portal container={container}>
        <Popover.Positioner side="bottom" align="end" sideOffset={6} collisionPadding={8} className="z-50">
          <Popover.Popup {...partProps} aria-label="Alt text" className={cn("w-72 p-3 text-sm", surface)}>
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (alt === null) return;
                toolbar.setAlt(alt);
                setOpen(false);
              }}
            >
              <AltField alt={alt} onAltChange={setAlt} />
              <button type="submit" aria-disabled={alt === null ? true : undefined} className={cn(primary, "self-end")}>
                Save
              </button>
            </form>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * The toolbar of a selected image, in its top corner: alignment and size, caption (⌘⌥M), alt text,
 * replace and delete. Alt+F10 from the text moves focus into it; Escape goes back. A Base UI
 * toolbar, menu and popovers, styled by the --editor-menu-* and --editor-toolbar-* tokens.
 */
export function ImageToolbar({ className }: { className?: string }) {
  const toolbar = useImageToolbar();
  const { open, menuProps, partProps } = useBubbleMenu({ shouldShow: imageSelected });
  const container = usePortalContainer();
  const current = ALIGNS.find((a) => a.align === toolbar.align) ?? ALIGNS[1]!;
  return (
    <Popover.Root open={open && toolbar.open}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={toolbar.anchor}
          side="top"
          align="end"
          // Inside the image's top corner, 4px in.
          sideOffset={({ positioner }) => -positioner.height - 4}
          alignOffset={4}
          collisionAvoidance={{ side: "none", align: "shift", fallbackAxisSide: "none" }}
          className="z-40"
        >
          <Popover.Popup {...menuProps} initialFocus={false} finalFocus={false} role="presentation" className="font-editor outline-none">
            <Toolbar.Root
              aria-label="Image"
              className={cn(
                "flex items-center gap-0.5 rounded-md border border-editor-toolbar-border bg-editor-toolbar-background p-0.5 text-editor-menu-foreground shadow-editor-toolbar",
                className,
              )}
            >
              <EditorMenu>
                <EditorTooltip label="Alignment and size">
                  <Toolbar.Button render={<EditorMenuTrigger />} aria-label="Alignment and size" className={button}>
                    {current.icon}
                  </Toolbar.Button>
                </EditorTooltip>
                <EditorMenuContent {...partProps} align="end">
                  <EditorMenuRadioGroup value={toolbar.align} onValueChange={(value) => toolbar.setAlign(value as ImageAlign)}>
                    <EditorMenuLabel>Align</EditorMenuLabel>
                    {ALIGNS.map((a) => (
                      <EditorMenuRadioItem key={a.align} value={a.align} icon={a.icon}>
                        {a.label}
                      </EditorMenuRadioItem>
                    ))}
                  </EditorMenuRadioGroup>
                  <EditorMenuSeparator />
                  <EditorMenuGroup>
                    <EditorMenuLabel>Size</EditorMenuLabel>
                    {SIZES.map((s) => (
                      <EditorMenuItem key={s.label} onClick={() => toolbar.setSize(s.share)}>
                        {s.label}
                      </EditorMenuItem>
                    ))}
                  </EditorMenuGroup>
                </EditorMenuContent>
              </EditorMenu>
              <EditorTooltip label="Caption" keys={["⌘", "⌥", "M"]}>
                <Toolbar.Button aria-label="Caption" aria-pressed={toolbar.caption} className={button} onClick={toolbar.toggleCaption}>
                  <SFTextBelowPhoto aria-hidden size={14} />
                </Toolbar.Button>
              </EditorTooltip>
              <AltTextButton partProps={partProps} />
              <EditorTooltip label="Replace">
                <Toolbar.Button aria-label="Replace" className={button} onClick={toolbar.replace}>
                  <SFArrowClockwise aria-hidden size={14} />
                </Toolbar.Button>
              </EditorTooltip>
              <EditorTooltip label="Delete">
                <Toolbar.Button aria-label="Delete" className={button} onClick={toolbar.remove}>
                  <SFTrash aria-hidden size={14} />
                </Toolbar.Button>
              </EditorTooltip>
            </Toolbar.Root>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Everything an image needs around it: the toolbar of a selected one, and the picker of one waiting. Needs `defineImage()` and `defineImageViews()`. */
export function ImageControls() {
  return (
    <>
      <ImageToolbar />
      <ImagePicker />
    </>
  );
}
