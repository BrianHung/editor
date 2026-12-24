// linear's copy of registry/emoji-picker.tsx, written by `npm run build:styles` from it and registry/styles/linear.ts: edit those.
"use client";

import { usePhrase } from "@editor-components/react";
import { emoji } from "@editor-components/emoji";
import { EmojiPicker } from "@editor-components/emoji/react";
import { emojiPickerInitialFocus } from "emoji-components";
import { type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { EditorIcons } from "@/lib/editor-icons";
import { useMenuFocus } from "@/registry/styles/linear/editor-menu";
import { EditorPopoverContent } from "@/components/ui/editor-popover";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const ICON_BUTTON =
  "flex size-7 flex-none items-center justify-center outline-none rounded-[6px] hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] focus-visible:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] aria-pressed:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px] cn-emoji-picker-icon";

/** The search field, with the skin tone menu at its end. */
function EmojiSearch({ autoFocus }: { autoFocus: boolean }) {
  return (
    <div data-slot="emoji-picker-header" className="flex h-10 flex-none items-center gap-1 border-b pr-1.5 pl-3 border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))]">
      <EmojiPicker.Search data-slot="emoji-picker-search" className="relative flex h-full min-w-0 flex-1 items-center">
        <EditorIcons.search aria-hidden className="pointer-events-none absolute left-0 size-4 text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] cn-emoji-picker-search-icon" />
        <EmojiPicker.SearchInput
          data-slot="emoji-picker-search-input"
          // A popover's first focus, so typing searches at once.
          autoFocus={autoFocus}
          className="h-full w-full bg-transparent pr-7 pl-6 outline-none [&::-webkit-search-cancel-button]:appearance-none placeholder:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]"
        />
        <EmojiPicker.SearchClear
          data-slot="emoji-picker-search-clear"
          className="absolute right-0 flex size-6 items-center justify-center rounded-[6px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hover:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]"
        >
          <EditorIcons.close aria-hidden className="size-3.5" />
        </EmojiPicker.SearchClear>
      </EmojiPicker.Search>
      <EmojiPicker.SkinTone data-slot="emoji-picker-skin-tone" className="relative inline-flex">
        <EmojiPicker.SkinToneTrigger data-slot="emoji-picker-skin-tone-trigger" className={ICON_BUTTON}>
          <EmojiPicker.SkinToneGlyph />
        </EmojiPicker.SkinToneTrigger>
        <EmojiPicker.SkinToneOptions
          data-slot="emoji-picker-skin-tone-options"
          className="-translate-y-1/2 absolute end-0 top-1/2 z-10 flex border bg-popover p-0.5 rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]"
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
          <div data-slot="emoji-picker-empty" className="py-6 text-center text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]">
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
              className="flex items-center bg-popover px-1.5 pt-2 pb-1 font-medium text-xs text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]"
            />
            <EmojiPicker.ListItems>
              {() => (
                <EmojiPicker.ListCell
                  data-slot="emoji-picker-cell"
                  className="flex cursor-default items-center justify-center outline-none data-focus-visible:outline-2 data-focus-visible:outline-primary rounded-[6px] data-highlighted:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px]"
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
        "[--emoji-picker-cell-size:2.25rem] [--emoji-picker-emoji-size:1.5rem] [--emoji-picker-header-height:1.75rem] [--emoji-picker-list-padding:0.375rem] text-[length:13px]",
        className,
      )}
    >
      <EmojiSearch autoFocus={autoFocus} />
      <EmojiPicker.CategoryNav
        data-slot="emoji-picker-categories"
        className="flex flex-none justify-between border-b px-1.5 py-1 data-disabled:opacity-50 border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))]"
      >
        {() => (
          <EmojiPicker.CategoryNavTab
            data-slot="emoji-picker-category"
            className={cn(ICON_BUTTON, "data-active:text-popover-foreground [&_svg]:size-4 text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))]")}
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
          "border bg-popover ring-0 rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)]",
          "data-open:animate-none data-closed:animate-none transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-[0.98] data-starting-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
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
