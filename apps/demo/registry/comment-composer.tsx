"use client";

import { ComposerLabels } from "@editor-components/composer/react";
import { type ReactNode, useContext } from "react";
import { MessageComposer, type MessageComposerProps, useComposer } from "@/components/message-composer";

export interface CommentComposerProps extends MessageComposerProps {
  /** Files attached, above the text. */
  attached?: ReactNode;
  /** Before send: attach, emoji. */
  actions?: ReactNode;
  /** Menus: `<MentionMenu sections={…} />` for people and pages. */
  children?: ReactNode;
}

/** Send, or Save while editing: an arrow in a circle, or the word in a pill. */
function CommentSend() {
  const { isEditing } = useComposer();
  const labels = useContext(ComposerLabels);
  return (
    <MessageComposer.Send className="in-data-editing:w-auto in-data-editing:px-2.5 in-data-editing:font-medium in-data-editing:text-[13px]">
      {isEditing ? labels.save : undefined}
    </MessageComposer.Send>
  );
}

/**
 * A comment box for an issue or a page, composed from `MessageComposer`'s parts: the text, then its
 * actions, Cancel and send at the end. ⌘Enter sends (`sendKey="enter"` for Notion's Enter), menus
 * open below the line, and with `editing` it starts with the comment, has Cancel and Save, and Escape
 * cancels.
 */
export function CommentComposer({ sendKey = "mod-enter", menuSide = "bottom", attached, actions, children, ...props }: CommentComposerProps) {
  return (
    <MessageComposer sendKey={sendKey} menuSide={menuSide} {...props}>
      {attached && <MessageComposer.Header>{attached}</MessageComposer.Header>}
      <MessageComposer.Content />
      <MessageComposer.Footer>
        <MessageComposer.Start />
        <MessageComposer.End className="gap-1">
          {actions}
          <MessageComposer.Cancel />
          <CommentSend />
        </MessageComposer.End>
      </MessageComposer.Footer>
      {children}
    </MessageComposer>
  );
}
