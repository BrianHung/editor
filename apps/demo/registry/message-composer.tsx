"use client";

import { type CodeBlockOptions, defineCodeBlock, leaveCodeOnArrowDown, leaveCodeOnTripleEnter } from "@editor-components/code-block";
import { Composer as ComposerPrimitive, ComposerLabels, useComposer } from "@editor-components/composer/react";
import { type Extension, union } from "@editor-components/core";
import { defineBaseKeymap } from "@editor-components/extensions/base-keymap";
import { defineBlockquote } from "@editor-components/extensions/blockquote";
import { defineBold } from "@editor-components/extensions/bold";
import { defineClipboard, type TableText } from "@editor-components/extensions/clipboard";
import { defineCode } from "@editor-components/extensions/code";
import { defineDoc } from "@editor-components/extensions/doc";
import { defineGapCursor } from "@editor-components/extensions/gap-cursor";
import { defineHardBreak } from "@editor-components/extensions/hard-break";
import { defineHeading } from "@editor-components/extensions/heading";
import { defineHistory, type HistoryOptions } from "@editor-components/extensions/history";
import { defineItalic } from "@editor-components/extensions/italic";
import { defineLink } from "@editor-components/extensions/link";
import { defineList } from "@editor-components/extensions/list";
import { defineParagraph } from "@editor-components/extensions/paragraph";
import { defineSelectionSync } from "@editor-components/extensions/selection-sync";
import { defineStrike } from "@editor-components/extensions/strike";
import { defineText } from "@editor-components/extensions/text";
import { defineUnderline } from "@editor-components/extensions/underline";
import { defineEmoji } from "@editor-components/emoji";
import { defineMentions, type MentionsOptions } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";
import { keepFocus } from "@editor-components/react";
import { type ComponentProps, type ComponentRef, forwardRef, type ReactElement, type ReactNode, useCallback, useContext, useRef, useState } from "react";
import { MenuPlacement } from "@/components/ui/autocomplete-menu";
import { scopedTokens } from "@/components/ui/editor-menu";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EmojiMenu } from "@/components/ui/emoji-menu";
import { LinkPopover } from "@/components/ui/link-popover";
import { cn } from "@/lib/utils";

export { useComposer };

/** A block a message can hold beyond paragraphs: lists, quotes, code blocks and headings. */
export type MessageBlock = "list" | "quote" | "code" | "heading";

export interface MessageOptions {
  /** Options for `defineMentions`: more kinds (`channel`), what Backspace after one does. */
  mentions?: MentionsOptions | undefined;
  /**
   * The blocks it holds, beyond paragraphs: lists, quotes and code by default. A block left out isn't
   * in the schema, so neither its Markdown shortcut (`- `, `> `, ```` ``` ````, `# `) nor its `/` item
   * is there, and pasted ones come in as paragraphs.
   */
  blocks?: readonly MessageBlock[] | undefined;
  /** Options for its code blocks (`defineCodeBlock`). */
  code?: CodeBlockOptions | undefined;
  /**
   * The keys out of a code block, which a box wants, as its line key (Enter, or Shift+Enter where
   * Enter sends) is a new line in one: `leaveCodeOnTripleEnter()`, `leaveCodeOnClosingFence()` or
   * `leaveCodeOnArrowDown()`. Default the first and the last, as most editors.
   */
  leaveCode?: Extension<never, never> | undefined;
  /** Options for `defineHistory`: what one undo takes back, a word (`group: "word"`) or a burst of edits (`"burst"`). */
  history?: HistoryOptions | undefined;
  /** How a pasted table comes in where the schema has no tables: a Markdown table (the default), or tab-separated `"lines"`. */
  tableText?: TableText | undefined;
  /**
   * What typed around text formats it: Markdown's (the default), `**bold**` and `*italic*` or
   * `_italic_`; or `"chat"`, as chat apps write it, `*bold*` and `_italic_`. `~strike~` and `` `code` `` either way.
   */
  inlineSyntax?: "markdown" | "chat" | undefined;
}

/**
 * A message's text: the page's blocks, fewer of them (no tables or to-dos), with mentions
 * and `:shortcode:` emoji. The `@`, `/` and `:` menus add their own completions. Put it beside
 * `defineComposer()`, whose keys send: Enter sends and Shift+Enter starts a line, unless a key
 * behaviour beside it moves them: `union(defineComposer(), sendOnModEnter(), newLineOnEnter(), defineMessage())`.
 */
