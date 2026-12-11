"use client";

import { defineComposer, newLineOnEnter, sendOnModEnter } from "@editor-components/composer";
import { type Composer, ComposerLabels } from "@editor-components/composer/react";
import { type Content, type Extension, union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { type ReactNode, useContext, useState } from "react";
import { defineMessage, MessageComposer, type MessageComposerProps, useComposer } from "@/components/message-composer";

export interface CommentComposerProps extends MessageComposerProps {
  /** The editor's extension, in place of `union(defineComposer(), sendOnModEnter(), newLineOnEnter(), defineMessage())`. Read once. */
  extension?: Extension;
  /** What it starts with: the comment being edited. Read once. */
  defaultContent?: Content;
  /** Files attached, above the text. */
  attached?: ReactNode;
  /** Before send: attach, emoji. */
  actions?: ReactNode;
  /** Menus: `<MentionMenu sections={…} />` for people and pages. */
  children?: ReactNode;
  /** Focus the text as it mounts: the caret at the end (`true`), or the start (`"start"`). Read once. */
  autoFocus?: Composer.ContentProps["autoFocus"];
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
 * A comment box for an issue or a page: an editor of its own, and `MessageComposer`'s parts in it,
 * the text, then its actions, Cancel and send at the end. ⌘Enter sends and Enter starts a line (pass
 * `extension={union(defineComposer(), defineMessage())}` for Enter to send), menus open below the
 * line, and with `editing` and `defaultContent` it starts with the comment, has Cancel and Save, and
 * Escape cancels.
 */
export function CommentComposer({ extension, defaultContent, menuSide = "bottom", attached, actions, autoFocus, children, ...props }: CommentComposerProps) {
  const [made] = useState(() => extension ?? union(defineComposer(), sendOnModEnter(), newLineOnEnter(), defineMessage()));
  return (
    <Editor.Root extension={made} defaultContent={defaultContent}>
      <MessageComposer menuSide={menuSide} {...props}>
        {attached && <MessageComposer.Header>{attached}</MessageComposer.Header>}
        <MessageComposer.Content autoFocus={autoFocus} />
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
    </Editor.Root>
  );
}
