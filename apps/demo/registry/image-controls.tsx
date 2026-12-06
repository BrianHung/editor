"use client";

import { Checkbox } from "@base-ui/react/checkbox";
import { Popover } from "@base-ui/react/popover";
import { Toolbar } from "@base-ui/react/toolbar";
import { isEmbeddableURL } from "@editor-components/image";
import { type UseImagePicker, type UseImageToolbar, useImagePicker, useImageToolbar } from "@editor-components/image/react";
import { usePortalContainer } from "@editor-components/react";
import { useId, useState } from "react";
import {
  MediaAlignMenu,
  MediaCaptionButton,
  MediaDeleteButton,
  MediaLinkForm,
  MediaPicker,
  MediaReplaceButton,
  MediaToolbar,
  MediaUploadButton,
  MediaViewOriginal,
  mediaButton,
  mediaField,
  mediaPrimary,
  mediaSurface,
} from "@/components/ui/media-controls";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { cn } from "@/lib/utils";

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
        className={mediaField}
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
            <EditorIcons.check className="size-2.5 text-primary-foreground" />
          </Checkbox.Indicator>
        </Checkbox.Root>
        Decorative: screen readers skip it
      </label>
    </div>
  );
}

/**
 * The picker of an image block waiting for an image (or one being replaced), flush under it: Upload
 * or Link, each asking for alt text, or the image marked decorative.
 */
export function ImagePicker({ className }: { className?: string }) {
  const picker = useImagePicker();
  return (
    <MediaPicker
      picker={picker}
      label={picker.replacing ? "Replace image" : "Add an image"}
      width={540}
      className={className}
      tabs={[
        { value: "upload", label: "Upload", content: <UploadPanel picker={picker} /> },
        { value: "link", label: "Link", content: <LinkPanel picker={picker} /> },
      ]}
    />
  );
}

function UploadPanel({ picker }: { picker: UseImagePicker }) {
  const [alt, setAlt] = useState<string | null>(picker.alt);
  return (
    <div className="flex flex-col gap-3">
      <AltField alt={alt} onAltChange={setAlt} />
      <MediaUploadButton accept="image/*" label="Upload file" disabled={alt === null} onFile={(file) => picker.upload(file, { alt })} />
    </div>
  );
}

function LinkPanel({ picker }: { picker: UseImagePicker }) {
  const [alt, setAlt] = useState<string | null>(picker.alt);
  return (
    <MediaLinkForm
      placeholder="Paste the image link…"
      submitLabel="Embed image"
      hint="Works with any image from the web."
      error="Paste a link that starts with https://."
      onSubmit={(url) => alt !== null && isEmbeddableURL(url) && picker.submit(url, { alt })}
    >
      <AltField alt={alt} onAltChange={setAlt} />
    </MediaLinkForm>
  );
}

/** Edits the selected image's alt text, in a popover from the toolbar. */
function AltTextButton({ toolbar }: { toolbar: UseImageToolbar }) {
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
          className={cn(mediaButton, "font-semibold text-[11px] tracking-wide")}
        >
          ALT
          {missing && <span aria-hidden className="size-1.5 rounded-full bg-amber-500" />}
        </Toolbar.Button>
      </EditorTooltip>
      <Popover.Portal container={container}>
        <Popover.Positioner side="bottom" align="end" sideOffset={6} collisionPadding={8} className="z-50">
          <Popover.Popup data-bubble-menu="" aria-label="Alt text" className={cn("w-72 p-3 text-sm", mediaSurface)}>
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
              <button type="submit" aria-disabled={alt === null ? true : undefined} className={cn(mediaPrimary, "self-end")}>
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
 * The toolbar of an image, in its top corner while the pointer is on it or it is selected:
 * alignment and size, caption (⌘⌥M), alt text, the original, replace and delete. Media Controls'
 * parts, on Base UI.
 */
export function ImageToolbar({ className }: { className?: string }) {
  const toolbar = useImageToolbar();
  return (
    <MediaToolbar toolbar={toolbar} label="Image" className={className}>
      <MediaAlignMenu toolbar={toolbar} sizes />
      <MediaCaptionButton toolbar={toolbar} />
      <AltTextButton toolbar={toolbar} />
      <MediaViewOriginal href={toolbar.src} />
      <MediaReplaceButton toolbar={toolbar} />
      <MediaDeleteButton toolbar={toolbar} />
    </MediaToolbar>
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
