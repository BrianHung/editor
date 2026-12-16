"use client";

import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import { pageFonts, type PageFont } from "@editor-components/page";
import { PageHeader as Header, isImageIcon, type UsePageHeader, usePageAttrs, usePageHeader } from "@editor-components/page/react";
import { usePortalContainer } from "@editor-components/react";
import { type ReactNode, useState } from "react";
import { EditorIcons } from "@/components/ui/editor-icons";
import {
  EditorMenu,
  EditorMenuCheckboxItem,
  EditorMenuContent,
  EditorMenuGroup,
  EditorMenuLabel,
  EditorMenuRadioGroup,
  EditorMenuTrigger,
} from "@/components/ui/editor-menu";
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

/** What Add icon picks from. */
const ICONS = ["🚀", "📓", "🗺️", "📚", "🎨", "🧭", "🌱", "⭐️", "🧪", "🏔️", "🎯", "💡"];
const pick = <T,>(items: readonly T[]): T | undefined => items[Math.floor(Math.random() * items.length)];

const isImageURL = (url: string) => /^(https?:\/\/\S+|data:image\/\S+|\/\S*)$/.test(url.trim());

/** The header's buttons: Add icon, Add cover, and the cover's own, in --editor-page-action-foreground over --editor-page-action-hover. */
const headerButton =
  "inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2 font-editor text-[14px] text-[var(--editor-page-action-foreground,var(--editor-muted))] outline-none transition-colors duration-100 hover:bg-[var(--editor-page-action-hover,var(--editor-menu-hover))] focus-visible:editor-focus-ring data-popup-open:bg-[var(--editor-page-action-hover,var(--editor-menu-hover))]";
