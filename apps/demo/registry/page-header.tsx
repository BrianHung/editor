"use client";

import { Popover } from "@base-ui/react/popover";
import { PageHeader as Header, isImageIcon, type UsePageHeader, usePageHeader } from "@editor-components/page/react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";
import { CoverPicker, IconPicker, type PageCover, pageCovers } from "./page-header-pickers";

export { type PageCover, pageCovers } from "./page-header-pickers";
export { PageAppearanceItems, PageSettingsMenu } from "./page-settings-menu";

/** What Add icon picks from. */
const ICONS = ["🚀", "📓", "🗺️", "📚", "🎨", "🧭", "🌱", "⭐️", "🧪", "🏔️", "🎯", "💡"];
const pick = <T,>(items: readonly T[]): T | undefined => items[Math.floor(Math.random() * items.length)];

/** The header's buttons: Add icon, Add cover, and the cover's own, in --editor-page-action-foreground over --editor-page-action-hover. */
const headerButton =
  "inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2 font-editor text-[14px] text-[var(--editor-page-action-foreground,var(--editor-muted))] outline-none transition-colors duration-100 hover:bg-[var(--editor-page-action-hover,var(--editor-menu-hover))] focus-visible:editor-focus-ring data-popup-open:bg-[var(--editor-page-action-hover,var(--editor-menu-hover))]";
const coverButton =
  "inline-flex h-6 items-center rounded-[4px] px-1.5 font-editor text-[14px] text-editor-menu-muted outline-none hover:bg-editor-menu-hover focus-visible:editor-focus-ring data-popup-open:bg-editor-menu-hover";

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