export function defineMessage({
  mentions,
  blocks = ["list", "quote", "code"],
  code,
  leaveCode = union(leaveCodeOnTripleEnter(), leaveCodeOnArrowDown()),
  history,
  tableText,
  inlineSyntax = "markdown",
}: MessageOptions = {}) {
  const chat = inlineSyntax === "chat";
  return union(
    defineDoc(),
    defineText(),
    defineParagraph(),
    blocks.includes("list") ? defineList() : union(),
    blocks.includes("quote") ? defineBlockquote() : union(),
    blocks.includes("code") ? union(defineCodeBlock(code), leaveCode) : union(),
    blocks.includes("heading") ? defineHeading({ levels: 3 }) : union(),
    defineHardBreak(),
    defineBold({ delimiters: chat ? ["**", "*"] : ["**"] }),
    defineItalic({ delimiters: chat ? ["_"] : ["*", "_"] }),
    defineUnderline(),
    defineStrike(),
    defineCode(),
    defineLink(),
    defineEmoji(),
    defineMentions(mentions),
    defineMentionViews(),
    // Copied out a line per block, as Shift+Enter makes them; a pasted table, with no tables, as `tableText`.
    defineClipboard({ plainText: "lines", tableText }),
    defineHistory(history),
    defineSelectionSync(),
    // A cursor before a code block that starts the message.
    defineGapCursor(),
    defineBaseKeymap(),
  );
}

export interface MessageComposerProps extends ComponentProps<typeof ComposerPrimitive.Root> {
  /** Which side menus open on: above the box (`top`), for one at the bottom of its window, or below the line (`bottom`). */
  menuSide?: "top" | "bottom" | undefined;
  /** Whether `:` offers emoji. Default true. */
  emoji?: boolean | undefined;
  /**
   * Whether the box sits under a conversation, as a reply box (`data-docked`): its text then scrolls
   * past --editor-composer-docked-max-height, where a style sets one.
   */
  docked?: boolean | undefined;
}

/**
 * A message box, inside an editor whose extension has `defineComposer()` and `defineMessage()`:
 * `<Editor.Root extension={message}>`, or `<Editor.Provider>` for a view you own. It draws the box,
 * a border that darkens as the text takes focus, by the --editor-composer-* tokens. What goes in it
 * is yours: `MessageComposer.Content` for the text, `MessageComposer.Send`, and any control of your
 * own, which reaches the editor through `useComposer`, `useEditorState` and `useCommand`. Its state
 * is on it (`data-empty`, `data-multiline`, `data-focused`, `data-editing`, `data-pending`) for a
 * layout to select. The link popover and the `:` emoji menu are built in, and every menu inside opens
 * against `menuAnchor`.
 */
/**
 * The text's tokens the box can set for itself, as --editor-composer-h1-size: what is typed is
 * often drawn smaller and closer than a page's text.
 */
const COMPOSER_SCOPED_TOKENS = [
  "h1-size",
  "h2-size",
  "h3-size",
  "h1-line-height",
  "heading-line-height",
  "h1-weight",
  "h2-weight",
  "h3-weight",
  "heading-weight",
  "h1-margin-start",
  "h2-margin-start",
  "h3-margin-start",
  "heading-margin-end",
  "list-indent",
  "list-item-gap",
  "list-run-gap",
  "quote-border",
  "quote-foreground",
  "quote-padding",
  "code-inline-background",
  "code-inline-font-size",
  "code-inline-padding",
  "code-inline-radius",
  "code-block-background",
  "code-block-foreground",
  "code-block-radius",
  "code-block-font-size",
  "code-block-line-height",
  "code-block-padding-block",
  "code-block-padding-inline",
  "code-block-margin-block",
  "code-block-margin-inline-end",
  "code-block-first-margin-start",
  "code-text",
  "code-text-line-height",
  "code-comment",
  "code-comment-font-style",
  "code-keyword",
  "code-operator",
  "code-punctuation",
  "code-string",
  "code-regex",
  "code-number",
  "code-constant",
  "code-function",
  "code-type",
  "code-variable",
  "code-property",
  "code-attribute",
  "code-tag",
];
// A list's items keep a little air, unless a style says otherwise.
const composerScope = scopedTokens(["composer"], COMPOSER_SCOPED_TOKENS, { "list-item-gap": "0.125rem" });

