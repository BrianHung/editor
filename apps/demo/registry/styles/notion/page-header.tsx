// notion's copy of registry/page-header.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
"use client";

import { useEditorState, useEditorView, usePhrase } from "@editor-components/react";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { type PageAttrs, type PageFont, pageAttrs, pageAttrsOf } from "@editor-components/page";
import { PageHeader as Header, isImageIcon, type UsePageHeader, usePageHeader } from "@editor-components/page/react";
import { type ComponentProps, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  EditorMenu,
  EditorMenuCheckboxItem,
  EditorMenuContent,
  EditorMenuGroup,
  EditorMenuLabel,
  EditorMenuRadioGroup,
  EditorMenuTrigger,
} from "@/registry/styles/notion/editor-menu";
import { EditorIcons } from "@/lib/editor-icons";
import { EmojiPickerPanel } from "@/registry/styles/notion/emoji-picker";
import { MediaLinkForm, MediaPickerTabs, mediaSurface } from "@/registry/styles/notion/media-controls";
import { EditorPopoverContent, type EditorPopoverContentProps } from "@/components/ui/editor-popover";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** The page's settings, and a way to change them in one undoable step that leaves focus where it is (in a picker or a menu). */
function usePageSettings() {
  const view = useEditorView();
  const set = (attrs: Partial<PageAttrs>) => !!view && pageAttrs.set(attrs)(view.state, view.dispatch);
  return [useEditorState(pageAttrsOf), set] as const;
}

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
/** A quiet ghost button over your shadcn `Button`: in `--muted-foreground`, filled `--accent` under the pointer. */
const quietButton =
  "border-0 font-normal hover:bg-accent dark:hover:bg-accent aria-expanded:bg-accent text-foreground/68 dark:text-foreground/59 hover:text-foreground/68 dark:hover:text-foreground/59 aria-expanded:text-foreground/68 dark:aria-expanded:text-foreground/59 cn-page-header-quiet";
const removeButton = cn(quietButton, "h-7 px-2 text-sm rounded-[6px] cn-page-header-remove");

/** Props for a header picker: its popup's, but its content. */
type PickerProps = Omit<EditorPopoverContentProps, "children">;

function HeaderPopover({
  trigger,
  label,
  children,
  className,
  ...props
}: PickerProps & { trigger: ReactNode; label: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      {trigger}
      <EditorPopoverContent
        side="bottom"
        align="start"
        sideOffset={6}
        collisionPadding={8}
        data-slot="page-header-popover"
        aria-label={label}
        className={cn("block w-auto origin-(--transform-origin) gap-0 overflow-hidden p-0 font-sans text-sm", mediaSurface, className)}
        {...props}
      >
        {open && children(() => setOpen(false))}
      </EditorPopoverContent>
    </Popover>
  );
}

