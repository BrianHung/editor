"use client";

import { Popover } from "@base-ui/react/popover";
import { insertEmoji } from "@editor-components/emoji";
import { EmojiPicker } from "@editor-components/emoji/react";
import { emojiPickerInitialFocus } from "emoji-components";
import { usePortalContainer } from "@editor-components/react";
import { type ReactNode, useRef, useState } from "react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";

const ICON_BUTTON =
  "flex size-7 flex-none items-center justify-center rounded-editor-menu-item outline-none hover:bg-editor-menu-highlight focus-visible:bg-editor-menu-highlight aria-pressed:bg-editor-menu-highlight";

/**
 * An emoji picker that inserts at the editor's selection: a search field with a skin tone menu,
 * category links, and a virtualized grid the arrow keys move through from the field. Put it inside
 * `Editor.Root`.
 * Styled by the --editor-menu-* tokens.
 */
export function EmojiPickerPanel({ className, autoFocus = true, ...props }: Omit<EmojiPicker.RootProps, "children"> & { autoFocus?: boolean | undefined }) {
  return (
    <EmojiPicker.Root
      {...props}
      className={cn(
        "flex h-[22rem] w-[20rem] max-w-full flex-col overflow-hidden text-editor-menu-foreground text-(length:--editor-menu-font-size)",
        "[--emoji-picker-cell-size:2.25rem] [--emoji-picker-emoji-size:1.5rem] [--emoji-picker-header-height:1.75rem] [--emoji-picker-list-padding:0.375rem]",
        className,
      )}
    >
      <div className="flex h-10 flex-none items-center gap-1 border-editor-menu-border border-b pr-1.5 pl-3">
        <EmojiPicker.Search className="relative flex h-full min-w-0 flex-1 items-center">
          <EditorIcons.search aria-hidden className="pointer-events-none absolute left-0 size-4 text-editor-menu-muted" />
          <EmojiPicker.SearchInput
            // A popover's first focus, so typing searches at once.
            autoFocus={autoFocus}
            className="h-full w-full bg-transparent pr-7 pl-6 outline-none placeholder:text-editor-menu-muted [&::-webkit-search-cancel-button]:appearance-none"
          />
          <EmojiPicker.SearchClear className="absolute right-0 flex size-6 items-center justify-center rounded-editor-menu-item text-editor-menu-muted hover:bg-editor-menu-highlight">
            <EditorIcons.close aria-hidden className="size-3.5" />
          </EmojiPicker.SearchClear>
        </EmojiPicker.Search>
        <EmojiPicker.SkinTone className="relative inline-flex">
          <EmojiPicker.SkinToneTrigger className={ICON_BUTTON}>
            <EmojiPicker.SkinToneGlyph />
          </EmojiPicker.SkinToneTrigger>
          <EmojiPicker.SkinToneOptions className="-translate-y-1/2 absolute end-0 top-1/2 z-10 flex rounded-editor-menu border border-editor-menu-border bg-editor-menu-background p-0.5 shadow-editor-menu">
            {(tone) => (
              <EmojiPicker.SkinToneOption tone={tone} className={ICON_BUTTON}>
                <EmojiPicker.SkinToneGlyph />
              </EmojiPicker.SkinToneOption>
            )}
          </EmojiPicker.SkinToneOptions>
        </EmojiPicker.SkinTone>
        <EmojiPicker.SearchStatus className="sr-only" />
      </div>
      <EmojiPicker.CategoryNav className="flex flex-none justify-between border-editor-menu-border border-b px-1.5 py-1 data-disabled:opacity-50">
        {() => <EmojiPicker.CategoryNavTab className={cn(ICON_BUTTON, "text-editor-menu-muted data-active:text-editor-menu-foreground [&_svg]:size-4")} />}
      </EmojiPicker.CategoryNav>
      <EmojiPicker.Viewport className="relative min-h-0 flex-1 [scrollbar-width:thin]">
        <EmojiPicker.List
          className="outline-none"
          renderEmptyState={({ status, retry }) => (
            <div className="py-6 text-center text-editor-menu-muted">
              {status === "loading" ? (
                "Loading…"
              ) : status === "error" ? (
                <button type="button" className="underline" onClick={retry}>
                  Couldn't load emoji. Try again
                </button>
              ) : (
                "No emoji found"
              )}
            </div>
          )}
        >
          {() => (
            <EmojiPicker.ListSection>
              <EmojiPicker.ListSectionTitle className="flex items-center bg-editor-menu-background px-1.5 pt-2 pb-1 font-medium text-editor-menu-muted text-xs" />
              <EmojiPicker.ListItems>
                {() => (
                  <EmojiPicker.ListCell className="flex cursor-default items-center justify-center rounded-editor-menu-item outline-none data-focus-visible:outline-2 data-focus-visible:outline-editor-accent data-highlighted:bg-editor-menu-highlight" />
                )}
              </EmojiPicker.ListItems>
            </EmojiPicker.ListSection>
          )}
        </EmojiPicker.List>
      </EmojiPicker.Viewport>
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
 * A toolbar or composer button that opens the picker in a Base UI popover; picking an emoji inserts
 * it, closes the popover, and returns focus to the text. Put it inside `Editor.Root`.
 */
export function EmojiPickerButton({ children, className, "aria-label": label = "Emoji", side = "top", align = "start", ...props }: EmojiPickerButtonProps) {
  const [open, setOpen] = useState(false);
  const escaped = useRef(false);
  const popup = useRef<HTMLDivElement>(null);
  const container = usePortalContainer();
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next, { reason }) => {
        escaped.current = reason === "escape-key";
        setOpen(next);
      }}
    >
      <Popover.Trigger aria-label={label} className={className}>
        {children}
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Positioner side={side} align={align} sideOffset={6} collisionPadding={8} className="z-50">
          <Popover.Popup
            ref={popup}
            aria-label="Emoji picker"
            initialFocus={() => emojiPickerInitialFocus(popup.current)}
            // The picker gives focus back to the text after a pick; Escape gives it back to the button.
            finalFocus={() => escaped.current}
            className={cn(
              "origin-(--transform-origin) overflow-hidden rounded-editor-menu border border-editor-menu-border bg-editor-menu-background shadow-editor-menu outline-none",
              "transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-[0.98] data-starting-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
            )}
          >
            <EmojiPickerPanel
              {...props}
              onSelect={(selection, view) => {
                setOpen(false);
                if (props.onSelect) props.onSelect(selection, view);
                else insertEmoji(selection.emoji)(view.state, view.dispatch);
              }}
            />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
