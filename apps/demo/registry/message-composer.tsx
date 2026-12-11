"use client";

import { defineCodeBlock } from "@editor-components/code-block";
import { Composer as ComposerPrimitive, useComposer } from "@editor-components/composer/react";
import { type ComposerPreset, composerPresets } from "@editor-components/composer";
import { type Extension, union } from "@editor-components/core";
import {
  defineBaseKeymap,
  defineBlockquote,
  defineBold,
  defineCode,
  defineDoc,
  defineGapCursor,
  defineHardBreak,
  defineHistory,
  defineItalic,
  defineLink,
  defineList,
  defineParagraph,
  defineSelectionSync,
  defineStrike,
  defineText,
  defineUnderline,
} from "@editor-components/extensions";
import { defineEmoji } from "@editor-components/emoji";
import { defineMentions, type MentionsOptions } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";
import { type ComponentProps, type ReactNode, useContext, useMemo, useState } from "react";
import { MenuAnchor, MenuClearance, MenuSide } from "@/components/ui/autocomplete-menu";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EmojiMenu } from "@/components/ui/emoji-menu";
import { LinkPopover } from "@/components/ui/link-popover";
import { cn } from "@/lib/utils";

export { useComposer };

/** A block a message can hold beyond paragraphs: lists, quotes and code blocks. */
export type MessageBlock = "list" | "quote" | "code";

export interface MessageOptions {
  /** Options for `defineMentions`: more kinds (`channel`), what Backspace after one does. */
  mentions?: MentionsOptions;
  /**
   * The blocks it holds, beyond paragraphs: all three by default. A block left out isn't in the
   * schema, so neither its Markdown shortcut (`- `, `> `, ```` ``` ````) nor its `/` item is there,
   * and pasted ones come in as paragraphs.
   */
  blocks?: readonly MessageBlock[];
}

/**
 * A message's text: the page's blocks, fewer of them (no headings, tables or to-dos), with mentions
 * and `:shortcode:` emoji. The `@`, `/` and `:` menus add their own completions; the keys that send
 * are the composer's, and a preset's (`messagePresets`).
 */
export function defineMessage({ mentions, blocks = ["list", "quote", "code"] }: MessageOptions = {}) {
  return union(
    defineDoc(),
    defineText(),
    defineParagraph(),
    blocks.includes("list") ? defineList() : union(),
    blocks.includes("quote") ? defineBlockquote() : union(),
    blocks.includes("code") ? defineCodeBlock() : union(),
    defineHardBreak(),
    defineBold(),
    defineItalic(),
    defineUnderline(),
    defineStrike(),
    defineCode(),
    defineLink(),
    defineEmoji(),
    defineMentions(mentions),
    defineMentionViews(),
    defineHistory(),
    defineSelectionSync(),
    // A cursor before or after a code block that starts or ends the message.
    defineGapCursor(),
    defineBaseKeymap(),
  );
}

/**
 * Each host's message input as a plain array of extensions: its keys (`composerPresets`) and the
 * blocks it takes. Spread one into `extension`, and add to it or override a key above it:
 * `union(...messagePresets.linearComment, withPriority(sendMessage.bind(["Mod-Enter", "Alt-Enter"]), Priority.high))`.
 * One with mentions of its own composes the same parts: `union(...composerPresets.slack, defineMessage({ mentions }))`.
 */
export const messagePresets = {
  /** ChatGPT and Claude: Enter sends, Shift+Enter is a new line; lists and code, no quotes. */
  chat: [...composerPresets.chat, defineMessage({ blocks: ["list", "code"] })],
  /** Slack: Enter sends, but in a list starts the next item; ↑ edits your last message. */
  slack: [...composerPresets.slack, defineMessage()],
  /** Linear's issue comments: ⌘Enter sends, Enter is a new line. */
  linearComment: [...composerPresets.linearComment, defineMessage()],
  /** Notion's comments: Enter sends, Shift+Enter is a new line; text, mentions and inline marks, no blocks. */
  notionComment: [...composerPresets.notionComment, defineMessage({ blocks: [] })],
} satisfies Record<ComposerPreset, readonly Extension[]>;

export interface MessageComposerProps extends Omit<ComponentProps<typeof ComposerPrimitive.Root>, "extension"> {
  /** The text's extensions, in place of `defineMessage()`. Read once. */
  extension?: Extension;
  /** Which side menus open on: above the box (`top`), for one at the bottom of its window, or below the line (`bottom`). */
  menuSide?: "top" | "bottom";
  /**
   * What the `/`, `@` and `:` menus open against: `"caret"` (the default), at the query, clear of the
   * box; `"box"`, at the box's edge, as Slack's and Claude's do; or an element or anchor of yours.
   */
  menuAnchor?: ComponentProps<typeof ComposerPrimitive.Root>["menuAnchor"];
  /** Whether `:` offers emoji. Default true. */
  emoji?: boolean;
}