/** The cover's picker: a gallery, a link to an image, and Remove. */
export function CoverPicker({
  covers,
  trigger,
  className,
  ...props
}: PickerProps & {
  /** The covers offered. */
  covers: PageCover[];
  /** The button that opens it. */
  trigger: ReactNode;
}) {
  const [page, set] = usePageSettings();
  const say = usePhrase();
  return (
    <HeaderPopover data-slot="page-header-cover-picker" label={say("Cover")} trigger={trigger} className={className} {...props}>
      {(close) => (
        <div className="w-[min(var(--available-width),--spacing(135))]">
          <MediaPickerTabs
            actions={
              <Button
                variant="ghost"
                className={removeButton}
                onClick={() => {
                  set({ cover: null });
                  close();
                }}
              >
                {say("Remove")}
              </Button>
            }
            tabs={[
              {
                value: "gallery",
                label: say("Gallery"),
                content: (
                  <div className="grid grid-cols-4 gap-2">
                    {covers.map((cover) => (
                      <button
                        key={cover.url}
                        data-slot="page-header-cover-option"
                        type="button"
                        aria-label={say(cover.label)}
                        aria-pressed={page.cover === cover.url}
                        className="h-16 overflow-hidden outline-none ring-primary hover:opacity-85 focus-visible:ring-2 aria-pressed:ring-2 rounded-[6px]"
                        onClick={() => {
                          set({ cover: cover.url, coverPosition: 50 });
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
                label: say("Link"),
                content: (
                  <MediaLinkForm
                    placeholder={say("Paste an image link…")}
                    submitLabel={say("Submit")}
                    hint={say("Works with any image from the web.")}
                    error={say("That isn't an image link.")}
                    onSubmit={(url) => {
                      if (!isImageURL(url)) return false;
                      set({ cover: url.trim(), coverPosition: 50 });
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
export function IconPicker({
  trigger,
  className,
  ...props
}: PickerProps & {
  /** The button that opens it. */
  trigger: ReactNode;
}) {
  const [, set] = usePageSettings();
  const say = usePhrase();
  return (
    <HeaderPopover data-slot="page-header-icon-picker" label={say("Icon")} trigger={trigger} className={className} {...props}>
      {(close) => (
        <div className="w-[min(var(--available-width),20rem)]">
          <MediaPickerTabs
            actions={
              <Button
                variant="ghost"
                className={removeButton}
                onClick={() => {
                  set({ icon: null });
                  close();
                }}
              >
                {say("Remove")}
              </Button>
            }
            tabs={[
              {
                value: "emoji",
                label: say("Emoji"),
                content: (
                  <EmojiPickerPanel
                    className="w-auto m-[calc(12px_8px_8px_*_-1)] cn-page-header-emoji-picker-panel"
                    onSelect={(selection) => {
                      set({ icon: selection.emoji });
                      close();
                    }}
                  />
                ),
              },
              {
                value: "link",
                label: say("Link"),
                content: (
                  <MediaLinkForm
                    placeholder={say("Paste an image link…")}
                    submitLabel={say("Submit")}
                    error={say("That isn't an image link.")}
                    onSubmit={(url) => {
                      if (!isImageURL(url)) return false;
                      set({ icon: url.trim() });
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

/** What Add icon picks from. */
const ICONS = ["🚀", "📓", "🗺️", "📚", "🎨", "🧭", "🌱", "⭐️", "🧪", "🏔️", "🎯", "💡"];
const pick = <T,>(items: readonly T[]): T | undefined => items[Math.floor(Math.random() * items.length)];

/** Add icon and Add cover over your ghost `Button`: `--muted-foreground`, filled `--accent` under the pointer. */
const headerButton =
  "h-7 gap-1.5 border-0 px-2 font-sans font-normal transition-colors duration-100 hover:bg-accent dark:hover:bg-accent rounded-[6px] text-foreground/45.5 hover:text-foreground/45.5 cn-page-header";
/** The cover's own buttons: Change, Reposition. */
const coverButton = cn(quietButton, "h-6 px-1.5 font-sans rounded-[6px] cn-page-header-cover");

/** The cover across the page, with Change cover and Reposition while the pointer is on it. */
function Cover({ page, covers }: { page: UsePageHeader; covers: PageCover[] }) {
  const say = usePhrase();
  if (!page.cover) return null;
  return (
    <div data-layout="full" data-slot="page-header-cover" className="group/cover relative overflow-hidden h-[min(30vh,_280px)]">
      <Header.Cover
        className="block size-full select-none outline-none data-repositioning:cursor-move"
        data-repositioning={page.repositioning ? "" : undefined}
      />
      {page.repositioning && (
        <span className="-translate-1/2 pointer-events-none absolute top-1/2 left-1/2 bg-black/40 px-3 py-1 font-sans text-sm text-white rounded-[6px] cn-page-header-cover-menu-item">
          {say("Drag image to reposition")}
        </span>
      )}
      {page.editable && (
        <div
          data-slot="page-header-cover-actions"
          className={cn(
            "absolute end-3 top-3 flex gap-0.5 bg-popover p-0.5 rounded-[10px] shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)]",
            !page.repositioning &&
              "opacity-0 transition-opacity duration-150 focus-within:opacity-100 group-hover/cover:opacity-100 has-data-popup-open:opacity-100",
          )}
        >
          {page.repositioning ? (
            <>
              <Button variant="ghost" className={coverButton} onClick={page.savePosition}>
                {say("Save position")}
              </Button>
              <Button variant="ghost" className={coverButton} onClick={page.cancelReposition}>
                {say("Cancel")}
              </Button>
            </>
          ) : (
            <>
              <CoverPicker
                covers={covers}
                trigger={
                  <PopoverTrigger render={<Button variant="ghost" />} aria-label={say("Change cover")} className={coverButton}>
                    {say("Change")}
                  </PopoverTrigger>
                }
              />
              <Button variant="ghost" className={coverButton} onClick={page.reposition}>
                {say("Reposition")}
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Props for `PageHeader`. */
export interface PageHeaderProps extends Omit<ComponentProps<typeof Header.Root>, "value" | "children"> {
  /** The covers the gallery offers, and Add cover picks from. Default `pageCovers`. */
  covers?: PageCover[] | undefined;
}

/**
 * A page's header, above its title: a cover across the page (Change cover, Reposition), the icon over
 * its lower edge (a picker of emoji or an image link), and Add icon and Add cover while the pointer
 * is on the header or the title. Put it inside `Editor.Root`, just before `Editor.Content`, with
 * `pageAttrs()` and `pageTitle()` in the editor. The cover is 30vh tall, its icon 78px, and without a
 * cover 80px of room is above the buttons or the icon.
 */
export function PageHeader({ covers = pageCovers, className, ...props }: PageHeaderProps) {
  const page = usePageHeader();
  return (
    <Header.Root data-slot="page-header" value={page} className={cn("group/page-header", className)} {...props}>
      <Cover page={page} covers={covers} />
      <HeaderBody page={page} covers={covers} />
    </Header.Root>
  );
}

function HeaderBody({ page, covers }: { page: UsePageHeader; covers: PageCover[] }) {
  const icon = page.icon;
  const say = usePhrase();
  return (
    <div
      data-slot="page-header-body"
      data-icon={icon ? "" : undefined}
      data-cover={page.cover ? "" : undefined}
      className="flex flex-col items-start not-data-cover:pt-8 @min-[640px]:not-data-cover:pt-20 @min-[640px]:data-icon:not-data-cover:pt-24"
    >
      {icon && (
        <div data-slot="page-header-icon" className={cn("relative z-[1] ms-0.5", page.cover && "mt-[calc(42px_*_-1)] cn-page-header-body")}>
          {page.editable ? (
            <IconPicker
              trigger={
                <PopoverTrigger
                  data-slot="page-header-icon-trigger"
                  aria-label={say("Change icon")}
                  className="flex size-19.5 items-center justify-center outline-none transition-colors duration-100 hover:bg-accent focus-visible:editor-focus-ring data-popup-open:bg-accent rounded-[6px]"
                >
                  <PageIconGlyph icon={icon} />
                </PopoverTrigger>
              }
            />
          ) : (
            <span className="cn-page-header-body-icon-size flex size-19.5 items-center justify-center">
              <PageIconGlyph icon={icon} />
            </span>
          )}
        </div>
      )}
      {/* The row keeps its room when it has nothing to offer, so the title doesn't move as the icon and cover come and go. */}
      <div
        data-slot="page-header-actions"
        className={cn(
          "flex h-7 opacity-0 transition-opacity duration-100 focus-within:opacity-100 group-hover/page-header:opacity-100 group-[:has(+*>[data-node=title]:hover)]/page-header:opacity-100 -ms-1.75",
          icon ? "mt-2" : page.cover ? "mt-4" : "",
          "mb-1",
        )}
      >
        {page.editable && !icon && (
          <Button variant="ghost" className={headerButton} onClick={() => page.set({ icon: pick(ICONS) ?? null })}>
            <EditorIcons.emoji aria-hidden className="size-4" />
            {say("Add icon")}
          </Button>
        )}
        {page.editable && !page.cover && (
          <Button variant="ghost" className={headerButton} onClick={() => page.set({ cover: pick(covers)?.url ?? null, coverPosition: 50 })}>
            <EditorIcons.image aria-hidden className="size-4" />
            {say("Add cover")}
          </Button>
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
        isImageIcon(icon) ? "overflow-hidden rounded-[6px] cn-page-header-icon" : "cn-page-header-icon-icon-size text-[calc(--spacing(19.5)*0.82)]",
      )}
    />
  );
}

const FONT_LABELS: Record<PageFont, string> = { default: "Default", serif: "Serif", mono: "Mono" };
const FONT_FAMILIES: Record<PageFont, string> = {
  default: "font-sans",
  serif: "font-[family-name:ui-serif,Georgia,Cambria,serif] [font-family:Lyon-Text,Georgia,ui-serif,serif] cn-page-header-serif",
  mono: "font-mono [font-family:iawriter-mono,Nitti,Menlo,Courier,monospace] cn-page-header-mono",
};

/**
 * A page menu's appearance settings: the typeface (Default, Serif, Mono, each shown in its face),
 * Small text and Full width, in a group laid out as the menu's own (`display: contents`). Put them in
 * an `EditorMenuContent`; they read and set the page's settings in the editor around it.
 */
export function PageAppearanceItems({ className, ...props }: Omit<ComponentProps<typeof EditorMenuGroup>, "children">) {
  const [page, set] = usePageSettings();
  const say = usePhrase();
  return (
    <EditorMenuGroup data-slot="page-header-appearance-items" className={cn("contents", className)} {...props}>
      <EditorMenuGroup>
        <EditorMenuLabel>{say("Style")}</EditorMenuLabel>
        <EditorMenuRadioGroup value={page.font} onValueChange={(font: PageFont) => set({ font })} className="grid grid-cols-3 gap-1 px-1 pb-1">
          {pageAttrs.fonts.map((font) => (
            <MenuPrimitive.RadioItem
              key={font}
              data-slot="page-header-font-item"
              value={font}
              closeOnClick={false}
              className="flex h-16 cursor-default flex-col items-center justify-center outline-none data-checked:text-primary data-highlighted:bg-accent rounded-[6px] text-foreground/68 dark:text-foreground/59"
            >
              <span aria-hidden className={cn("text-2xl leading-none", FONT_FAMILIES[font])}>
                Ag
              </span>
              <span className="mt-1 text-xs">{say(FONT_LABELS[font])}</span>
            </MenuPrimitive.RadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuGroup>
      <EditorMenuGroup>
        <EditorMenuCheckboxItem
          indicator="switch"
          icon={<EditorIcons.textFormat className="size-4" />}
          checked={page.smallText}
          onCheckedChange={(smallText) => set({ smallText })}
        >
          {say("Small text")}
        </EditorMenuCheckboxItem>
        <EditorMenuCheckboxItem
          indicator="switch"
          icon={<EditorIcons.fullWidth className="size-4" />}
          checked={page.fullWidth}
          onCheckedChange={(fullWidth) => set({ fullWidth })}
        >
          {say("Full width")}
        </EditorMenuCheckboxItem>
      </EditorMenuGroup>
    </EditorMenuGroup>
  );
}

/** A ⋯ button with the page's appearance settings in a menu. Put it inside `Editor.Root`. */
export function PageSettingsMenu({ className, ...props }: Omit<ComponentProps<typeof EditorMenuTrigger>, "children">) {
  const say = usePhrase();
  return (
    <EditorMenu>
      <EditorMenuTrigger
        data-slot="page-header-settings-menu"
        render={<Button variant="ghost" size="icon-sm" />}
        aria-label={say("Page settings")}
        className={cn(
          "border-0 text-muted-foreground hover:text-muted-foreground aria-expanded:bg-accent aria-expanded:text-muted-foreground rounded-[6px] hover:bg-accent dark:hover:bg-accent",
          className,
        )}
        {...props}
      >
        <EditorIcons.more aria-hidden className="size-4" />
      </EditorMenuTrigger>
      <EditorMenuContent align="end" className="w-66">
        <PageAppearanceItems />
      </EditorMenuContent>
    </EditorMenu>
  );
}
