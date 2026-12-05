"use client";

import { type Extension, Priority, defineKeymap, getText, union, withPriority } from "@editor-components/core";
import {
  defineBaseKeymap,
  defineBlockquote,
  defineBold,
  defineCode,
  defineCodeBlock,
  defineDoc,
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
import { defineTrigger } from "@editor-components/extensions/trigger";
import { defineEmoji } from "@editor-components/emoji";
import { defineMentions, type MentionsOptions } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";
import { Editor, useCommand, useEditorState } from "@editor-components/react";
import { ArrowUp } from "lucide-react";
import type { Node } from "prosemirror-model";
import type { Command } from "prosemirror-state";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { EmojiMenu } from "@/components/ui/emoji-menu";
import { LinkPopover } from "@/components/ui/link-popover";
import { MenuSide } from "@/components/ui/suggestion-popover";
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
  /** Whether `:` opens the emoji menu. Default true. */
  emoji?: boolean;
  /** Whether `@` opens `MentionMenu`. Default true; false leaves `@` to a menu of your own, such as an autocomplete source. */
  mention?: boolean;
  /** More menus opened by typing, beside `@`, `/` and `:`: `{ "#": "channel" }`. */
  triggers?: Record<string, string>;
  /** Options for `defineMentions`: more kinds (`channel`), what Backspace after one does. */
  mentions?: MentionsOptions;
  /** Whether typing `@`, `/` and `:` opens the suggestion menus. Default true; false leaves them to a `defineAutocomplete` of your own. */
  suggestions?: boolean;
}

/**
 * A message box's extensions: the page's, fewer of them (no headings, tables or to-dos), with `@`,
 * `/` and `:` menus, mentions, `:shortcode:` emoji, and Enter to send (Shift+Enter breaks the line).
 * `emoji: false` leaves `:` as text; `mentions` goes to `defineMentions`.
 */
export function defineMessage({ placeholder = "Message", onSend, emoji = true, mention = true, triggers, mentions, suggestions = true }: MessageOptions) {
  const chars: Record<string, string> = { ...(mention ? { "@": "mention" } : {}), "/": "slash", ...(emoji ? { ":": "emoji" } : {}), ...triggers };
  return union(
    ...(suggestions ? [withPriority(defineTrigger({ chars, spaced: ["mention"] }), Priority.highest)] : []),
    withPriority(defineKeymap({ Enter: send(onSend) }), Priority.high),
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
    defineBaseKeymap(),
    definePlaceholder({ text: placeholder, strategy: "doc" }),
  );
}

function SendButton({ onSend, className, children }: { onSend: (text: string, doc?: Node) => void; className?: string; children?: ReactNode }) {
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
        "inline-flex h-(--editor-send-size) w-(--editor-send-width) flex-none items-center justify-center rounded-editor-send bg-editor-send-background text-editor-send-foreground transition-transform duration-100 ease-out active:scale-[0.97] disabled:bg-editor-send-disabled-background disabled:text-editor-send-disabled-foreground disabled:[display:var(--editor-send-disabled-display)]",
        className,
      )}
    >
      {children ?? <ArrowUp className="size-[1.1rem]" strokeWidth={2.25} />}
    </button>
  );
}

export interface MessageComposerProps {
  /** Gets the text, and the document for showing it with its marks and mentions. */
  onSend: (text: string, doc?: Node) => void;
  placeholder?: string;
  /** Your own extensions instead of `defineMessage()`. Read once. */
  extension?: Extension;
  /** Above the text: a formatting toolbar (Slack). */
  header?: ReactNode;
  /** Left of the send button: attach, an `EmojiPickerButton`, model picker (ChatGPT, Claude). */
  actions?: ReactNode;
  /** The send button's content. */
  sendIcon?: ReactNode;
  /** After the send button: a menu of ways to send (Slack's "Schedule for later"). */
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
  /** Menus: `<MentionMenu people={…} />`. The `:` emoji menu is built in. */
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
  children,
}: MessageComposerProps) {
  // Enter sends to the latest onSend, though the extension is made once.
  const latest = useRef(onSend);
  useEffect(() => {
    latest.current = onSend;
  });
  const [made] = useState(() => extension ?? defineMessage({ placeholder, onSend: (text, doc) => latest.current(text, doc) }));
  return (
    <Editor.Root extension={made}>
      <div
        data-slot="message-composer"
        className={cn(
          "flex flex-col gap-(--editor-composer-gap) rounded-editor-composer border border-editor-composer-border bg-editor-composer-background p-(--editor-composer-padding) shadow-editor-composer focus-within:border-editor-composer-focus-border focus-within:shadow-editor-composer-focus",
          className,
        )}
      >
        {header}
        <Editor.Content
          aria-label={placeholder ?? "Message"}
          className={cn("max-h-(--editor-composer-max-height) min-h-0 flex-1 overflow-y-auto px-(--editor-composer-text-inset)", contentClassName)}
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
        <LinkPopover />
        <EmojiMenu />
        {children}
      </MenuSide.Provider>
    </Editor.Root>
  );
}