/**
 * A message box: it owns the editor (`defineMessage()` and the key that sends) and draws the box,
 * a border that darkens as the text takes focus, by the --editor-composer-* tokens. What goes in it
 * is yours: `MessageComposer.Content` for the text, `MessageComposer.Send`, and any control of your
 * own, which reaches the editor through `useComposer`, `useEditorState` and `useCommand`. Its state
 * is on it (`data-empty`, `data-multiline`, `data-focused`, `data-editing`, `data-pending`) for a
 * layout to select. The link popover and the `:` emoji menu are built in, and every menu inside opens
 * against `menuAnchor`.
 */
function Root({ extension, className, menuSide = "top", emoji = true, children, ...props }: MessageComposerProps) {
  const [made] = useState(() => extension ?? defineMessage());
  // Menus above the text open above the whole box, not over its top edge.
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  return (
    <ComposerPrimitive.Root
      ref={setBox}
      extension={made}
      data-slot="message-composer"
      className={cn(
        "group/composer flex flex-col gap-(--editor-composer-gap) rounded-editor-composer border-(length:--editor-composer-border-width) border-editor-composer-border bg-editor-composer-background p-(--editor-composer-padding) shadow-editor-composer transition-[border-color,box-shadow] duration-(--editor-composer-duration) ease-(--editor-composer-easing) focus-within:border-editor-composer-focus-border focus-within:shadow-editor-composer-focus motion-reduce:transition-none",
        className,
      )}
      {...props}
    >
      <MenuSide.Provider value={menuSide}>
        <MenuClearance.Provider value={menuSide === "top" ? box : null}>
          <ComposerMenuAnchor>
            {children}
            <LinkPopover />
            {emoji && <EmojiMenu />}
          </ComposerMenuAnchor>
        </MenuClearance.Provider>
      </MenuSide.Provider>
    </ComposerPrimitive.Root>
  );
}

/** Menus inside open against the box's `menuAnchor`; at the caret, against what an outer `MenuAnchor` says. */
function ComposerMenuAnchor({ children }: { children: ReactNode }) {
  const outer = useContext(MenuAnchor);
  const { menuAnchor } = useComposer();
  const value = useMemo(() => (menuAnchor ? { element: menuAnchor } : outer), [menuAnchor, outer]);
  return <MenuAnchor.Provider value={value}>{children}</MenuAnchor.Provider>;
}

/** The text, scrolling past --editor-composer-max-height. */
function Content({ className, ...props }: ComponentProps<typeof ComposerPrimitive.Content>) {
  return (
    <ComposerPrimitive.Content
      // A line Shift+Enter starts is a paragraph, which sits right under the last, as a line does; a list's items keep a little air.
      className={cn(
        "max-h-(--editor-composer-max-height) [--editor-block-gap:0] [--editor-list-item-gap:0.125rem] min-h-0 flex-1 overflow-y-auto px-(--editor-composer-text-inset)",
        className as string,
      )}
      {...props}
    />
  );
}

/** Above the text: a formatting toolbar, files attached. */
function Header(props: ComponentProps<typeof ComposerPrimitive.Header>) {
  return <ComposerPrimitive.Header data-slot="message-composer-header" {...props} />;
}

/** A row for buttons, under the text or beside it: `Start`, then `End`. */
function Footer({ className, ...props }: ComponentProps<typeof ComposerPrimitive.Footer>) {
  return (
    <ComposerPrimitive.Footer
      data-slot="message-composer-footer"
      className={cn("flex items-center gap-2 p-(--editor-composer-footer-padding)", className)}
      {...props}
    />
  );
}

/** The footer's start, taking the room the end leaves: attach, emoji, formatting. */
function Start({ className, ...props }: ComponentProps<typeof ComposerPrimitive.Start>) {
  return <ComposerPrimitive.Start data-slot="message-composer-start" className={cn("flex min-w-0 flex-1 items-center gap-1", className)} {...props} />;
}

/** The footer's end: a model picker, then send. */
function End({ className, ...props }: ComponentProps<typeof ComposerPrimitive.End>) {
  return <ComposerPrimitive.End data-slot="message-composer-end" className={cn("flex flex-none items-center", className)} {...props} />;
}

/**
 * The files going with the message, in a row that scrolls sideways: put it above the text. Drawn
 * only while there are any. From the start of the text, ← goes into it, and Backspace removes the
 * file there.
 */
function Attachments({ className, children, ...props }: ComponentProps<typeof ComposerPrimitive.Attachments>) {
  return (
    <ComposerPrimitive.Attachments className={cn("-m-1 flex gap-2 overflow-x-auto p-1 [scrollbar-width:none]", className)} {...props}>
      {children ?? (() => <Attachment />)}
    </ComposerPrimitive.Attachments>
  );
}

