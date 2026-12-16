"use client";

import { Popover } from "@base-ui/react/popover";
import { usePageAttrs } from "@editor-components/page/react";
import { usePortalContainer } from "@editor-components/react";
import { type ReactNode, useState } from "react";
import { EmojiPickerPanel } from "@/components/ui/emoji-picker";
import { MediaLinkForm, MediaPickerTabs, mediaSurface } from "@/components/ui/media-controls";
import { cn } from "@/lib/utils";

/** A cover the gallery offers: its name, and the image's URL. */
export interface PageCover {
  label: string;
  url: string;
}

/** A soft gradient as an SVG image, so the gallery needs nothing from the network. */
const gradient = (label: string, from: string, to: string, angle = 0): PageCover => ({
  label,
  url: `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="600"><defs><linearGradient id="g" gradientTransform="rotate(${angle} .5 .5)"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="1500" height="600" fill="url(#g)"/></svg>`,
  )}`,
});

/** The gallery's covers when `PageHeader` is given none. */
export const pageCovers: PageCover[] = [
  gradient("Dawn", "#fbd3e9", "#bb377d", 20),
  gradient("Lagoon", "#a8edea", "#2a7b9b", 0),
  gradient("Meadow", "#d4fc79", "#3a8f5c", 30),
  gradient("Dusk", "#fdc830", "#f37335", 10),
  gradient("Slate", "#e0e4ea", "#5b6b82", 0),
  gradient("Ink", "#4b5563", "#111827", 45),
  gradient("Lilac", "#e0c3fc", "#8ec5fc", 0),
  gradient("Clay", "#f6d6bd", "#b0705a", 20),
];

const isImageURL = (url: string) => /^(https?:\/\/\S+|data:image\/\S+|\/\S*)$/.test(url.trim());
const removeButton = "h-7 rounded-[6px] px-2 text-editor-menu-muted text-sm outline-none hover:bg-editor-menu-hover focus-visible:editor-focus-ring";

function HeaderPopover({ trigger, label, children }: { trigger: ReactNode; label: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const container = usePortalContainer();
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      {trigger}
      <Popover.Portal container={container}>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} collisionPadding={8} className="z-50">
          <Popover.Popup aria-label={label} className={cn("origin-(--transform-origin) overflow-hidden p-0 font-editor text-sm", mediaSurface)}>
            {open && children(() => setOpen(false))}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The cover's picker: a gallery, a link to an image, and Remove. */
export function CoverPicker({ covers, trigger }: { covers: PageCover[]; trigger: ReactNode }) {
  const page = usePageAttrs();
  return (
    <HeaderPopover label="Cover" trigger={trigger}>
      {(close) => (
        <div className="w-[min(var(--available-width),540px)]">
          <MediaPickerTabs
            actions={
              <button
                type="button"
                className={removeButton}
                onClick={() => {
                  page.set({ cover: null });
                  close();
                }}
              >
                Remove
              </button>
            }
            tabs={[
              {
                value: "gallery",
                label: "Gallery",
                content: (
                  <div className="grid grid-cols-4 gap-2">
                    {covers.map((cover) => (
                      <button
                        key={cover.url}
                        type="button"
                        aria-label={cover.label}
                        aria-pressed={page.cover === cover.url}
                        className="h-16 overflow-hidden rounded-[4px] outline-none ring-editor-accent hover:opacity-85 focus-visible:ring-2 aria-pressed:ring-2"
                        onClick={() => {
                          page.set({ cover: cover.url, coverPosition: 50 });
                          close();
                        }}
                      >
                        <img src={cover.url} alt="" className="size-full object-cover" />
                      </button>
                    ))}
                  </div>
                ),
              },
              {
                value: "link",
                label: "Link",
                content: (
                  <MediaLinkForm
                    placeholder="Paste an image link…"
                    submitLabel="Submit"
                    hint="Works with any image from the web."
                    error="That isn't an image link."
                    onSubmit={(url) => {
                      if (!isImageURL(url)) return false;
                      page.set({ cover: url.trim(), coverPosition: 50 });
                      close();
                      return true;
                    }}
                  />
                ),
              },
            ]}
          />
        </div>
      )}
    </HeaderPopover>
  );
}

/** The icon's picker: emoji, a link to an image, and Remove. */
export function IconPicker({ trigger }: { trigger: ReactNode }) {
  const page = usePageAttrs();
  return (
    <HeaderPopover label="Icon" trigger={trigger}>
      {(close) => (
        <div className="w-[min(var(--available-width),20rem)]">
          <MediaPickerTabs
            actions={
              <button
                type="button"
                className={removeButton}
                onClick={() => {
                  page.set({ icon: null });
                  close();
                }}
              >
                Remove
              </button>
            }
            tabs={[
              {
                value: "emoji",
                label: "Emoji",
                content: (
                  <EmojiPickerPanel
                    className="-m-(--editor-media-picker-padding) w-auto"
                    onSelect={(selection) => {
                      page.set({ icon: selection.emoji });
                      close();
                    }}
                  />
                ),
              },
              {
                value: "link",
                label: "Link",
                content: (
                  <MediaLinkForm
                    placeholder="Paste an image link…"
                    submitLabel="Submit"
                    error="That isn't an image link."
                    onSubmit={(url) => {
                      if (!isImageURL(url)) return false;
                      page.set({ icon: url.trim() });
                      close();
                      return true;
                    }}
                  />
                ),
              },
            ]}
          />
        </div>
      )}
    </HeaderPopover>
  );
}