const coverButton =
  "inline-flex h-6 items-center rounded-[4px] px-1.5 font-editor text-[14px] text-editor-menu-muted outline-none hover:bg-editor-menu-hover focus-visible:editor-focus-ring data-popup-open:bg-editor-menu-hover";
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
function CoverPicker({ covers, trigger }: { covers: PageCover[]; trigger: ReactNode }) {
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
function IconPicker({ trigger }: { trigger: ReactNode }) {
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

/** The cover across the page, with Change cover and Reposition while the pointer is on it. */
function Cover({ page, covers }: { page: UsePageHeader; covers: PageCover[] }) {
  if (!page.cover) return null;
  return (
    <div data-layout="full" data-slot="page-header-cover" className="group/cover relative h-(--editor-page-cover-height) overflow-hidden">
      <Header.Cover
        className="block size-full select-none outline-none data-repositioning:cursor-move"
        data-repositioning={page.repositioning ? "" : undefined}
      />
      {page.repositioning && (
        <span className="-translate-1/2 pointer-events-none absolute top-1/2 left-1/2 rounded-[4px] bg-black/40 px-3 py-1 font-editor text-[14px] text-white">
          Drag image to reposition
        </span>
      )}
      {page.editable && (
        <div
          className={cn(
            "absolute end-3 top-3 flex gap-0.5 rounded-[6px] bg-editor-menu-background p-0.5 shadow-editor-menu",
            !page.repositioning &&
              "opacity-0 transition-opacity duration-150 focus-within:opacity-100 group-hover/cover:opacity-100 has-data-popup-open:opacity-100",
          )}
        >
          {page.repositioning ? (
            <>
              <button type="button" className={coverButton} onClick={page.savePosition}>
                Save position
              </button>
              <button type="button" className={coverButton} onClick={page.cancelReposition}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <CoverPicker
                covers={covers}
                trigger={
                  <Popover.Trigger aria-label="Change cover" className={coverButton}>
                    Change
                  </Popover.Trigger>
                }
              />
              <button type="button" className={coverButton} onClick={page.reposition}>
                Reposition
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Props for `PageHeader`. */
export interface PageHeaderProps {
  /** The covers the gallery offers, and Add cover picks from. Default `pageCovers`. */
  covers?: PageCover[] | undefined;
  className?: string | undefined;
}

/**
 * A page's header, above its title: a cover across the page (Change cover, Reposition), the icon over
 * its lower edge (a picker of emoji or an image link), and Add icon and Add cover while the pointer
 * is on the header or the title. Put it inside `Editor.Root`, just before `Editor.Content`, with
 * `definePageAttrs()` and `definePageTitle()` in the editor. Sized by the --editor-page-cover-height,
 * --editor-page-icon-size and --editor-page-icon-overlap (how far it sits over the cover) tokens, and
 * without a cover, --editor-page-header-padding above the buttons and --editor-page-icon-padding above an icon.
 */
export function PageHeader({ covers = pageCovers, className }: PageHeaderProps) {
  const page = usePageHeader();
  return (
    <Header.Root value={page} className={cn("group/page-header", className)}>
      <Cover page={page} covers={covers} />
      <HeaderBody page={page} covers={covers} />
    </Header.Root>
  );
}

function HeaderBody({ page, covers }: { page: UsePageHeader; covers: PageCover[] }) {
  const icon = page.icon;
  return (
    <div
      className={cn(
        "flex flex-col items-start",
        !page.cover && (icon ? "pt-[var(--editor-page-icon-padding,var(--editor-page-header-padding))]" : "pt-(--editor-page-header-padding)"),
      )}
    >
      {icon && (
        <div
          data-slot="page-header-icon"
          className={cn(
            "relative z-[1] ms-(--editor-page-icon-inset,0px)",
            page.cover && "-mt-[var(--editor-page-icon-overlap,calc(var(--editor-page-icon-size)*0.54))]",
          )}
        >
          {page.editable ? (
            <IconPicker
              trigger={
                <Popover.Trigger
                  aria-label="Change icon"
                  className="flex size-(--editor-page-icon-size) items-center justify-center rounded-[4px] outline-none transition-colors duration-100 hover:bg-editor-menu-hover focus-visible:editor-focus-ring data-popup-open:bg-editor-menu-hover"
                >
                  <PageIconGlyph icon={icon} />
                </Popover.Trigger>
              }
            />
          ) : (
            <span className="flex size-(--editor-page-icon-size) items-center justify-center">
              <PageIconGlyph icon={icon} />
            </span>
          )}
        </div>
      )}
      {/* The row keeps its room when it has nothing to offer, so the title doesn't move as the icon and cover come and go. */}
      <div
        data-slot="page-header-actions"
        className={cn(
          "ms-(--editor-page-actions-inset,0px) flex h-7 opacity-0 transition-opacity duration-100 focus-within:opacity-100 group-hover/page-header:opacity-100 group-[:has(+*>[data-node=title]:hover)]/page-header:opacity-100",
          icon ? "mt-2" : page.cover ? "mt-4" : "",
          "mb-1",
        )}
      >
        {page.editable && !icon && (
          <button type="button" className={headerButton} onClick={() => page.set({ icon: pick(ICONS) ?? null })}>
            <EditorIcons.emoji aria-hidden className="size-4" />
            Add icon
          </button>
        )}
        {page.editable && !page.cover && (
          <button type="button" className={headerButton} onClick={() => page.set({ cover: pick(covers)?.url ?? null, coverPosition: 50 })}>
            <EditorIcons.image aria-hidden className="size-4" />
            Add cover
          </button>
        )}
      </div>
    </div>
  );
}

function PageIconGlyph({ icon }: { icon: string }) {
  return (
    <Header.Icon
      className={cn(
        "flex size-full items-center justify-center leading-none",
        isImageIcon(icon) ? "overflow-hidden rounded-[4px]" : "text-[calc(var(--editor-page-icon-size)*0.82)]",
      )}
    />
  );
}

const FONT_LABELS: Record<PageFont, string> = { default: "Default", serif: "Serif", mono: "Mono" };
const FONT_FAMILIES: Record<PageFont, string> = {
  default: "var(--editor-font)",
  serif: "var(--editor-page-font-serif)",
  mono: "var(--editor-page-font-mono, var(--editor-font-mono))",
};

/**
 * A page menu's appearance settings: the typeface (Default, Serif, Mono, each shown in its face),
 * Small text and Full width. Put them in an `EditorMenuContent`; they read and set the page's
 * settings in the editor around it.
 */
export function PageAppearanceItems() {
  const page = usePageAttrs();
  return (
    <>
      <EditorMenuGroup>
        <EditorMenuLabel>Style</EditorMenuLabel>
        <EditorMenuRadioGroup value={page.font} onValueChange={(font: PageFont) => page.set({ font })} className="grid grid-cols-3 gap-1 px-1 pb-1">
          {pageFonts.map((font) => (
            <Menu.RadioItem
              key={font}
              value={font}
              closeOnClick={false}
              className="flex h-16 cursor-default flex-col items-center justify-center rounded-editor-menu-item text-editor-menu-muted outline-none data-checked:text-editor-accent data-highlighted:bg-editor-menu-highlight"
            >
              <span aria-hidden className="text-[22px] leading-none" style={{ fontFamily: FONT_FAMILIES[font] }}>
                Ag
              </span>
              <span className="mt-1 text-[12px]">{FONT_LABELS[font]}</span>
            </Menu.RadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuGroup>
      <EditorMenuGroup>
        <EditorMenuCheckboxItem
          indicator="switch"
          icon={<EditorIcons.text className="size-4" />}
          checked={page.smallText}
          onCheckedChange={(smallText) => page.set({ smallText })}
        >
          Small text
        </EditorMenuCheckboxItem>
        <EditorMenuCheckboxItem
          indicator="switch"
          icon={<EditorIcons.fullWidth className="size-4" />}
          checked={page.fullWidth}
          onCheckedChange={(fullWidth) => page.set({ fullWidth })}
        >
          Full width
        </EditorMenuCheckboxItem>
      </EditorMenuGroup>
    </>
  );
}

/** A ⋯ button with the page's appearance settings in a menu. Put it inside `Editor.Root`. */
export function PageSettingsMenu({ className }: { className?: string | undefined }) {
  return (
    <EditorMenu>
      <EditorMenuTrigger
        aria-label="Page settings"
        className={cn(
          "flex size-7 items-center justify-center rounded-[6px] text-editor-muted outline-none hover:bg-editor-menu-hover focus-visible:editor-focus-ring",
          className,
        )}
      >
        <EditorIcons.more aria-hidden className="size-4" />
      </EditorMenuTrigger>
      <EditorMenuContent align="end" className="w-[265px]">
        <PageAppearanceItems />
      </EditorMenuContent>
    </EditorMenu>
  );
}
