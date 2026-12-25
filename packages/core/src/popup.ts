import type { Command } from "prosemirror-state";
import type { Reader } from "./state";

/**
 * A popup a feature opens at a node, as its plugin keeps it: a code block's language menu, a date
 * mention's picker, an equation's source. The plugin holds what is open, so a key, a click or a
 * command opens it, and a framework's part (`usePopup` in React) draws it.
 */
export interface Popup<T extends { readonly pos: number }> {
  /** What is open, at its node's position, or null: a reader with its own equality. */
  readonly open: Reader<T | null>;
  /** Close it, leaving the selection where it is. */
  readonly close: Command;
  /** The element in the node's DOM to place the popup against, a selector (`"[data-slot=code-language]"`); the node's own by default. */
  readonly anchor?: string | undefined;
}