/**
 * One file in the tray: an image as its square thumbnail, any other file as a card with its name and
 * size. While it uploads, a bar along its bottom; failed, a red edge and Retry. Remove, its × at the
 * corner, shows on hover and focus, and always where there is no hover.
 */
function Attachment({ className, ...props }: ComponentProps<typeof ComposerPrimitive.Attachment>) {
  return (
    <ComposerPrimitive.Attachment
      className={cn(
        "group/attachment relative flex h-(--editor-attachment-size) flex-none items-center gap-2 rounded-editor-attachment border border-editor-attachment-border bg-editor-attachment-background text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "max-w-60 pr-3 pl-2 data-image:w-(--editor-attachment-size) data-image:max-w-none data-image:p-0",
        "data-[status=failed]:border-(--editor-error)",
        className,
      )}
      {...props}
    >
      <ComposerPrimitive.AttachmentPreview className="size-full rounded-[inherit] object-cover group-data-[status=uploading]/attachment:opacity-60">
        <span
          aria-hidden
          className="flex size-9 flex-none items-center justify-center rounded-[calc(var(--editor-attachment-radius)-4px)] bg-(--editor-background) text-(--editor-muted)"
        >
          <EditorIcons.file className="size-4" />
        </span>
      </ComposerPrimitive.AttachmentPreview>
      <span className="flex min-w-0 flex-col group-data-image/attachment:sr-only">
        <ComposerPrimitive.AttachmentName className="truncate font-medium text-[13px] leading-[18px]" />
        <span className="flex gap-1.5 text-(--editor-muted) text-[12px] leading-4">
          <ComposerPrimitive.AttachmentSize className="group-data-[status=failed]/attachment:hidden" />
          <ComposerPrimitive.AttachmentError className="text-(--editor-error)" />
        </span>
      </span>
      <ComposerPrimitive.AttachmentProgress className="absolute inset-x-2 bottom-1.5 h-1 appearance-none overflow-hidden rounded-full bg-[light-dark(rgb(0_0_0/0.1),rgb(255_255_255/0.15))] [&::-moz-progress-bar]:bg-current [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-current" />
      <ComposerPrimitive.AttachmentRetry className="ml-1 font-medium text-(--editor-error) text-[12px] group-data-image/attachment:absolute group-data-image/attachment:inset-0 group-data-image/attachment:ml-0 group-data-image/attachment:rounded-[inherit] group-data-image/attachment:bg-[light-dark(rgb(255_255_255/0.6),rgb(0_0_0/0.5))]" />
      <ComposerPrimitive.AttachmentRemove className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-(--editor-foreground) text-(--editor-background) opacity-0 outline-none focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring group-hover/attachment:opacity-100 group-focus/attachment:opacity-100 [@media(hover:none)]:opacity-100">
        <EditorIcons.close className="size-2.5" />
      </ComposerPrimitive.AttachmentRemove>
    </ComposerPrimitive.Attachment>
  );
}

export interface MessageComposerSendProps extends ComponentProps<typeof ComposerPrimitive.Send> {
  /** In send's place while there is nothing to send: a voice button. */
  idle?: ReactNode;
}

/** Send, by the --editor-send-* tokens: an arrow in a circle, off while there's nothing to send. */
function Send({ className, idle, children, ...props }: MessageComposerSendProps) {
  const { isEmpty } = useComposer();
  if (idle && isEmpty) return idle;
  return (
    <ComposerPrimitive.Send
      className={cn(
        "inline-flex h-(--editor-send-size) w-[var(--editor-send-width,var(--editor-send-size))] flex-none items-center justify-center rounded-editor-send bg-editor-send-background text-editor-send-foreground transition-transform duration-100 ease-out active:scale-[0.97] disabled:bg-editor-send-disabled-background disabled:text-editor-send-disabled-foreground disabled:[display:var(--editor-send-disabled-display)]",
        className,
      )}
      {...props}
    >
      {children ?? <EditorIcons.send className="size-(--editor-send-icon-size)" />}
    </ComposerPrimitive.Send>
  );
}

/** Cancel, while editing: a quiet button with its words. */
function Cancel({ className, ...props }: ComponentProps<typeof ComposerPrimitive.Cancel>) {
  return (
    <ComposerPrimitive.Cancel
      className={cn(
        "inline-flex h-(--editor-send-size) items-center rounded-editor-send px-2.5 font-medium text-(--editor-muted) text-[13px] hover:bg-(--editor-toolbar-hover) hover:text-(--editor-foreground)",
        className,
      )}
      {...props}
    />
  );
}

/**
 * The box and its parts: `<MessageComposer onSend={send}><MessageComposer.Content /><MessageComposer.Send /></MessageComposer>`.
 * With `upload` (or `attachments`), files pasted or dropped go to `MessageComposer.Attachments`.
 */
export const MessageComposer = Object.assign(Root, { Content, Header, Footer, Start, End, Send, Cancel, Attachments, Attachment });
