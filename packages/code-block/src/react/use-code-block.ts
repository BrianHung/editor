import type { Node } from "prosemirror-model";
import { createContext, useContext } from "react";
import { editorError } from "@editor-components/core/internal";

/** A code block, as its header and preview read it. */
export interface UseCodeBlock {
  /** The block itself: its text and attributes. */
  node: Node;
  /** Its language id ('' for plain text), and what the header calls it. */
  language: string;
  label: string;
  /** The language can be changed: false in a read-only editor. */
  editable: boolean;
  /** Its language menu is open. */
  menuOpen: boolean;
  /** Open or close its language menu. Does nothing in a read-only editor. */
  setMenuOpen: (open: boolean) => void;
  /** Its text went to the clipboard in the last moment, for a "Copied" label. */
  copied: boolean;
  copy: () => void;
  /** Its long lines wrap rather than scroll. */
  wrap: boolean;
  toggleWrap: () => void;
  /** It has a caption (it is in a `code_figure`). `toggleCaption` goes to its caption, starting one, or back to the code, taking an empty one away. */
  captioned: boolean;
  toggleCaption: () => void;
  /** Delete the block, putting the cursor in the block that takes its place. Does nothing in a read-only editor. */
  remove: () => void;
  /** Where the block is now, for commands of your own: a menu's. */
  getPos: () => number;
}

/** The code block a header or preview is in, from its view. */
export const CodeBlockContext = createContext<UseCodeBlock | null>(null);

/** The code block a header is in; for building your own header. */
export function useCodeBlock(): UseCodeBlock {
  const context = useContext(CodeBlockContext);
  if (!context) throw editorError("code-block/outside-block", "useCodeBlock must be inside a code block's header or preview.");
  return context;
}
