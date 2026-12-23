"use client";

import { usePhrase } from "@editor-components/react";
import { emoji } from "@editor-components/emoji";
import { EmojiPicker } from "@editor-components/emoji/react";
import { emojiPickerInitialFocus } from "emoji-components";
import { type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { EditorIcons } from "@/lib/editor-icons";
import { useMenuFocus } from "@/components/ui/editor-menu";
import { EditorPopoverContent } from "@/components/ui/editor-popover";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const ICON_BUTTON =
  "cn-emoji-picker-icon flex size-7 flex-none items-center justify-center rounded-[var(--editor-menu-item-radius,calc(var(--radius)_-_2px))] outline-none hover:bg-editor-menu-highlight focus-visible:bg-editor-menu-highlight aria-pressed:bg-editor-menu-highlight";

/** The search field, with the skin tone menu at its end. */
function EmojiSearch({ autoFocus }: { autoFocus: boolean }) {
  return (
    <div data-slot="emoji-picker-header" className="flex h-10 flex-none items-center gap-1 border-editor-popup-border border-b pr-1.5 pl-3">
      <EmojiPicker.Search data-slot="emoji-picker-search" className="relative flex h-full min-w-0 flex-1 items-center">
        <EditorIcons.search
          aria-hidden
          className="cn-emoji-picker-search-icon pointer-events-none absolute left-0 size-(--editor-icon-size) text-editor-menu-muted"
        />
        <EmojiPicker.SearchInput
          data-slot="emoji-picker-search-input"
          // A popover's first focus, so typing searches at once.
          autoFocus={autoFocus}
          className="h-full w-full bg-transparent pr-7 pl-6 outline-none placeholder:text-editor-menu-muted [&::-webkit-search-cancel-button]:appearance-none"
        />
        <EmojiPicker.SearchClear
          data-slot="emoji-picker-search-clear"
          className="absolute right-0 flex size-6 items-center justify-center rounded-[var(--editor-menu-item-radius,calc(var(--radius)_-_2px))] text-editor-menu-muted hover:bg-editor-menu-highlight"
        >
          <EditorIcons.close aria-hidden className="size-(--editor-icon-size-sm)" />
        </EmojiPicker.SearchClear>
      </EmojiPicker.Search>
      <EmojiPicker.SkinTone data-slot="emoji-picker-skin-tone" className="relative inline-flex">
        <EmojiPicker.SkinToneTrigger data-slot="emoji-picker-skin-tone-trigger" className={ICON_BUTTON}>
          <EmojiPicker.SkinToneGlyph />
        </EmojiPicker.SkinToneTrigger>
        <EmojiPicker.SkinToneOptions
          data-slot="emoji-picker-skin-tone-options"
          className="-translate-y-1/2 absolute end-0 top-1/2 z-10 flex rounded-editor-popup border-(length:--editor-popup-border-width) border-editor-popup-border bg-editor-popup p-0.5 shadow-editor-popup"
        >
          {(tone) => (
            <EmojiPicker.SkinToneOption data-slot="emoji-picker-skin-tone-option" tone={tone} className={ICON_BUTTON}>
              <EmojiPicker.SkinToneGlyph />
            </EmojiPicker.SkinToneOption>
          )}
        </EmojiPicker.SkinToneOptions>
      </EmojiPicker.SkinTone>
      <EmojiPicker.SearchStatus data-slot="emoji-picker-status" className="sr-only" />
    </div>
  );
}

/** The emoji, by category, in a virtualized grid; or what to say while there are none. */
function EmojiGrid() {
  const say = usePhrase();
  return (
    <EmojiPicker.Viewport data-slot="emoji-picker-viewport" className="relative min-h-0 flex-1 [scrollbar-width:thin]">
      <EmojiPicker.List
        data-slot="emoji-picker-list"
        className="outline-none"
        renderEmptyState={({ status, retry }) => (
          <div data-slot="emoji-picker-empty" className="py-6 text-center text-editor-menu-muted">
            {status === "loading" ? (
              say("Loading…")
            ) : status === "error" ? (
              <Button variant="link" className="h-auto p-0 font-normal text-[length:inherit] text-inherit underline" onClick={retry}>
                {say("Couldn't load emoji. Try again")}
              </Button>
            ) : (
              say("No emoji found")
            )}
          </div>
        )}
      >
        {() => (
          <EmojiPicker.ListSection data-slot="emoji-picker-section">
            <EmojiPicker.ListSectionTitle
              data-slot="emoji-picker-section-title"
              className="flex items-center bg-popover px-1.5 pt-2 pb-1 font-medium text-editor-menu-muted text-xs"
            />
            <EmojiPicker.ListItems>
              {() => (
                <EmojiPicker.ListCell
                  data-slot="emoji-picker-cell"
                  className="flex cursor-default items-center justify-center rounded-[var(--editor-menu-item-radius,calc(var(--radius)_-_2px))] outline-none data-focus-visible:outline-2 data-focus-visible:outline-primary data-highlighted:bg-editor-menu-highlight"
                />
              )}
            </EmojiPicker.ListItems>
          </EmojiPicker.ListSection>
        )}
      </EmojiPicker.List>
    </EmojiPicker.Viewport>
  );
}

/**
 * An emoji picker that inserts at the editor's selection: a search field with a skin tone menu,
 * category links, and a virtualized grid the arrow keys move through from the field. Put it inside
 * `Editor.Root`.
 * In shadcn's popover colors, as the menus are.
 */
export function EmojiPickerPanel({ className, autoFocus = true, ...props }: Omit<EmojiPicker.RootProps, "children"> & { autoFocus?: boolean | undefined }) {
  return (
    <EmojiPicker.Root
      data-slot="emoji-picker"
      {...props}
      className={cn(
        "flex h-[22rem] w-[20rem] max-w-full flex-col overflow-hidden text-popover-foreground text-sm",
        "[--emoji-picker-cell-size:2.25rem] [--emoji-picker-emoji-size:1.5rem] [--emoji-picker-header-height:1.75rem] [--emoji-picker-list-padding:0.375rem]",
        className,
      )}
    >
      <EmojiSearch autoFocus={autoFocus} />
      <EmojiPicker.CategoryNav
        data-slot="emoji-picker-categories"
        className="flex flex-none justify-between border-editor-popup-border border-b px-1.5 py-1 data-disabled:opacity-50"
      >
        {() => (
          <EmojiPicker.CategoryNavTab
            data-slot="emoji-picker-category"
            className={cn(ICON_BUTTON, "text-editor-menu-muted data-active:text-popover-foreground [&_svg]:size-(--editor-icon-size)")}
          />
        )}
      </EmojiPicker.CategoryNav>
      <EmojiGrid />
    </EmojiPicker.Root>
  );
}

export interface EmojiPickerButtonProps extends Omit<EmojiPicker.RootProps, "children" | "className"> {
  /** The button's content, such as an icon. */
  children: ReactNode;
  /** Classes for the button. */
  className?: string | undefined;
  /** The button's accessible name. Default `"Emoji"`. */
  "aria-label"?: string | undefined;
  /** Which side of the button the picker opens on. Default `"top"`. */
  side?: "top" | "bottom" | undefined;
  /** How the picker lines up with the button. Default `"start"`. */
  align?: "start" | "center" | "end" | undefined;
}

/**
 * A toolbar or composer button that opens the picker in `EditorPopoverContent`; picking an emoji inserts
 * it, closes the popover, and returns focus to the text. Put it inside `Editor.Root`.
 */
export function EmojiPickerButton({ children, className, "aria-label": label, side = "top", align = "start", ...props }: EmojiPickerButtonProps) {
  const say = usePhrase();
  const [open, setOpen] = useState(false);
  const focus = useMenuFocus();
  const popup = useRef<HTMLDivElement>(null);
  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        focus.onOpenChange(next, details);
        setOpen(next);
      }}
    >
      <PopoverTrigger aria-label={label ?? say("Emoji")} className={className}>
        {children}
      </PopoverTrigger>
      <EditorPopoverContent
        data-slot="emoji-picker-popover"
        ref={popup}
        side={side}
        align={align}
        sideOffset={6}
        collisionPadding={8}
        aria-label={say("Emoji picker")}
        initialFocus={() => emojiPickerInitialFocus(popup.current)}
        // Back to the text, as from a menu: Escape in one the keys opened goes back to the button.
        finalFocus={focus.finalFocus}
        className={cn(
          "block w-auto origin-(--transform-origin) gap-0 overflow-hidden p-0 text-[length:inherit] text-inherit outline-none",
          "rounded-editor-popup border-(length:--editor-popup-border-width) border-editor-popup-border bg-editor-popup shadow-editor-popup ring-0",
          "animate-none! transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-[0.98] data-starting-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
        )}
      >
        <EmojiPickerPanel
          {...props}
          onSelect={(selection, view) => {
            setOpen(false);
            if (props.onSelect) props.onSelect(selection, view);
            else emoji.insert(selection.emoji)(view.state, view.dispatch);
          }}
        />
      </EditorPopoverContent>
    </Popover>
  );
}