const Root = forwardRef<ComponentRef<typeof ComposerPrimitive.Root>, MessageComposerProps>(function Root(
  { className, menuSide = "top", emoji = true, docked, style, children, ...props },
  ref,
) {
  // Menus above the text open above the whole box, not over its top edge.
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const boxRef = useCallback(
    (node: HTMLDivElement | null) => {
      setBox(node);
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );
  return (
    <ComposerPrimitive.Root
      ref={boxRef}
      data-slot="message-composer"
      data-docked={docked ? "" : undefined}
      className={cn(
        "group/composer flex flex-col gap-(--editor-composer-gap) rounded-editor-composer border-(length:--editor-composer-border-width) border-editor-composer-border bg-editor-composer-background p-(--editor-composer-padding) shadow-editor-composer transition-[border-color,box-shadow] duration-(--editor-composer-duration) ease-(--editor-composer-easing) focus-within:border-editor-composer-focus-border focus-within:shadow-editor-composer-focus motion-reduce:transition-none",
        className,
      )}
      style={{ ...composerScope.outer, ...style }}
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
});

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

/** The text, at least --editor-composer-multiline-min-height tall (1lh) once it has a row to itself, scrolling past --editor-composer-max-height (--editor-composer-docked-max-height in a docked box); expanded (`Expand`), as tall as --editor-composer-expanded-height. */
const Content = forwardRef<ComponentRef<typeof ComposerPrimitive.Content>, ComponentProps<typeof ComposerPrimitive.Content>>(function Content(
  { className, style, ...props },
  ref,
) {
  return (
    <ComposerPrimitive.Content
      ref={ref}
      style={{ ...composerScope.inner, ...style }}
      // A line Shift+Enter starts is a paragraph, which sits right under the last, as a line does.
      className={cn(
        "max-h-(--editor-composer-max-height) group-data-docked/composer:max-h-(--editor-composer-docked-max-height,var(--editor-composer-max-height)) group-data-expanded/composer:h-(--editor-composer-expanded-height,min(60vh,40rem)) group-data-expanded/composer:max-h-none [--editor-block-gap:0] group-data-multiline/composer:[--editor-min-height:var(--editor-composer-multiline-min-height,1lh)] min-h-0 flex-1 overflow-y-auto px-(--editor-composer-text-inset) [scrollbar-width:thin] [scrollbar-color:var(--editor-composer-scrollbar-color,auto)]",
        className,
      )}
      {...props}
    />
  );
});

/** Above the text: a formatting toolbar, files attached. */
const Header = forwardRef<ComponentRef<typeof ComposerPrimitive.Header>, ComponentProps<typeof ComposerPrimitive.Header>>(function Header(props, ref) {
  return <ComposerPrimitive.Header ref={ref} data-slot="message-composer-header" {...props} />;
});

/**
 * Gives the text more room, and takes it back, its icon turning: ⤢, then ⤡. The box goes back to its
 * size when it is emptied. Place it, and when it shows (once the text is multiline, say), in the box's style.
 */
const Expand = forwardRef<ComponentRef<typeof ComposerPrimitive.Expand>, ComponentProps<typeof ComposerPrimitive.Expand>>(function Expand(
  { className, ...props },
  ref,
) {
  return (
    <ComposerPrimitive.Expand
      ref={ref}
      className={cn(
        "group/expand flex size-7 items-center justify-center rounded-full text-(--editor-muted) outline-none hover:bg-(--editor-toolbar-hover) hover:text-(--editor-foreground) focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
      {...props}
    >
      <EditorIcons.expand className="size-3.5 group-aria-pressed/expand:hidden" />
      <EditorIcons.collapse className="hidden size-3.5 group-aria-pressed/expand:block" />
    </ComposerPrimitive.Expand>
  );
});

/** A row for buttons, under the text or beside it: `Start`, then `End`. */
const Footer = forwardRef<ComponentRef<typeof ComposerPrimitive.Footer>, ComponentProps<typeof ComposerPrimitive.Footer>>(function Footer(
  { className, ...props },
  ref,
) {
  return (
    <ComposerPrimitive.Footer
      ref={ref}
      data-slot="message-composer-footer"
      className={cn("flex items-center gap-2 p-(--editor-composer-footer-padding)", className)}
      {...props}
    />
  );
});

/** The footer's start, taking the room the end leaves: attach, emoji, formatting. */
const Start = forwardRef<ComponentRef<typeof ComposerPrimitive.Start>, ComponentProps<typeof ComposerPrimitive.Start>>(function Start(
  { className, ...props },
  ref,
) {
  return (
    <ComposerPrimitive.Start ref={ref} data-slot="message-composer-start" className={cn("flex min-w-0 flex-1 items-center gap-1", className)} {...props} />
  );
});

/** The footer's end, at the end with a `Start` or without: a model picker, then send. */
const End = forwardRef<ComponentRef<typeof ComposerPrimitive.End>, ComponentProps<typeof ComposerPrimitive.End>>(function End({ className, ...props }, ref) {
  return <ComposerPrimitive.End ref={ref} data-slot="message-composer-end" className={cn("ms-auto flex flex-none items-center", className)} {...props} />;
});

/**
 * The files going with the message, in a row that scrolls sideways: put it above the text. Drawn
 * only while there are any. From the start of the text, ← goes into it, and Backspace removes the
 * file there.
 */
const Attachments = forwardRef<ComponentRef<typeof ComposerPrimitive.Attachments>, ComponentProps<typeof ComposerPrimitive.Attachments>>(function Attachments(
  { className, children, ...props },
  ref,
) {
  return (
    <ComposerPrimitive.Attachments ref={ref} className={cn("-m-1 flex gap-2 overflow-x-auto p-1 [scrollbar-width:none]", className)} {...props}>
      {children ?? (() => <Attachment />)}
    </ComposerPrimitive.Attachments>
  );
});

interface AttachmentCardProps extends ComponentProps<typeof ComposerPrimitive.Attachment> {
  /** Before the name, for a file that isn't an image: a file's tile by default; null for none. */
  icon?: ReactNode | undefined;
  /** Under the name: its size, or what else says what it is. */
  meta: ReactNode;
  /** A button of its own, after the name. */
  action?: ReactNode | undefined;
}

const FILE_TILE = (
  <span
    aria-hidden
    className="flex size-9 flex-none items-center justify-center rounded-[calc(var(--editor-attachment-radius)-4px)] bg-(--editor-background) text-(--editor-muted)"
  >
    <EditorIcons.file className="size-4" />
  </span>
);

/** A file's card in the tray, for `Attachment` and `PastedAttachment`: its preview, name, `meta`, progress, retry and remove. */
const AttachmentCard = forwardRef<ComponentRef<typeof ComposerPrimitive.Attachment>, AttachmentCardProps>(function AttachmentCard(
  { className, icon = FILE_TILE, meta, action, ...props },
  ref,
) {
  return (
    <ComposerPrimitive.Attachment
      ref={ref}
      className={cn(
        "group/attachment relative flex h-(--editor-attachment-size) flex-none items-center gap-2 rounded-editor-attachment border border-editor-attachment-border bg-editor-attachment-background text-left outline-none focus-visible:editor-focus-ring",
        "max-w-60 pr-3 pl-2 data-image:w-(--editor-attachment-size) data-image:max-w-none data-image:p-0",
        "data-[status=failed]:border-(--editor-error)",
        className,
      )}
      {...props}
    >
      <ComposerPrimitive.AttachmentPreview className="size-full rounded-[inherit] object-cover group-data-[status=uploading]/attachment:opacity-60">
        {icon}
      </ComposerPrimitive.AttachmentPreview>
      <span className="flex min-w-0 flex-col group-data-image/attachment:sr-only">
        <ComposerPrimitive.AttachmentName className="truncate font-medium text-[13px] leading-[18px]" />
        <span className="flex gap-1.5 text-(--editor-muted) text-[12px] leading-4">{meta}</span>
      </span>
      {action}
      <ComposerPrimitive.AttachmentProgress className="absolute inset-x-2 bottom-1.5 h-1 appearance-none overflow-hidden rounded-full bg-[light-dark(rgb(0_0_0/0.1),rgb(255_255_255/0.15))] [&::-moz-progress-bar]:bg-current [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-current" />
      <ComposerPrimitive.AttachmentRetry className="ml-1 font-medium text-(--editor-error) text-[12px] group-data-image/attachment:absolute group-data-image/attachment:inset-0 group-data-image/attachment:ml-0 group-data-image/attachment:rounded-[inherit] group-data-image/attachment:bg-[light-dark(rgb(255_255_255/0.6),rgb(0_0_0/0.5))]" />
      <ComposerPrimitive.AttachmentRemove className="absolute top-(--editor-attachment-remove-inset,-0.375rem) right-(--editor-attachment-remove-inset,-0.375rem) flex size-5 items-center justify-center rounded-full bg-(--editor-attachment-remove-background,var(--editor-foreground)) text-(--editor-attachment-remove-foreground,var(--editor-background)) opacity-0 outline-none focus-visible:opacity-100 focus-visible:editor-focus-ring group-hover/attachment:opacity-100 group-focus/attachment:opacity-100 [@media(hover:none)]:opacity-100">
        <EditorIcons.close className="size-2.5" />
      </ComposerPrimitive.AttachmentRemove>
    </ComposerPrimitive.Attachment>
  );
});

/**
 * One file in the tray: an image as its square thumbnail, any other file as a card with its name and
 * size. While it uploads, a bar along its bottom; failed, a red edge and Retry. Remove, its × at the
 * corner, shows on hover and focus, and always where there is no hover.
 */
const Attachment = forwardRef<ComponentRef<typeof ComposerPrimitive.Attachment>, ComponentProps<typeof ComposerPrimitive.Attachment>>(
  function Attachment(props, ref) {
    return (
      <AttachmentCard
        ref={ref}
        meta={
          <>
            <ComposerPrimitive.AttachmentSize className="group-data-[status=failed]/attachment:hidden" />
            <ComposerPrimitive.AttachmentError className="text-(--editor-error)" />
          </>
        }
        {...props}
      />
    );
  },
);

export interface PastedAttachmentProps extends ComponentProps<typeof ComposerPrimitive.Attachment> {
  /** Before the name: a file's tile by default; null for none. */
  icon?: ReactNode | undefined;
  /** Under the name: "Pasted · N lines" by default. */
  meta?: ReactNode | undefined;
  /** After the name: Edit, which puts the text back, by default; a style's own (`ComposerPrimitive.AttachmentEdit`) in its place, or null for none. */
  action?: ReactNode | undefined;
}

/**
 * Text pasted into the tray (`definePasteAsAttachment`): named by its first line, "Pasted · 400
 * lines" under it, and Edit, which puts it back as text, on hover and focus. A style passes its own
 * `icon`, `meta` and `action` for its app's chip. Its words ("Pasted") are the app's, as the rest of
 * this block's are. Put it in `Attachments`' children for a pasted file:
 * `{(a) => (a.pasted ? <PastedAttachment /> : <Attachment />)}`.
 */
const PastedAttachment = forwardRef<ComponentRef<typeof ComposerPrimitive.Attachment>, PastedAttachmentProps>(function PastedAttachment(
  { icon, meta, action, ...props },
  ref,
) {
  return (
    <AttachmentCard
      ref={ref}
      icon={icon}
      meta={
        meta ?? (
          <>
            Pasted ·
            <ComposerPrimitive.AttachmentLines />
          </>
        )
      }
      action={
        action !== undefined ? (
          action
        ) : (
          <ComposerPrimitive.AttachmentEdit className="ml-1 rounded-sm font-medium text-(--editor-muted) text-[12px] opacity-0 outline-none hover:text-(--editor-foreground) focus-visible:opacity-100 group-hover/attachment:opacity-100 group-focus/attachment:opacity-100 [@media(hover:none)]:opacity-100" />
        )
      }
      {...props}
    />
  );
});

export interface MessageComposerSendProps extends ComponentProps<typeof ComposerPrimitive.Send> {
  /** In send's place while there is nothing to send: a voice button. */
  idle?: ReactNode | undefined;
}

const SEND =
  "inline-flex h-(--editor-send-size) min-w-(--editor-send-size) flex-none items-center justify-center rounded-editor-send bg-editor-send-background text-editor-send-foreground transition-transform duration-100 ease-out active:scale-[0.97]";

/**
 * Send, by the --editor-send-* tokens: an arrow in a circle, off while there's nothing to send.
 * An icon of yours (an `svg` alone) keeps the circle; anything else (`<Send>Save</Send>`,
 * `<Send>{t("save")}</Send>`) makes it as wide as its content. While a reply streams, `Stop` in its
 * place, with its look.
 */
const Send = forwardRef<ComponentRef<typeof ComposerPrimitive.Send>, MessageComposerSendProps>(function Send({ className, idle, children, ...props }, ref) {
  const { isEmpty, isStreaming } = useComposer();
  if (isStreaming) return <Stop ref={ref} className={className} />;
  if (idle && isEmpty) return idle;
  return (
    <ComposerPrimitive.Send
      ref={ref}
      className={cn(
        SEND,
        "disabled:bg-editor-send-disabled-background disabled:text-editor-send-disabled-foreground disabled:[display:var(--editor-send-disabled-display)]",
        "px-3 font-medium text-[13px] has-[>svg:only-child]:w-[var(--editor-send-width,var(--editor-send-size))] has-[>svg:only-child]:px-0",
        className,
      )}
      {...props}
    >
      {children ?? <EditorIcons.send className="size-(--editor-send-icon-size)" />}
    </ComposerPrimitive.Send>
  );
});

/** Stop, while a reply streams (`MessageComposer`'s `streaming`): a square in Send's circle, calling `onStop`. */
const Stop = forwardRef<ComponentRef<typeof ComposerPrimitive.Stop>, ComponentProps<typeof ComposerPrimitive.Stop>>(function Stop(
  { className, children, ...props },
  ref,
) {
  return (
    <ComposerPrimitive.Stop ref={ref} className={cn(SEND, "w-[var(--editor-send-width,var(--editor-send-size))]", className)} {...props}>
      {children ?? <span aria-hidden className="size-[calc(var(--editor-send-icon-size)*0.75)] rounded-[2px] bg-current" />}
    </ComposerPrimitive.Stop>
  );
});

/** Cancel, while editing: a quiet button with its words. */
const Cancel = forwardRef<ComponentRef<typeof ComposerPrimitive.Cancel>, ComponentProps<typeof ComposerPrimitive.Cancel>>(function Cancel(
  { className, ...props },
  ref,
) {
  return (
    <ComposerPrimitive.Cancel
      ref={ref}
      className={cn(
        "inline-flex h-(--editor-send-size) items-center rounded-editor-send px-2.5 font-medium text-(--editor-muted) text-[13px] hover:bg-(--editor-toolbar-hover) hover:text-(--editor-foreground)",
        className,
      )}
      {...props}
    />
  );
});

/**
 * A hidden file input whose files go to the box's tray, and what opens it: for an attach button or
 * a menu item of yours. Render `input` anywhere inside the box; `open` shows the system's picker.
 */
export function useFilePicker(): [open: () => void, input: ReactElement] {
  const { addFiles } = useComposer();
  const input = useRef<HTMLInputElement>(null);
  return [
    () => input.current?.click(),
    <input
      key="file-picker"
      ref={input}
      type="file"
      multiple
      hidden
      onChange={(e) => {
        addFiles(e.target.files ?? []);
        e.target.value = "";
      }}
    />,
  ];
}

/**
 * Attach, beside the text: a plus that opens the system's file picker, whose files go to the tray
 * (`useFilePicker`), drawn by the --editor-attach-* tokens. Named by `ComposerLabels`' `attach`, "Attach files" in English. Not there in a box
 * that takes no files (`defineComposer` without `attachments`).
 */
const Attach = forwardRef<HTMLButtonElement, ComponentProps<"button">>(function Attach({ className, children, onClick, onMouseDown, ...props }, ref) {
  const [pick, input] = useFilePicker();
  const label = useContext(ComposerLabels).attach ?? "Attach files";
  const { canAttach } = useComposer();
  if (!canAttach) return null;
  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-label={label}
        className={cn(
          "inline-flex size-(--editor-send-size) flex-none items-center justify-center rounded-[var(--editor-attach-radius,var(--editor-send-radius))] bg-(--editor-attach-background) text-(--editor-muted) hover:bg-[var(--editor-attach-hover,var(--editor-toolbar-hover))] hover:text-(--editor-foreground)",
          className,
        )}
        {...props}
        onMouseDown={keepFocus(onMouseDown)}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) pick();
        }}
      >
        {children ?? <EditorIcons.plus className="size-4" />}
      </button>
      {input}
    </>
  );
});

/**
 * The box and its parts, in an editor of yours:
 * `<Editor.Root extension={extension}><MessageComposer onSend={send}><MessageComposer.Content /><MessageComposer.Send /></MessageComposer></Editor.Root>`.
 * where `extension` is made once, outside the component: `union(defineComposer(), defineMessage())`.
 * With `defineComposer({ attachments: true })`, files pasted or dropped go to `MessageComposer.Attachments`, through `upload`.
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
