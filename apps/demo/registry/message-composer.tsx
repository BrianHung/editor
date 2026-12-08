"use client";

import { defineCodeBlock } from "@editor-components/code-block";
import { type Extension, Priority, defineKeymap, enter, getText, union, withPriority } from "@editor-components/core";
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
  definePlaceholder,
  defineSelectionSync,
  defineStrike,
  defineText,
  defineUnderline,
} from "@editor-components/extensions";
import { defineEmoji } from "@editor-components/emoji";
import { defineMentions, type MentionsOptions } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";
import { Editor, useCommand, useEditorState } from "@editor-components/react";
import type { Node } from "prosemirror-model";
import type { Command } from "prosemirror-state";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EmojiMenu } from "@/components/ui/emoji-menu";
import { LinkPopover } from "@/components/ui/link-popover";
import { MenuClearance, MenuSide } from "@/components/ui/autocomplete-menu";
import { cn } from "@/lib/utils";

/** Send the text, if there is any, and empty the box: Enter's command, and the send button's. The document goes along, for a message shown with its marks and mentions. */
export const send =
  (onSend: (text: string, doc?: Node) => void): Command =>
  (state, dispatch) => {
    const text = getText(state.doc, "\n").trim();
    if (!text) return true;
    if (dispatch) {
      onSend(text, state.doc);
      dispatch(state.tr.delete(0, state.doc.content.size));
    }
    return true;
  };

export interface MessageOptions {
  placeholder?: string;
  onSend: (text: string, doc?: Node) => void;
  /** Options for `defineMentions`: more kinds (`channel`), what Backspace after one does. */
  mentions?: MentionsOptions;
}

/**
 * A message box's extensions: the page's, fewer of them (no headings, tables or to-dos), with
 * mentions, `:shortcode:` emoji, and Enter or ⌘Enter (Linear's) to send. Shift+Enter is what Enter is in a page: the next
 * list item, a new line in code, else a new paragraph, so `- ` on the next line starts a list. The
 * `@`, `/` and `:` menus add their own completions; `mentions` goes to `defineMentions`.
 */
export function defineMessage({ placeholder = "Message", onSend, mentions }: MessageOptions) {
  return union(
    withPriority(defineKeymap({ Enter: send(onSend), "Mod-Enter": send(onSend), "Shift-Enter": enter }), Priority.high),
    defineDoc(),
    defineText(),
    defineParagraph(),
    defineList(),
    defineBlockquote(),
    defineCodeBlock(),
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
    definePlaceholder({ text: placeholder, strategy: "doc" }),
  );
}

/** The send button: disabled while the box is empty, for a `sendButton` of your own to show in turn. */
export function SendButton({ onSend, className, children }: { onSend: (text: string, doc?: Node) => void; className?: string; children?: ReactNode }) {
  const empty = useEditorState((state) => !state.doc.textContent.trim());
  const run = useCommand();
  return (
    <button
      type="button"
      aria-label="Send"
      disabled={empty}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => run(send(onSend))}
      className={cn(
        "inline-flex h-(--editor-send-size) w-[var(--editor-send-width,var(--editor-send-size))] flex-none items-center justify-center rounded-editor-send bg-editor-send-background text-editor-send-foreground transition-transform duration-100 ease-out active:scale-[0.97] disabled:bg-editor-send-disabled-background disabled:text-editor-send-disabled-foreground disabled:[display:var(--editor-send-disabled-display)]",
        className,
      )}
    >
      {children ?? <EditorIcons.send className="size-[1.1rem]" />}
    </button>
  );
}

export interface MessageComposerProps {
  /** Gets the text, and the document for showing it with its marks and mentions. */
  onSend: (text: string, doc?: Node) => void;
  placeholder?: string;
  /** Your own extensions instead of `defineMessage()`. Read once. */
  extension?: Extension;
  /** Above the text: a formatting toolbar. */
  header?: ReactNode;
  /** Left of the send button: attach, an `EmojiPickerButton`, model picker (ChatGPT, Claude). */
  actions?: ReactNode;
  /** The send button's content. */
  sendIcon?: ReactNode;
  /** After the send button: a menu of ways to send, such as Schedule for later. */
  sendOptions?: ReactNode;
  /** A send button of your own, in place of ours: one that turns into a voice button while the box is empty, say. */
  sendButton?: ReactNode;
  className?: string;
  /** Classes for the text, under the header. */
  contentClassName?: string;
  /** Classes for the row of actions and the send button. */
  footerClassName?: string;
  /** Which side menus open on: above the box (`top`), for one at the bottom of its window, or below the line (`bottom`). */
  menuSide?: "top" | "bottom";
  /** Whether `:` offers emoji. Default true. */
  emoji?: boolean;
  /** Menus: `<MentionMenu people={…} />` or `<MentionMenu sections={…} />`. The `:` emoji menu is built in. */
  children?: ReactNode;
}

/** A message box: every chat style is this one, in different tokens and slots. */
export function MessageComposer({
  onSend,
  placeholder,
  extension,
  header,
  actions,
  sendIcon,
  sendOptions,
  sendButton,
  className,
  contentClassName,
  footerClassName,
  menuSide = "top",
  emoji = true,
  children,
}: MessageComposerProps) {
  // Enter sends to the latest onSend, though the extension is made once.
  const latest = useRef(onSend);
  useEffect(() => {
    latest.current = onSend;
  });
  const [made] = useState(() => extension ?? defineMessage({ placeholder, onSend: (text, doc) => latest.current(text, doc) }));
  // Menus above the text open above the whole box, not over its top edge.
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  return (
    <Editor.Root extension={made}>
      <div
        ref={setBox}
        data-slot="message-composer"
        className={cn(
          "flex flex-col gap-(--editor-composer-gap) rounded-editor-composer border-(length:--editor-composer-border-width) border-editor-composer-border bg-editor-composer-background p-(--editor-composer-padding) shadow-editor-composer transition-[border-color,box-shadow] duration-(--editor-composer-duration) ease-(--editor-composer-easing) focus-within:border-editor-composer-focus-border focus-within:shadow-editor-composer-focus motion-reduce:transition-none",
          className,
        )}
      >
        {header}
        {/* A line Shift+Enter starts is a paragraph, which sits right under the last, as a line does; a list's items keep a little air. */}
        <Editor.Content
          aria-label={placeholder ?? "Message"}
          className={cn(
            "max-h-(--editor-composer-max-height) [--editor-block-gap:0] [--editor-list-item-gap:0.125rem] min-h-0 flex-1 overflow-y-auto px-(--editor-composer-text-inset)",
            contentClassName,
          )}
        />
        <div data-slot="message-composer-footer" className={cn("flex items-center gap-2", footerClassName)}>
          <div data-slot="message-composer-actions" className="flex min-w-0 flex-1 items-center gap-1">
            {actions}
          </div>
          <div className="flex flex-none items-center">
            {sendButton ?? <SendButton onSend={onSend}>{sendIcon}</SendButton>}
            {sendOptions}
          </div>
        </div>
      </div>
      <MenuSide.Provider value={menuSide}>
        <MenuClearance.Provider value={menuSide === "top" ? box : null}>
          <LinkPopover />
          {emoji && <EmojiMenu />}
          {children}
        </MenuClearance.Provider>
      </MenuSide.Provider>
    </Editor.Root>
  );
}
