import type { Markdown } from "@editor-components/markdown";
import type { Node } from "prosemirror-model";
import { createContext, useContext } from "react";
import { editorError } from "@editor-components/core/internal";

/** What `useMessage` returns. */
export interface UseMessage {
  /** The message as a document: what `content` gave, or `markdown` read so far. */
  doc: Node;
  /** More of it is coming (`Message.Root`'s `streaming`). */
  streaming: boolean;
  /** The extension's Markdown, or null when it has no Markdown rules: `markdown.serialize(doc)` is the message as Markdown. */
  markdown: Markdown | null;
}

export const MessageContext = createContext<UseMessage | null>(null);

/**
 * The message a part is in, for actions beside its text: copy it whole (`markdown.serialize(doc)`), say it
 * aloud, hide them while it streams. Throws outside `Message.Root`.
 */
export function useMessage(): UseMessage {
  const value = useContext(MessageContext);
  if (!value) throw editorError("message/outside-root", "useMessage must be called inside <Message.Root>.");
  return value;
}
