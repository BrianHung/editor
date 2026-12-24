// linear's copy of registry/message-composer.tsx, written by `npm run build:styles` from it and registry/styles/linear.ts: edit those.
"use client";

import { Composer as ComposerPrimitive, useComposer } from "@editor-components/composer/react";
import { useMergedRef } from "@editor-components/react/utils";
import { type ComponentProps, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { MenuPlacement } from "@/registry/styles/linear/autocomplete-menu";
import { EditorIcons } from "@/lib/editor-icons";
import { EmojiMenu } from "@/registry/styles/linear/emoji-menu";
import { LinkPopover } from "@/registry/styles/linear/link-popover";
import { cn } from "@/lib/utils";
import { Attachment, Attachments, PastedAttachment } from "@/registry/message-composer-attachments";
import { Attach, Cancel, Send, Stop } from "@/registry/styles/linear/message-composer-buttons";

export { useComposer };
export { message, type MessageBlock, type MessageOptions } from "@/registry/styles/linear/message-composer-extension";
export type { PastedAttachmentProps } from "@/registry/message-composer-attachments";
export { type MessageComposerSendProps, useFilePicker } from "@/registry/styles/linear/message-composer-buttons";

export interface MessageComposerProps extends ComponentProps<typeof ComposerPrimitive.Root> {
  /** Which side menus open on: above the box (`top`), for one at the bottom of its window, or below the line (`bottom`). */
  menuSide?: "top" | "bottom" | undefined;
  /** Whether `:` offers emoji. Default true. */
  emoji?: boolean | undefined;
  /**
   * Whether the box sits under a conversation, as a reply box (`data-docked`): its text then scrolls
   * past a height a style sets.
   */
  docked?: boolean | undefined;
}

/**
 * A message box, inside an editor whose extension has `composer()` and `message()`:
 * `<Editor.Root extension={message}>`, or `<Editor.Provider>` for a view you own. It draws the box,
 * a `--border` border that darkens as the text takes focus. What goes in it
 * is yours: `MessageComposer.Content` for the text, `MessageComposer.Send`, and any control of your
 * own, which reaches the editor through `useComposer`, `useEditorState` and `useCommand`. Its state
 * is on it (`data-empty`, `data-multiline`, `data-focused`, `data-editing`, `data-sending`) for a
 * layout to select. The link popover and the `:` emoji menu are built in, and every menu inside opens
 * against `menuAnchor`.
 */
function Root({ className, menuSide = "top", emoji = true, docked, children, ref, ...props }: MessageComposerProps) {
  // Menus above the text open above the whole box, not over its top edge.
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const boxRef = useMergedRef(setBox, ref);
  return (
    <ComposerPrimitive.Root
      ref={boxRef}
      data-slot="message-composer"
      data-docked={docked ? "" : undefined}
      className={cn(
        "group/composer flex flex-col gap-2 p-3 [transition-property:border-color,box-shadow] ease-[ease] motion-reduce:transition-none duration-150 [transition-timing-function:ease-in-out] rounded-[10px] border-[length:0.5px] border-[light-dark(lch(91.9_0_282),_lch(16.793_1.93_272))] bg-[light-dark(lch(100_0_282),_lch(9.232_0.85_272))] px-4 py-3 shadow-[0_3px_6px_-2px_lch(0_0_0_/_0.02),_0_1px_1px_lch(0_0_0_/_0.04)] focus-within:border-[light-dark(lch(91.9_0_282),_lch(22.193_1.93_272))] focus-within:shadow-[0_3px_6px_-2px_lch(0_0_0_/_0.02),_0_1px_1px_lch(0_0_0_/_0.04)] dark:shadow-[0_0.5px_1px_1px_lch(0_0_0_/_0.3)] dark:focus-within:shadow-[0_0.5px_1px_1px_lch(0_0_0_/_0.3)] cn-message-composer-root",
        className,
      )}
      {...props}
    >
      <MenuPlacement side={menuSide} clearance={menuSide === "top" ? box : null}>
        <MenuAnchorPlacement>
          {children}
          <LinkPopover />
          {emoji && <EmojiMenu />}
        </MenuAnchorPlacement>
      </MenuPlacement>
    </ComposerPrimitive.Root>
  );
}

/** Menus inside open against the box's `menuAnchor`; at the caret, where an outer `MenuPlacement` says. */
function MenuAnchorPlacement({ children }: { children: ReactNode }) {
  const { menuAnchor } = useComposer();
  if (!menuAnchor) return children;
  return (
    <MenuPlacement anchor={menuAnchor} sideOffset={undefined} alignOffset={undefined} followChip={undefined}>
      {children}
    </MenuPlacement>
  );
}

/** The text, at least a line tall once it has a row to itself, scrolling past 12rem; expanded (`Expand`), as tall as min(60vh, 40rem). */
function Content({ className, ...props }: ComponentProps<typeof ComposerPrimitive.Content>) {
  return (
    <ComposerPrimitive.Content
      // A line Shift+Enter starts is a paragraph, which sits right under the last, as a line does.
      className={cn(
        "max-h-48 group-data-docked/composer:max-h-48 group-data-expanded/composer:h-[min(60vh,40rem)] group-data-expanded/composer:max-h-none [--editor-block-gap:0] flex-1 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:auto] px-0 cn-message-composer-content",
        className,
      )}
      {...props}
    />
  );
}

/** Above the text: a formatting toolbar, files attached. */
function Header(props: ComponentProps<typeof ComposerPrimitive.Header>) {
  return <ComposerPrimitive.Header data-slot="message-composer-header" {...props} />;
}

/**
 * Gives the text more room, and takes it back, its icon turning: ⤢, then ⤡. The box goes back to its
 * size when it is emptied. Place it, and when it shows (once the text is multiline, say), in the box's style.
 */
function Expand({ className, ...props }: ComponentProps<typeof ComposerPrimitive.Expand>) {
  return (
    <ComposerPrimitive.Expand
      data-slot="message-composer-expand"
      render={<Button variant="ghost" size="icon-sm" />}
      className={cn("group/expand rounded-full text-muted-foreground hover:text-foreground hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))]", className)}
      {...props}
    >
      <EditorIcons.expand className="size-3.5 group-aria-pressed/expand:hidden" />
      <EditorIcons.collapse className="hidden size-3.5 group-aria-pressed/expand:block" />
    </ComposerPrimitive.Expand>
  );
}

/** A row for buttons, under the text or beside it: `Start`, then `End`. */
function Footer({ className, ...props }: ComponentProps<typeof ComposerPrimitive.Footer>) {
  return <ComposerPrimitive.Footer data-slot="message-composer-footer" className={cn("flex items-center gap-2 p-0 pt-0 pr-0.5 pb-0.5 pl-0", className)} {...props} />;
}

/** The footer's start, taking the room the end leaves: attach, emoji, formatting. */
function Start({ className, ...props }: ComponentProps<typeof ComposerPrimitive.Start>) {
  return <ComposerPrimitive.Start data-slot="message-composer-start" className={cn("flex min-w-0 flex-1 items-center gap-1", className)} {...props} />;
}

/** The footer's end, at the end with a `Start` or without: a model picker, then send. */
function End({ className, ...props }: ComponentProps<typeof ComposerPrimitive.End>) {
  return <ComposerPrimitive.End data-slot="message-composer-end" className={cn("ms-auto flex flex-none items-center", className)} {...props} />;
}

/**
 * The box and its parts, in an editor of yours:
 * `<Editor.Root extension={extension}><MessageComposer onSend={send}><MessageComposer.Content /><MessageComposer.Send /></MessageComposer></Editor.Root>`.
 * where `extension` is made once, outside the component: `union(composer(), message())`.
 * With `composer({ attachments: true })`, files pasted or dropped go to `MessageComposer.Attachments`, through `upload`.
 */
export const MessageComposer = Object.assign(Root, {
  Content,
  Header,
  Footer,
  Start,
  End,
  Attach,
  Send,
  Stop,
  Cancel,
  Expand,
  Attachments,
  Attachment,
  PastedAttachment,
});
