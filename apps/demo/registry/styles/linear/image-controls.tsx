// linear's copy of registry/image-controls.tsx, written by `npm run build:styles` from it and registry/styles/linear.ts: edit those.
"use client";

import { useEditorView, usePhrase, usePopup } from "@editor-components/react";
import { mediaBlock } from "@editor-components/media";
import { Toolbar } from "@base-ui/react/toolbar";
import { type UseMediaToolbar, useMediaToolbar } from "@editor-components/media/react";
import { type ComponentProps, useId, useState } from "react";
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
  mediaPickerActions,
} from "@/registry/styles/linear/media-controls";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EditorTooltip } from "@/registry/styles/linear/editor-tooltip";
import { Input } from "@/components/ui/input";
import { EditorPopoverContent } from "@/components/ui/editor-popover";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** The text alternative: a field, or "decorative" for an image that adds nothing to the words around it. */
function AltField({ alt, onAltChange }: { alt: string | null; onAltChange: (alt: string | null) => void }) {
  const id = useId();
  const say = usePhrase();
  const decorative = alt === "";
  return (
    <div data-slot="image-controls-alt-field" className="flex flex-col gap-1.5">
      <label htmlFor={`${id}-alt`} className="font-medium text-xs">
        {say("Alt text")}
      </label>
      <Input
        id={`${id}-alt`}
        className={mediaField}
        value={alt ?? ""}
        disabled={decorative}
        placeholder={say(decorative ? "Decorative image" : "Describe the image")}
        aria-describedby={`${id}-hint`}
        onChange={(e) => onAltChange(e.target.value || null)}
      />
      <p id={`${id}-hint`} className="text-xs leading-snug text-foreground/77.5 dark:text-foreground/62 cn-image-controls-alt-field">
        {say("What the image shows, for people who can't see it.")}
      </p>
      {/* biome-ignore lint/a11y/noLabelWithoutControl: your Checkbox renders the input this labels. */}
      <label className="flex items-center gap-2 text-xs">
        <Checkbox
          checked={decorative}
          onCheckedChange={(checked) => onAltChange(checked ? "" : null)}
          className="dark:bg-transparent border-popover-foreground/12 cn-image-controls-checkbox"
        />
        {say("Decorative: screen readers skip it")}
      </label>
    </div>
  );
}

/**
 * The picker of an image block waiting for an image (or one being replaced), flush under it: Upload
 * or Link. Alt text is the image's own, from its toolbar once it is in.
 */
export function ImagePicker({ className, ...props }: Omit<ComponentProps<typeof MediaPicker>, "picker" | "label" | "tabs" | "width">) {
  const picker = usePopup(mediaBlock.picker("image"));
  const { submit, upload } = mediaPickerActions(useEditorView(), picker, { alt: picker.target?.alt });
  const say = usePhrase();
  return (
    <MediaPicker
      picker={picker}
      label={say(picker.target?.replacing ? "Replace image" : "Add an image")}
      width={540}
      data-slot="image-controls-picker"
      className={className}
      {...props}
      tabs={[
        {
          value: "upload",
          label: say("Upload"),
          content: <MediaUploadButton accept="image/*" label={say("Upload file")} onFile={upload} />,
        },
        {
          value: "link",
          label: say("Link"),
          content: (
            <MediaLinkForm
              placeholder={say("Paste the image link…")}
              submitLabel={say("Embed image")}
              hint={say("Works with any image from the web")}
              error={say("Paste a link that starts with https://.")}
              onSubmit={submit}
            />
          ),
        },
      ]}
    />
  );
}

/** Edits the selected image's alt text, in a popover from the toolbar. */
function AltTextButton({ toolbar }: { toolbar: UseMediaToolbar }) {
  const [open, setOpen] = useState(false);
  const [alt, setAlt] = useState<string | null>(toolbar.alt);
  const missing = toolbar.alt === null;
  const say = usePhrase();
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setAlt(toolbar.alt);
      }}
    >
      <EditorTooltip label={say(missing ? "Add alt text" : "Alt text")}>
        <Toolbar.Button
          render={<PopoverTrigger render={<Button variant="ghost" />} />}
          aria-label={say(missing ? "Add alt text" : "Alt text")}
          className={cn(mediaButton, "font-semibold text-xs tracking-wide")}
        >
          ALT
          {missing && <span aria-hidden className="size-1.5 rounded-full bg-amber-500" />}
        </Toolbar.Button>
      </EditorTooltip>
      <EditorPopoverContent
        side="bottom"
        align="end"
        sideOffset={6}
        collisionPadding={8}
        data-slot="image-controls-alt-text"
        aria-label={say("Alt text")}
        className={cn("block w-72 gap-0 p-3 text-sm", mediaSurface)}
      >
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
          <Button type="submit" aria-disabled={alt === null ? true : undefined} className={cn(mediaPrimary, "self-end")}>
            {say("Save")}
          </Button>
        </form>
      </EditorPopoverContent>
    </Popover>
  );
}

/**
 * The toolbar of an image, in its top corner while the pointer is on it or it is selected:
 * alignment and size, caption (⌘⌥M), alt text, the original, replace and delete. Media Controls'
 * parts, on Base UI.
 * With `breakout`, its placements include Wide and Full width (its `layout`), for a page with room past its text column.
 */
export function ImageToolbar({
  className,
  breakout = false,
  ...props
}: Omit<ComponentProps<typeof MediaToolbar>, "toolbar" | "label" | "children"> & {
  /** With Wide and Full width among its placements, past the text column: for a page with room. */
  breakout?: boolean | undefined;
}) {
  const toolbar = useMediaToolbar("image");
  const say = usePhrase();
  return (
    <MediaToolbar toolbar={toolbar} label={say("Image")} className={className} data-slot="image-controls-toolbar" {...props}>
      <MediaAlignMenu toolbar={toolbar} sizes breakout={breakout} />
      <MediaCaptionButton toolbar={toolbar} />
      <AltTextButton toolbar={toolbar} />
      <MediaViewOriginal href={toolbar.src} />
      <MediaReplaceButton toolbar={toolbar} />
      <MediaDeleteButton toolbar={toolbar} />
    </MediaToolbar>
  );
}

/** Everything an image needs around it: the toolbar of a selected one, and the picker of one waiting. Needs `image()` from `@editor-components/media/react`. */
export function ImageControls({
  breakout = false,
}: {
  /** With Wide and Full width among its placements, past the text column: for a page with room. */
  breakout?: boolean | undefined;
} = {}) {
  return (
    <>
      <ImageToolbar breakout={breakout} />
      <ImagePicker />
    </>
  );
}
