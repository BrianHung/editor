import type { Command, EditorState } from "prosemirror-state";
import type { Reader } from "./state";

/**
 * A popup a feature opens at a node, as its plugin keeps it: a code block's language menu, a date
 * mention's picker, an equation's source, a media block's picker. The plugin holds what is open, so
 * a key, a click or a command opens it, and a framework's part (`usePopup` in React) draws it. What
 * the popup does to its node are the feature's commands, given `open`'s `pos`.
 */
export interface Popup<T extends { readonly pos: number }> {
  /** What is open, at its node's position, or null: a reader with its own equality. */
  readonly open: Reader<T | null>;
  /** Close it, leaving the selection where it is. */
  readonly close: Command;
  /** The element in the node's DOM to place the popup against, a selector (`"[data-slot=code-language]"`); the node's own by default. */
  readonly anchor?: string | undefined;
  /** The extension the popup's plugin comes from, and whether a state has it, so a part drawn without it says so. */
  readonly requires?: { readonly extension: string; readonly has: (state: EditorState) => boolean } | undefined;
}
