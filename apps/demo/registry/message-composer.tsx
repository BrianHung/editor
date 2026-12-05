"use client";

import { type Extension, Priority, defineKeymap, union, withPriority } from "@editor-components/core";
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
} from "@editor-components/extensions";
import { defineTrigger } from "@editor-components/extensions/trigger";
import { Editor, useEditor, useEditorState } from "editor-components";
import { ArrowUp } from "lucide-react";
import type { Command } from "prosemirror-state";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { EditorContent } from "@/components/ui/editor-content";

/** Send the text, if there is any, and empty the box: Enter's command, and the send button's. */
export const send =
  (onSend: (text: string) => void): Command =>
  (state, dispatch) => {
    const text = state.doc.textBetween(0, state.doc.content.size, "\n", "\n").trim();
    if (!text) return true;
    if (dispatch) {
      onSend(text);
      dispatch(state.tr.delete(0, state.doc.content.size));
    }
    return true;
  };

/**
 * A message box's extensions: the page's, fewer of them (no headings, tables or to-dos), with `@`
 * and `/` menus, and Enter to send (Shift+Enter breaks the line).
 */
export function defineMessage({ placeholder = "Message", onSend }: { placeholder?: string; onSend: (text: string) => void }) {
  return union(
    withPriority(defineTrigger({ chars: { "@": "mention", "/": "slash" }, spaced: ["mention"] }), Priority.highest),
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
    defineStrike(),
    defineCode(),
    defineLink(),
    defineHistory(),
    defineSelectionSync(),
    defineBaseKeymap(),
    definePlaceholder({ text: placeholder, strategy: "doc" }),
  );
}

function SendButton({ onSend, className, children }: { onSend: () => void; className?: string; children?: ReactNode }) {
  const empty = useEditorState((state) => !state.doc.textContent.trim());
  return (
    <button
      type="button"
      aria-label="Send"
      disabled={empty}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onSend}
      className={cn(
        "inline-flex size-(--send-size,2rem) flex-none items-center justify-center rounded-(--send-radius,9999px) bg-(--send-bg,var(--color-primary)) text-(--send-text,var(--color-primary-foreground)) transition-opacity active:scale-[0.97] disabled:bg-(--send-disabled-bg,var(--color-muted)) disabled:text-(--send-disabled-text,var(--color-muted-foreground))",
        className,
      )}
    >
      {children ?? <ArrowUp className="size-[1.1rem]" strokeWidth={2.25} />}
    </button>
  );
}

export interface MessageComposerProps {
  onSend: (text: string) => void;
  placeholder?: string;
  /** Your own extensions instead of `defineMessage()`. Made once. */
  extension?: Extension;
  /** Above the text: a formatting toolbar (Slack). */
  header?: ReactNode;
  /** Left of the send button: attach, model picker (ChatGPT, Claude). */
  actions?: ReactNode;
  /** The send button's content. */
  sendIcon?: ReactNode;
  className?: string;
  /** Menus: `<MentionMenu people={…} />`. */
  children?: ReactNode;
}

/** A message box: Slack's, Claude's and ChatGPT's are this, in different tokens and slots. */
export function MessageComposer({ onSend, placeholder, extension, header, actions, sendIcon, className, children }: MessageComposerProps) {
  // Enter sends to the latest onSend, though the extension is made once.
  const latest = useRef(onSend);
  useEffect(() => {
    latest.current = onSend;
  });
  const [made] = useState(() => extension ?? defineMessage({ placeholder, onSend: (text) => latest.current(text) }));
  const editor = useEditor({ extension: made });
  return (
    <Editor.Root editor={editor}>
      <div
        data-slot="message-composer"
        className={cn(
          "flex flex-col gap-(--composer-gap,0.5rem) rounded-(--composer-radius,0.75rem) border border-(--composer-border,var(--color-border)) bg-(--composer-bg,var(--color-background)) p-(--composer-padding,0.75rem) shadow-(--composer-shadow,none) focus-within:border-(--composer-focus-border,var(--composer-border,var(--color-border)))",
          className,
        )}
      >
        {header}
        <EditorContent
          aria-label={placeholder ?? "Message"}
          className="max-h-(--composer-max-height,12rem) overflow-y-auto px-(--composer-text-inset,0.25rem)"
        />
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1">{actions}</div>
          <SendButton onSend={() => (editor.exec(send(onSend)), editor.focus())}>{sendIcon}</SendButton>
        </div>
      </div>
      {children}
    </Editor.Root>
  );
}
