// notion's copy of registry/message-composer.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
"use client";

import { Composer as ComposerPrimitive, useComposer } from "@editor-components/composer/react";
import { type ComponentProps, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { MenuPlacement } from "@/registry/styles/notion/autocomplete-menu";
import { EditorIcons } from "@/lib/editor-icons";
import { EmojiMenu } from "@/registry/styles/notion/emoji-menu";
import { LinkPopover } from "@/registry/styles/notion/link-popover";
import { cn } from "@/lib/utils";
import { Attachment, Attachments, PastedAttachment } from "@/registry/styles/notion/message-composer-attachments";
import { Attach, Cancel, Send, Stop } from "@/registry/styles/notion/message-composer-buttons";
import { useMergedDOMRefs } from "@handlewithcare/react-prosemirror";

export { useComposer };
export { message, type MessageBlock, type MessageOptions } from "@/registry/styles/notion/message-composer-extension";
export type { PastedAttachmentProps } from "@/registry/styles/notion/message-composer-attachments";
export { type MessageComposerSendProps, useFilePicker } from "@/registry/styles/notion/message-composer-buttons";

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
 * `<Editor.Root extensions={message}>`, or a `<ProseMirror>` of your own. It draws the box,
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
  const boxRef = useMergedDOMRefs(setBox ?? null, ref ?? null);
  return (
    <ComposerPrimitive.Root
      ref={boxRef}
      data-slot="message-composer"
      data-docked={docked ? "" : undefined}
      className={cn(
        "group/composer flex flex-col gap-2 rounded-lg border border-input bg-background p-3 shadow-none [transition-property:border-color,box-shadow] ease-[ease] focus-within:border-ring focus-within:shadow-none motion-reduce:transition-none [[data-slot=comment-popover]_&]:bg-popover [[data-slot=comment-popover]_&]:px-2.5 [[data-slot=comment-popover]_&]:py-2.25 [[data-slot=comment-popover]_&]:focus-within:border-muted-foreground/19 [[data-slot=comment-popover]_&]:focus-within:shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:[[data-slot=comment-popover]_&]:focus-within:shadow-[0_20px_24px_0_--alpha(var(--background)/5%),_0_5px_8px_0_--alpha(var(--background)/2.5%),_0_0_0_1px_--alpha(var(--background)/7%)] cn-message-composer-root",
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
        "max-h-48 group-data-docked/composer:max-h-48 group-data-expanded/composer:h-[min(60vh,40rem)] group-data-expanded/composer:max-h-none [--editor-block-gap:0] [--list-gap:--spacing(0.5)] flex-1 overflow-y-auto px-1 [scrollbar-width:thin] [scrollbar-color:auto] [[data-slot=comment-popover]_&]:px-0 cn-message-composer-content",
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
      className={cn("group/expand rounded-full text-muted-foreground hover:text-foreground hover:bg-muted dark:hover:bg-muted", className)}
      {...props}
    >
      <EditorIcons.expand className="size-3.5 group-aria-pressed/expand:hidden" />
      <EditorIcons.collapse className="hidden size-3.5 group-aria-pressed/expand:block" />
    </ComposerPrimitive.Expand>
  );
}

/** A row for buttons, under the text or beside it: `Start`, then `End`. */
function Footer({ className, ...props }: ComponentProps<typeof ComposerPrimitive.Footer>) {
  return <ComposerPrimitive.Footer data-slot="message-composer-footer" className={cn("flex items-center gap-2 p-0", className)} {...props} />;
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
 * `<Editor.Root extensions={extension}><MessageComposer onSend={send}><MessageComposer.Content /><MessageComposer.Send /></MessageComposer></Editor.Root>`.
 * where `extensions` is made once, outside the component: `[composer(), message()]`.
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
