import type { Node } from "prosemirror-model";
import { createContext, useContext } from "react";

/** What `useMessage` returns. */
export interface UseMessage {
  /** The message as a document: what `content` gave, or `markdown` read so far. */
  doc: Node;
  /** More of it is coming (`Message.Root`'s `streaming`). */
  streaming: boolean;
}

export const MessageContext = createContext<UseMessage | null>(null);

/**
 * The message a part is in, for actions beside its text: copy it whole (`toMarkdown(doc)`), say it
 * aloud, hide them while it streams. Throws outside `Message.Root`.
 */
export function useMessage(): UseMessage {
  const value = useContext(MessageContext);
  if (!value) throw new Error("useMessage must be called inside <Message.Root>.");
  return value;
}
